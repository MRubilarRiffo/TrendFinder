import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import { getSalesPerformance } from '../../src/domain/useCases/getSalesPerformance.js';
import { getProductPerformance } from '../../src/domain/useCases/getProductPerformance.js';
import { getLatestProducts } from '../../src/domain/useCases/getLatestProducts.js';
import { searchProducts } from '../../src/domain/useCases/searchProducts.js';
import { getSellers } from '../../src/domain/useCases/getSellers.js';
import { getSellerDetails } from '../../src/domain/useCases/getSellerDetails.js';
import { getSellerProducts } from '../../src/domain/useCases/getSellerProducts.js';
import { syncInventoryBatch } from '../../src/domain/useCases/syncInventoryBatch.js';
import { createRepositories } from '../../src/infra/repositories/createRepositories.js';
import { setupPostgresTestDb, resetPostgresTestDb } from '../helpers/pgTestDb.js';

describe('Domain UseCases + PostgreSQL 19 (Integration)', () => {
    let db;
    let repos;

    beforeAll(async () => {
        db = await setupPostgresTestDb();
        repos = createRepositories(db);
    });

    beforeEach(async () => {
        await resetPostgresTestDb(db);
    });

    afterAll(async () => {
        if (db?.sequelize) {
            await db.sequelize.close();
        }
    });

    it('runs full pipeline: syncInventoryBatch -> getSalesPerformance -> getProductPerformance -> catalogue', async () => {
        const now = new Date('2026-06-10T12:00:00Z');
        const threeDaysAgo = new Date(now.getTime() - 72 * 3600 * 1000);

        const priorRun = await repos.workerRunRepository.startRun('scraper');
        await repos.workerRunRepository.finishRun(priorRun.id, threeDaysAgo);

        const existingProd = await db.Product.create({
            dropiId: 7001,
            name: 'Smartwatch Ultra',
            country: 'Chile',
            sale_price: 20000,
            url: 'https://dropi.cl/product/7001/smartwatch-ultra'
        });
        await db.Stock.create({ ProductId: existingProd.id, quantity: 60 });
        await db.ProductVariation.create({
            ProductId: existingProd.id,
            dropiVariationId: null,
            sku: 'SW-7001',
            sale_price: 20000,
            stock: 60,
            attributes: []
        });

        const syncResult = await syncInventoryBatch(
            {
                existingProducts: [
                    {
                        id: existingProd.id,
                        rawProduct: {
                            id: 7001,
                            name: 'Smartwatch Ultra Pro',
                            sku: 'SW-7001',
                            sale_price: 21000,
                            stock: 30,
                            gallery: [{ urlS3: 'https://cdn.dropi.cl/sw.jpg' }],
                            categories: [{ name: 'Relojes Inteligentes' }]
                        }
                    }
                ],
                nonexistentProducts: [
                    {
                        id: 7002,
                        name: 'Auriculares Pro',
                        stock: 25,
                        sku: 'AUR-7002',
                        gallery: [{ urlS3: 'audifonos.jpg' }],
                        categories: [],
                        sale_price: 15000,
                        user: {
                            id: 2563,
                            name: 'Jesus\u00a0',
                            store_name: 'glopi.cl',
                            category_user: { name: 'PREMIUM', user_id: 2592 },
                            plan: { name: 'SUPPLIER PREMIUM' }
                        }
                    }
                ],
                dropiDetailsBaseUrl: 'https://dropi.cl/product/',
                country: 'Chile',
                now
            },
            repos
        );

        expect(syncResult.updatedCount).toBe(1);
        expect(syncResult.redistributedCount).toBe(1);
        expect(syncResult.salesCreatedCount).toBe(3);
        expect(syncResult.createdProductsCount).toBe(1);

        const salesPerf7d = await getSalesPerformance({ days: 7, country: 'Chile', now }, repos);
        expect(salesPerf7d.source).toBe('product_sale');
        expect(salesPerf7d.rows).toHaveLength(1);
        expect(salesPerf7d.rows[0].product.name).toBe('Smartwatch Ultra Pro');
        expect(salesPerf7d.rows[0].metrics.totalQuantitySold).toBe(30);
        expect(salesPerf7d.rows[0].metrics.dailySales).toHaveLength(7);

        const customPerf = await getSalesPerformance(
            {
                startDate: '2026-06-08',
                endDate: '2026-06-10',
                country: 'Chile'
            },
            repos
        );
        expect(customPerf.source).toBe('product_sale');
        expect(customPerf.rows).toHaveLength(1);
        expect(customPerf.rows[0].metrics.totalQuantitySold).toBe(30);

        const prodPerf = await getProductPerformance(
            {
                productId: existingProd.id,
                startDate: '2026-06-07',
                endDate: '2026-06-11',
                country: 'Chile'
            },
            repos
        );
        expect(prodPerf.product.name).toBe('Smartwatch Ultra Pro');
        expect(prodPerf.product.variations).toHaveLength(1);
        expect(prodPerf.product.variations[0].salePrice).toBe(21000);
        expect(prodPerf.metrics.totalQuantitySold).toBe(30);
        expect(prodPerf.metrics.maxDailySales).toBe(10);

        const latest = await getLatestProducts({ limit: 10, country: 'Chile' }, repos);
        expect(latest).toHaveLength(2);
        expect(latest[0].financialBreakdown).toBeUndefined();
        expect(latest[0].dropiId).toBeUndefined();

        const searched = await searchProducts(
            { searchTerm: 'auriculares', country: 'Chile', financialParams: { desiredProfitCod: 15000 } },
            repos
        );
        expect(searched.hasMore).toBe(false);
        expect(searched.products).toHaveLength(1);
        expect(searched.products[0].name).toBe('Auriculares Pro');
        expect(searched.products[0].dropiId).toBeUndefined();
        expect(searched.products[0].financialBreakdown.cod.weightedProfit).toBe(15000);

        const sellersRes = await getSellers({ days: 7, country: 'Chile', badge: 'PREMIUM', now }, repos);
        expect(sellersRes.sellers).toHaveLength(1);
        expect(sellersRes.sellers[0].dropiId).toBe(2563);
        expect(sellersRes.sellers[0].name).toBe('Jesus');
        expect(sellersRes.sellers[0].productCount).toBe(1);

        const sellerId = sellersRes.sellers[0].id;
        const sellerDetails = await getSellerDetails({ sellerId, days: 7, now }, repos);
        expect(sellerDetails.seller.storeName).toBe('glopi.cl');

        const sellerProducts = await getSellerProducts({ sellerId, sortBy: 'recent' }, repos);
        expect(sellerProducts.products).toHaveLength(1);
        expect(sellerProducts.products[0].name).toBe('Auriculares Pro');
        expect(sellerProducts.products[0].financialBreakdown).toBeUndefined();

        const auricularPerf = await getProductPerformance(
            { productId: sellerProducts.products[0].id, now },
            repos
        );
        expect(auricularPerf.product.seller).toEqual({
            id: sellerId,
            dropiId: 2563,
            name: 'Jesus',
            storeName: 'glopi.cl',
            badge: 'PREMIUM',
            planName: 'SUPPLIER PREMIUM'
        });
    });
});

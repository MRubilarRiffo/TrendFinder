import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import { getSalesPerformance } from '../../src/domain/useCases/getSalesPerformance.js';
import { getProductPerformance } from '../../src/domain/useCases/getProductPerformance.js';
import { getLatestProducts } from '../../src/domain/useCases/getLatestProducts.js';
import { searchProducts } from '../../src/domain/useCases/searchProducts.js';
import { getSellers } from '../../src/domain/useCases/getSellers.js';
import { getSellerDetails } from '../../src/domain/useCases/getSellerDetails.js';
import { syncInventoryBatch } from '../../src/domain/useCases/syncInventoryBatch.js';
import { ValidationError } from '../../src/domain/errors/ValidationError.js';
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

        // Seller with 0-sale product is included via getSalesPerformance({ sellerId })
        const sellerPerf = await getSalesPerformance({ sellerId, days: 7, sortBy: 'sales_asc', now }, repos);
        expect(sellerPerf.rows).toHaveLength(1);
        expect(sellerPerf.rows[0].product.name).toBe('Auriculares Pro');
        expect(sellerPerf.rows[0].metrics.totalQuantitySold).toBe(0);
        expect(sellerPerf.rows[0].product.stock).toBe(25);

        const auricularPerf = await getProductPerformance(
            { productId: sellerPerf.rows[0].product.id, now },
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

    it('supports getSalesPerformance with sellerId (0-sale + active products, sales/sales_asc/dropScore, cursors, country) and rejects invalid SellerRepository.findSellers sortBy', async () => {
        const now = new Date('2026-06-10T12:00:00Z');
        const seller = await db.Seller.create({
            dropiId: 8801,
            country: 'Chile',
            name: 'Vendedor Mix',
            storeName: 'mix.cl',
            badge: 'VERIFICADO',
            planName: 'PRO'
        });
        const otherSeller = await db.Seller.create({
            dropiId: 8802,
            country: 'Colombia',
            name: 'Otro Vendedor',
            storeName: 'otro.co'
        });

        const pZero = await db.Product.create({
            dropiId: 9001,
            name: 'Producto Sin Ventas',
            country: 'Chile',
            sale_price: 5000,
            image: ' https://cdn.cl/zero1.jpg , https://cdn.cl/zero2.jpg ',
            url: 'https://dropi.cl/9001',
            SellerId: seller.id
        });
        const pMid = await db.Product.create({
            dropiId: 9002,
            name: 'Producto Medio',
            country: 'Chile',
            sale_price: 12000,
            image: 'https://cdn.cl/mid.jpg',
            url: 'https://dropi.cl/9002',
            SellerId: seller.id
        });
        const pTop = await db.Product.create({
            dropiId: 9003,
            name: 'Producto Top',
            country: 'Chile',
            sale_price: 6000,
            image: 'https://cdn.cl/top.jpg',
            url: 'https://dropi.cl/9003',
            SellerId: seller.id
        });
        const pOther = await db.Product.create({
            dropiId: 9004,
            name: 'Producto Otro',
            country: 'Colombia',
            sale_price: 8000,
            url: 'https://dropi.co/9004',
            SellerId: otherSeller.id
        });

        await db.Stock.bulkCreate([
            { ProductId: pZero.id, quantity: 40 },
            { ProductId: pMid.id, quantity: 20 },
            { ProductId: pTop.id, quantity: 90 },
            { ProductId: pOther.id, quantity: 10 }
        ]);
        await db.ProductSale.bulkCreate([
            { ProductId: pMid.id, quantitySold: 4, saleDate: new Date('2026-06-08T10:00:00Z') },
            { ProductId: pTop.id, quantitySold: 15, saleDate: new Date('2026-06-09T10:00:00Z') },
            { ProductId: pOther.id, quantitySold: 50, saleDate: new Date('2026-06-09T10:00:00Z') }
        ]);

        // Global (without sellerId) excludes 0-sale products
        const globalSales = await getSalesPerformance(
            { days: 7, country: 'Chile', sortBy: 'sales', now },
            repos
        );
        expect(globalSales.rows.map((r) => r.product.id)).toEqual([pTop.id, pMid.id]);

        // With sellerId + sales (DESC): top -> mid -> zero
        const sellerDesc = await getSalesPerformance(
            { days: 7, sellerId: seller.id, sortBy: 'sales', limit: 10, now },
            repos
        );
        expect(sellerDesc.rows.map((r) => r.product.id)).toEqual([pTop.id, pMid.id, pZero.id]);
        expect(sellerDesc.rows[2].metrics.totalQuantitySold).toBe(0);
        expect(sellerDesc.rows[2].product.image).toBe('https://cdn.cl/zero1.jpg');
        expect(sellerDesc.rows[2].product.stock).toBe(40);

        // With sellerId + sales_asc (ASC) + cursor next/prev
        const ascPage1 = await getSalesPerformance(
            { days: 7, sellerId: seller.id, sortBy: 'sales_asc', limit: 2, now },
            repos
        );
        expect(ascPage1.hasMore).toBe(true);
        expect(ascPage1.rows.map((r) => r.product.id)).toEqual([pZero.id, pMid.id]);

        const ascPage2 = await getSalesPerformance(
            {
                days: 7,
                sellerId: seller.id,
                sortBy: 'sales_asc',
                limit: 2,
                cursor: {
                    value: ascPage1.rows[1].metrics.totalQuantitySold,
                    id: ascPage1.rows[1].id,
                    dir: 'next'
                },
                now
            },
            repos
        );
        expect(ascPage2.hasMore).toBe(false);
        expect(ascPage2.rows.map((r) => r.product.id)).toEqual([pTop.id]);

        const ascBack = await getSalesPerformance(
            {
                days: 7,
                sellerId: seller.id,
                sortBy: 'sales_asc',
                limit: 2,
                cursor: {
                    value: ascPage2.rows[0].metrics.totalQuantitySold,
                    id: ascPage2.rows[0].id,
                    dir: 'prev'
                },
                now
            },
            repos
        );
        expect(ascBack.isPrev).toBe(true);
        expect(ascBack.rows.map((r) => r.product.id)).toEqual([pZero.id, pMid.id]);

        // With sellerId + dropScore
        const byDropScore = await getSalesPerformance(
            { days: 7, sellerId: seller.id, sortBy: 'dropScore', limit: 10, now },
            repos
        );
        expect(byDropScore.rows).toHaveLength(3);
        expect(byDropScore.rows[0].metrics.dropScore).toBeGreaterThanOrEqual(
            byDropScore.rows[1].metrics.dropScore
        );
        expect(byDropScore.rows[1].metrics.dropScore).toBeGreaterThanOrEqual(
            byDropScore.rows[2].metrics.dropScore
        );

        // Combined sellerId + country filter
        const wrongCountry = await getSalesPerformance(
            { days: 7, sellerId: seller.id, country: 'Colombia', now },
            repos
        );
        expect(wrongCountry.rows).toEqual([]);

        // SellerRepository.findSellers rejects invalid sortBy with ValidationError
        await expect(
            repos.sellerRepository.findSellers({
                startDate: new Date('2026-06-04T00:00:00Z'),
                endDate: now,
                sortBy: 'not_a_valid_sort'
            })
        ).rejects.toBeInstanceOf(ValidationError);
    });
});

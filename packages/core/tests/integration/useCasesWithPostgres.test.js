import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import { getSalesPerformance } from '../../src/domain/useCases/getSalesPerformance.js';
import { getProductPerformance } from '../../src/domain/useCases/getProductPerformance.js';
import { getLatestProducts } from '../../src/domain/useCases/getLatestProducts.js';
import { searchProducts } from '../../src/domain/useCases/searchProducts.js';
import { syncInventoryBatch } from '../../src/domain/useCases/syncInventoryBatch.js';
import { buildSalesSnapshots } from '../../src/domain/useCases/buildSalesSnapshots.js';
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
        await db.Category.create({ name: 'Otros' });
    });

    afterAll(async () => {
        if (db?.sequelize) {
            await db.sequelize.close();
        }
    });

    it('runs full pipeline: syncInventoryBatch -> buildSalesSnapshots -> getSalesPerformance -> getProductPerformance -> catalogue', async () => {
        const now = new Date('2026-06-10T12:00:00Z');
        const threeDaysAgo = new Date(now.getTime() - 72 * 3600 * 1000);

        const priorRun = await repos.workerRunRepository.startRun('scraper');
        await repos.workerRunRepository.finishRun(priorRun.id, threeDaysAgo);

        const existingProd = await db.Product.create({
            dropiId: 7001,
            name: 'Smartwatch Ultra',
            country: 'Chile',
            sale_price: 20000,
            suggested_price: 38000,
            url: 'https://dropi.cl/7001'
        });
        await db.Stock.create({ ProductId: existingProd.id, quantity: 60 });

        const syncResult = await syncInventoryBatch(
            {
                existingProductsWithStock: [{ id: existingProd.id, stock: 30 }],
                nonexistentProducts: [
                    {
                        id: 7002,
                        name: 'Auriculares Pro',
                        stock: 25,
                        gallery: [{ urlS3: 'audifonos.jpg' }],
                        categories: [{ name: 'Otro' }],
                        sale_price: 15000,
                        suggested_price: 29990
                    }
                ],
                dropiDetailsBaseUrl: 'https://dropi.cl/product/',
                country: 'Chile',
                now
            },
            repos
        );

        expect(syncResult.redistributedCount).toBe(1);
        expect(syncResult.salesCreatedCount).toBe(3);
        expect(syncResult.createdProductsCount).toBe(1);

        const snapshotNow = new Date('2026-06-11T04:00:00Z');
        const snapSummary = await buildSalesSnapshots({ now: snapshotNow }, repos);
        expect(snapSummary.periods[1]).toBe(1);
        expect(snapSummary.periods[7]).toBe(1);
        expect(snapSummary.periods[30]).toBe(1);

        const snapPerf = await getSalesPerformance({ days: 7, country: 'Chile' }, repos);
        expect(snapPerf.source).toBe('snapshot');
        expect(snapPerf.rows).toHaveLength(1);
        expect(snapPerf.rows[0].metrics.totalQuantitySold).toBe(30);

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
        expect(prodPerf.metrics.totalQuantitySold).toBe(30);
        expect(prodPerf.metrics.maxDailySales).toBe(10);
        expect(prodPerf.metrics.totalProfit).toBeUndefined();
        expect(prodPerf.metrics.salesAverage).toBeUndefined();
        expect(prodPerf.metrics.breakoutScore).toBeUndefined();

        const latest = await getLatestProducts({ limit: 10, country: 'Chile' }, repos);
        expect(latest).toHaveLength(2);
        expect(latest[0].financialBreakdown).toBeUndefined();
        expect(latest[0].dropiId).toBeUndefined();

        const searched = await searchProducts(
            { searchTerm: 'auriculares', country: 'Chile', financialParams: { desiredProfitCod: 15000 } },
            repos
        );
        expect(searched.totalMatches).toBe(1);
        expect(searched.products[0].name).toBe('Auriculares Pro');
        expect(searched.products[0].dropiId).toBeUndefined();
        expect(searched.products[0].financialBreakdown.cod.weightedProfit).toBe(15000);
    });
});

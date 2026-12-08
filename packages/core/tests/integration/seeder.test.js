import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import { createRepositories } from '../../src/infra/repositories/createRepositories.js';
import { seedDatabase } from '../../src/infra/seeders/seedDatabase.js';
import { getSalesPerformance } from '../../src/domain/useCases/getSalesPerformance.js';
import { setupPostgresTestDb, resetPostgresTestDb } from '../helpers/pgTestDb.js';

describe('Optimized Bulk Seeder (Integration - PostgreSQL 19)', () => {
    let db;

    beforeAll(async () => {
        db = await setupPostgresTestDb();
    });

    beforeEach(async () => {
        await resetPostgresTestDb(db);
    });

    afterAll(async () => {
        if (db?.sequelize) {
            await db.sequelize.close();
        }
    });

    it('seeds all tables in batches quickly (with ProductVariations and no SalesSnapshots) for getSalesPerformance', async () => {
        const summary = await seedDatabase(db, {
            productCount: 70,
            days: 30,
            batchSize: 500,
            seed: 42
        });

        expect(summary.products).toBe(70);
        expect(summary.stocks).toBe(70);
        expect(summary.productVariations).toBeGreaterThanOrEqual(70);
        expect(summary.categories).toBeGreaterThanOrEqual(10);
        expect(summary.productCategories).toBeGreaterThanOrEqual(70);
        expect(summary.productSales).toBeGreaterThan(700);
        expect(summary.workerRuns).toBe(1);
        expect(summary.durationMs).toBeLessThan(5000);

        expect(await db.Product.count()).toBe(70);
        expect(await db.Stock.count()).toBe(70);
        expect(await db.ProductVariation.count()).toBe(summary.productVariations);
        expect(await db.WorkerRun.count()).toBe(1);

        const { salesRepository } = createRepositories(db);
        for (const days of [1, 7, 15, 30]) {
            const result = await getSalesPerformance(
                { days, sortBy: 'profit', limit: 10 },
                { salesRepository }
            );
            expect(result.source).toBe('product_sale');
            expect(result.rows.length).toBeGreaterThan(0);
            expect(result.rows[0].metrics.dailySales).toHaveLength(days);
            expect(result.rows[0].metrics.dropScore).toBeGreaterThanOrEqual(0);
            expect(result.rows[0].metrics.dropScore).toBeLessThanOrEqual(100);
        }
    });

    it('supports reset: true idempotently via TRUNCATE RESTART IDENTITY CASCADE', async () => {
        await seedDatabase(db, { productCount: 25, days: 30, batchSize: 200 });
        const secondRun = await seedDatabase(db, {
            productCount: 35,
            days: 30,
            batchSize: 200,
            reset: true
        });

        expect(secondRun.products).toBe(35);
        expect(await db.Product.count()).toBe(35);
        expect(await db.Stock.count()).toBe(35);
        expect(await db.ProductVariation.count()).toBe(secondRun.productVariations);
    });
});

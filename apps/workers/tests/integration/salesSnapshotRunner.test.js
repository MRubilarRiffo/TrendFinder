import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import { createDatabase } from '@trendfinder/core/infra/database.js';
import { isMainModule, main, runSnapshots } from '../../src/snapshots/salesSnapshotRunner.js';
import { setupPostgresTestDb, resetPostgresTestDb } from '../helpers/pgTestDb.js';

describe('salesSnapshotRunner (Integration with PostgreSQL 19)', () => {
    let db;

    beforeAll(async () => {
        db = await setupPostgresTestDb();
    });

    beforeEach(async () => {
        await resetPostgresTestDb(db);
    });

    afterAll(async () => {
        if (db?.conn) {
            await db.conn.close();
        }
    });

    it('builds 1/7/30-day sales snapshots and records WorkerRun finished', async () => {
        const product = await db.Product.create({
            dropiId: 5001,
            name: 'Snapshot Lamp',
            country: 'Colombia',
            sale_price: 20000,
            suggested_price: 60000,
            url: 'https://app.dropi.co/product/5001/snapshot-lamp'
        });

        await db.ProductSale.create({
            ProductId: product.id,
            quantitySold: 5,
            saleDate: new Date('2026-06-09T14:00:00Z')
        });
        await db.ProductSale.create({
            ProductId: product.id,
            quantitySold: 3,
            saleDate: new Date('2026-06-05T10:00:00Z')
        });

        const result = await runSnapshots({
            db,
            now: new Date('2026-06-10T04:30:00Z'),
            logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
        });

        expect(result.status).toBe('finished');
        expect(result.periods).toEqual({ 1: 1, 7: 1, 30: 1 });

        const snapshots = await db.SalesSnapshot.findAll({ order: [['periodDays', 'ASC']] });
        expect(snapshots).toHaveLength(3);
        expect(snapshots[0].periodDays).toBe(1);
        expect(snapshots[0].totalQuantitySold).toBe(5);
        expect(snapshots[1].periodDays).toBe(7);
        expect(snapshots[1].totalQuantitySold).toBe(8);
        expect(snapshots[2].periodDays).toBe(30);
        expect(snapshots[2].totalQuantitySold).toBe(8);

        const runs = await db.WorkerRun.findAll();
        expect(runs).toHaveLength(1);
        expect(runs[0].workerName).toBe('snapshots');
        expect(runs[0].status).toBe('finished');
        expect(runs[0].finishedAt).toBeTruthy();
    });

    it('marks WorkerRun failed and closes db.conn.close() in finally when snapshot computation fails', async () => {
        const isolatedDb = createDatabase(process.env);
        const closeSpy = vi.spyOn(isolatedDb.conn, 'close');
        vi.spyOn(isolatedDb.ProductSale, 'findAll').mockRejectedValueOnce(
            new Error('Forced Postgres failure')
        );

        await expect(
            runSnapshots({
                createDb: () => isolatedDb,
                closeDb: true,
                now: new Date('2026-06-10T04:30:00Z'),
                logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
            })
        ).rejects.toThrow('Forced Postgres failure');

        expect(closeSpy).toHaveBeenCalledTimes(1);

        const runs = await db.WorkerRun.findAll();
        expect(runs).toHaveLength(1);
        expect(runs[0].status).toBe('failed');
        expect(runs[0].errorMessage).toContain('Forced Postgres failure');
    });

    it('closes db.conn.close() in finally on successful createDb run', async () => {
        const isolatedDb = createDatabase(process.env);
        const closeSpy = vi.spyOn(isolatedDb.conn, 'close');

        const result = await runSnapshots({
            createDb: () => isolatedDb,
            closeDb: true,
            now: new Date('2026-06-10T04:30:00Z'),
            logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
        });

        expect(result.status).toBe('finished');
        expect(closeSpy).toHaveBeenCalledTimes(1);
    });

    it('main() exits with 0 on success and 1 on failure, and isMainModule defaults false under Vitest', async () => {
        expect(isMainModule()).toBe(false);

        const exitOk = vi.fn();
        await main({
            db,
            now: new Date('2026-06-10T04:30:00Z'),
            exitFn: exitOk,
            logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
        });
        expect(exitOk).toHaveBeenCalledWith(0);

        const exitFail = vi.fn();
        await main({
            env: { NODE_ENV: 'production' },
            exitFn: exitFail,
            logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
        });
        expect(exitFail).toHaveBeenCalledWith(1);
    });
});

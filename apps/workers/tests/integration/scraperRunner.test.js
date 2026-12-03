import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import { createDatabase } from '@trendfinder/core/infra/database.js';
import { extractDropiTotalStock } from '@trendfinder/core/domain/useCases/shared/dropiNormalization.js';
import { isMainModule, main, runScraper } from '../../src/scraper/scraperRunner.js';
import { setupPostgresTestDb, resetPostgresTestDb } from '../helpers/pgTestDb.js';

describe('scraperRunner (Integration with PostgreSQL 19 + mocked Dropi client)', () => {
    let db;

    const workerConfig = {
        imgBaseUrl: 'https://cdn.dropi.test/',
        pagesPerBatch: 2,
        pageSize: 40,
        countries: [
            {
                code: 'CL',
                country: 'Chile',
                requiresUserVerified: false,
                apiProductsUrl: 'https://api.dropi.cl/integrations/products/index',
                detailsProductsUrl: 'https://app.dropi.cl/product/'
            }
        ]
    };

    beforeAll(async () => {
        db = await setupPostgresTestDb();
    });

    beforeEach(async () => {
        await resetPostgresTestDb(db);
        await db.Category.create({ name: 'Tecnología' });
        await db.Category.create({ name: 'Otros' });
    });

    afterAll(async () => {
        if (db?.conn) {
            await db.conn.close();
        }
    });

    it('syncs new and existing products, records organic sales, and marks WorkerRun as finished', async () => {
        const existingProduct = await db.Product.create({
            dropiId: 1001,
            name: 'Existing Watch',
            country: 'Chile',
            sale_price: 15000,
            suggested_price: 35000,
            url: 'https://app.dropi.cl/product/1001/existing-watch'
        });
        await db.Stock.create({ ProductId: existingProduct.id, quantity: 50 });

        const mockDropiClient = {
            fetchProductsPage: vi.fn(async ({ startData }) => {
                if (startData === 0) {
                    return {
                        success: true,
                        count: 2,
                        data: [
                            {
                                id: 1001,
                                name: 'Existing Watch',
                                stock: 38,
                                warehouse_product: [],
                                variations: []
                            },
                            {
                                id: 1002,
                                name: 'Nuevo Gadget',
                                stock: 0,
                                warehouse_product: [{ stock: 12 }, { stock: 8 }],
                                variations: [],
                                gallery: [{ urlS3: 'gadget.png' }],
                                categories: [{ name: 'Tecnología' }],
                                sale_price: 12000,
                                suggested_price: 29990
                            }
                        ]
                    };
                }
                return { success: true, count: 2, data: [] };
            })
        };

        const result = await runScraper({
            db,
            workerConfig,
            dropiClient: mockDropiClient,
            now: new Date('2026-06-10T10:00:00Z'),
            staggerMs: 0,
            logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
        });

        expect(result.status).toBe('finished');
        expect(result.countries[0].productsSynced).toBe(2);

        const products = await db.Product.findAll({ order: [['dropiId', 'ASC']] });
        expect(products).toHaveLength(2);
        expect(products[1].name).toBe('Nuevo Gadget');
        expect(products[1].image).toBe('https://cdn.dropi.test/gadget.png');

        const existingStock = await db.Stock.findOne({ where: { ProductId: existingProduct.id } });
        expect(existingStock.quantity).toBe(38);

        const newStock = await db.Stock.findOne({ where: { ProductId: products[1].id } });
        expect(newStock.quantity).toBe(20);

        const sales = await db.ProductSale.findAll({ where: { ProductId: existingProduct.id } });
        expect(sales).toHaveLength(1);
        expect(sales[0].quantitySold).toBe(12);

        const runs = await db.WorkerRun.findAll();
        expect(runs).toHaveLength(1);
        expect(runs[0].workerName).toBe('scraper');
        expect(runs[0].status).toBe('finished');
        expect(runs[0].finishedAt).toBeTruthy();
        expect(runs[0].errorMessage).toBeNull();
    });

    it('marks WorkerRun as failed and closes db.conn.close() in finally on error', async () => {
        const isolatedDb = createDatabase(process.env);
        const closeSpy = vi.spyOn(isolatedDb.conn, 'close');
        const mockDropiClient = {
            fetchProductsPage: vi.fn().mockRejectedValue(new Error('Dropi network meltdown'))
        };

        await expect(
            runScraper({
                createDb: () => isolatedDb,
                closeDb: true,
                workerConfig,
                dropiClient: mockDropiClient,
                staggerMs: 0,
                logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
            })
        ).rejects.toThrow('Dropi network meltdown');

        expect(closeSpy).toHaveBeenCalledTimes(1);

        const failedRuns = await db.WorkerRun.findAll();
        expect(failedRuns).toHaveLength(1);
        expect(failedRuns[0].status).toBe('failed');
        expect(failedRuns[0].errorMessage).toContain('Dropi network meltdown');
    });

    it('closes db.conn.close() in finally on successful createDb run', async () => {
        const isolatedDb = createDatabase(process.env);
        const closeSpy = vi.spyOn(isolatedDb.conn, 'close');
        const mockDropiClient = {
            fetchProductsPage: vi.fn().mockResolvedValue({ success: true, count: 0, data: [] })
        };

        const result = await runScraper({
            createDb: () => isolatedDb,
            closeDb: true,
            workerConfig,
            dropiClient: mockDropiClient,
            staggerMs: 0,
            logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
        });

        expect(result.status).toBe('finished');
        expect(closeSpy).toHaveBeenCalledTimes(1);
    });

    it('extracts total stock across base, warehouse, and variation stocks', () => {
        expect(extractDropiTotalStock({ stock: 10 })).toBe(10);
        expect(extractDropiTotalStock({ stock: 2, warehouse_product: [{ stock: 5 }, { stock: 3 }] })).toBe(
            10
        );
        expect(
            extractDropiTotalStock({
                stock: 0,
                variations: [{ stock: 7 }, { warehouse_product_variation: [{ stock: 4 }, { stock: 2 }] }]
            })
        ).toBe(13);
    });

    it('main() exits with 0 on success and 1 on failure, and isMainModule defaults false under Vitest', async () => {
        expect(isMainModule()).toBe(false);

        const exitOk = vi.fn();
        await main({
            db,
            workerConfig,
            dropiClient: {
                fetchProductsPage: vi.fn().mockResolvedValue({ success: true, count: 0, data: [] })
            },
            staggerMs: 0,
            exitFn: exitOk,
            logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
        });
        expect(exitOk).toHaveBeenCalledWith(0);

        const exitFail = vi.fn();
        await main({
            env: {},
            exitFn: exitFail,
            logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
        });
        expect(exitFail).toHaveBeenCalledWith(1);
    });
});

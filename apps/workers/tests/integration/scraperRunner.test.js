import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import { createDatabase } from '@trendfinder/core/infra/database.js';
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
    });

    afterAll(async () => {
        if (db?.conn) {
            await db.conn.close();
        }
    });

    it('syncs new and existing products with full metadata, variations and real categories, and stops immediately when data.length < pageSize', async () => {
        const existingProduct = await db.Product.create({
            dropiId: 1001,
            name: 'Existing Watch',
            country: 'Chile',
            sale_price: 15000,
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
                                name: 'Existing Watch Pro',
                                sku: 'WATCH-1001',
                                stock: 38,
                                sale_price: 16500,
                                warehouse_product: [],
                                variations: [],
                                gallery: [{ urlS3: 'watch-pro.png' }],
                                categories: [{ name: 'Accesorios' }]
                            },
                            {
                                id: 1002,
                                name: 'Nuevo Gadget',
                                sku: 'GADGET-1002',
                                stock: 0,
                                warehouse_product: [{ stock: 12 }, { stock: 8 }],
                                variations: [],
                                gallery: [{ urlS3: 'gadget.png' }],
                                categories: [{ name: 'Tecnología' }],
                                sale_price: 12000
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
        // Only 1 batch of 2 pages fetched; stopped immediately because page 1 had 2 < 40 items (no trailing batch)
        expect(mockDropiClient.fetchProductsPage).toHaveBeenCalledTimes(2);

        const products = await db.Product.findAll({ order: [['dropiId', 'ASC']] });
        expect(products).toHaveLength(2);
        expect(products[0].name).toBe('Existing Watch Pro');
        expect(Number(products[0].sale_price)).toBe(16500);
        expect(products[0].image).toBe('https://cdn.dropi.test/watch-pro.png');
        expect(products[1].name).toBe('Nuevo Gadget');
        expect(products[1].image).toBe('https://cdn.dropi.test/gadget.png');

        const existingStock = await db.Stock.findOne({ where: { ProductId: existingProduct.id } });
        expect(existingStock.quantity).toBe(38);

        const newStock = await db.Stock.findOne({ where: { ProductId: products[1].id } });
        expect(newStock.quantity).toBe(20);

        const variations = await db.ProductVariation.findAll({ order: [['ProductId', 'ASC']] });
        expect(variations).toHaveLength(2);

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

    it('pipelines multi-batch pagination and queries WorkerRuns lastFinishedRun only once per run', async () => {
        const p1 = await db.Product.create({
            dropiId: 2001,
            name: 'Item A',
            country: 'Chile',
            sale_price: 5000,
            url: 'https://app.dropi.cl/product/2001/item-a'
        });
        await db.Stock.create({ ProductId: p1.id, quantity: 20 });

        const p3 = await db.Product.create({
            dropiId: 2003,
            name: 'Item C',
            country: 'Chile',
            sale_price: 7000,
            url: 'https://app.dropi.cl/product/2003/item-c'
        });
        await db.Stock.create({ ProductId: p3.id, quantity: 12 });

        const multiBatchConfig = {
            ...workerConfig,
            pagesPerBatch: 1,
            pageSize: 2
        };

        const findOneSpy = vi.spyOn(db.WorkerRun, 'findOne');

        const mockDropiClient = {
            fetchProductsPage: vi.fn(async ({ startData }) => {
                if (startData === 0) {
                    // Full page (length === pageSize) -> triggers prefetch of batch 2
                    return {
                        success: true,
                        count: 3,
                        data: [
                            { id: 2001, name: 'Item A', stock: 10, sale_price: 5000, variations: [] },
                            { id: 2002, name: 'Item B', stock: 15, sale_price: 6000, variations: [] }
                        ]
                    };
                }
                if (startData === 2) {
                    // Partial page (length < pageSize) -> stops pagination immediately (no batch 3!)
                    return {
                        success: true,
                        count: 3,
                        data: [{ id: 2003, name: 'Item C', stock: 8, sale_price: 7000, variations: [] }]
                    };
                }
                throw new Error(`Unexpected trailing batch request at startData=${startData}`);
            })
        };

        const result = await runScraper({
            db,
            workerConfig: multiBatchConfig,
            dropiClient: mockDropiClient,
            now: new Date('2026-06-10T11:00:00Z'),
            staggerMs: 0,
            logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
        });

        expect(result.status).toBe('finished');
        expect(result.countries[0].pagesProcessed).toBe(2);
        expect(result.countries[0].productsSynced).toBe(3);
        // Only 2 pages requested; zero trailing empty page request
        expect(mockDropiClient.fetchProductsPage).toHaveBeenCalledTimes(2);
        // lastFinishedRun (status: 'finished') queried once per run, not per batch even with existing products in both batches
        const lastFinishedQueries = findOneSpy.mock.calls.filter(
            ([query]) => query?.where?.status === 'finished'
        );
        expect(lastFinishedQueries).toHaveLength(1);

        findOneSpy.mockRestore();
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

    it('reuses sellerIdCache across batches for identical seller metadata, persists SellerId on Products, and makes 0 extra HTTP requests', async () => {
        const existingProduct = await db.Product.create({
            dropiId: 3001,
            name: 'Existing Without Seller',
            country: 'Chile',
            sale_price: 8000,
            url: 'https://app.dropi.cl/product/3001/existing-without-seller',
            SellerId: null
        });
        await db.Stock.create({ ProductId: existingProduct.id, quantity: 25 });

        const sellerBulkCreateSpy = vi.spyOn(db.Seller, 'bulkCreate');
        const multiBatchConfig = {
            ...workerConfig,
            pagesPerBatch: 1,
            pageSize: 3
        };

        const mockDropiClient = {
            fetchProductsPage: vi.fn(async ({ startData }) => {
                if (startData === 0) {
                    return {
                        success: true,
                        count: 4,
                        data: [
                            {
                                id: 3001,
                                name: 'Existing Without Seller',
                                stock: 20,
                                sale_price: 8000,
                                variations: [],
                                user: {
                                    id: 501,
                                    name: 'Vendedor\u00a0Alpha ',
                                    store_name: 'alpha.cl',
                                    category_user: { name: 'PREMIUM', user_id: 9999 },
                                    plan: { name: 'SUPPLIER PREMIUM' }
                                }
                            },
                            {
                                id: 3002,
                                name: 'Producto Alpha 2',
                                stock: 10,
                                sale_price: 9000,
                                variations: [],
                                user: {
                                    id: 501,
                                    name: 'Vendedor Alpha',
                                    store_name: 'alpha.cl',
                                    category_user: { name: 'PREMIUM', user_id: 9999 },
                                    plan: { name: 'SUPPLIER PREMIUM' }
                                }
                            },
                            {
                                id: 3003,
                                name: 'Producto Sin Vendedor',
                                stock: 5,
                                sale_price: 4000,
                                variations: [],
                                user: null
                            }
                        ]
                    };
                }
                if (startData === 3) {
                    return {
                        success: true,
                        count: 4,
                        data: [
                            {
                                id: 3004,
                                name: 'Producto Alpha Batch 2',
                                stock: 14,
                                sale_price: 11000,
                                variations: [],
                                user: {
                                    id: 501,
                                    name: 'Vendedor Alpha',
                                    store_name: 'alpha.cl',
                                    category_user: { name: 'PREMIUM', user_id: 9999 },
                                    plan: { name: 'SUPPLIER PREMIUM' }
                                }
                            }
                        ]
                    };
                }
                throw new Error(`Unexpected HTTP request at startData=${startData}`);
            })
        };

        try {
            const result = await runScraper({
                db,
                workerConfig: multiBatchConfig,
                dropiClient: mockDropiClient,
                now: new Date('2026-06-10T12:00:00Z'),
                staggerMs: 0,
                logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
            });

            expect(result.status).toBe('finished');
            expect(result.countries[0].productsSynced).toBe(4);
            expect(mockDropiClient.fetchProductsPage).toHaveBeenCalledTimes(2);
            // Batch 2 reutiliza sellerIdCache: solo 1 bulkCreate de Sellers en toda la ejecución
            expect(sellerBulkCreateSpy).toHaveBeenCalledTimes(1);

            const sellers = await db.Seller.findAll();
            expect(sellers).toHaveLength(1);
            expect(sellers[0].dropiId).toBe(501);
            expect(sellers[0].country).toBe('Chile');
            expect(sellers[0].name).toBe('Vendedor Alpha');
            expect(sellers[0].storeName).toBe('alpha.cl');
            expect(sellers[0].badge).toBe('PREMIUM');
            expect(sellers[0].planName).toBe('SUPPLIER PREMIUM');

            const products = await db.Product.findAll({ order: [['dropiId', 'ASC']] });
            expect(products).toHaveLength(4);
            expect(products[0].SellerId).toBe(sellers[0].id);
            expect(products[1].SellerId).toBe(sellers[0].id);
            expect(products[2].SellerId).toBeNull();
            expect(products[3].SellerId).toBe(sellers[0].id);
        } finally {
            sellerBulkCreateSpy.mockRestore();
        }
    });

    it('detects seller metadata changes across batches via sellerIdCache fingerprint and updates Sellers without extra HTTP calls', async () => {
        const sellerBulkCreateSpy = vi.spyOn(db.Seller, 'bulkCreate');
        const multiBatchConfig = {
            ...workerConfig,
            pagesPerBatch: 1,
            pageSize: 2
        };

        const mockDropiClient = {
            fetchProductsPage: vi.fn(async ({ startData }) => {
                if (startData === 0) {
                    return {
                        success: true,
                        count: 3,
                        data: [
                            {
                                id: 4001,
                                name: 'Producto Beta 1',
                                stock: 12,
                                sale_price: 10000,
                                variations: [],
                                user: {
                                    id: 601,
                                    name: 'Tienda Beta',
                                    store_name: 'beta-old.cl',
                                    category_user: { name: 'VERIFICADO', user_id: 8888 },
                                    plan: { name: 'SUPPLIER' }
                                }
                            },
                            {
                                id: 4002,
                                name: 'Producto Beta 2',
                                stock: 8,
                                sale_price: 12000,
                                variations: [],
                                user: {
                                    id: 601,
                                    name: 'Tienda Beta',
                                    store_name: 'beta-old.cl',
                                    category_user: { name: 'VERIFICADO', user_id: 8888 },
                                    plan: { name: 'SUPPLIER' }
                                }
                            }
                        ]
                    };
                }
                if (startData === 2) {
                    return {
                        success: true,
                        count: 3,
                        data: [
                            {
                                id: 4003,
                                name: 'Producto Beta 3',
                                stock: 15,
                                sale_price: 14000,
                                variations: [],
                                user: {
                                    id: 601,
                                    name: 'Tienda Beta Renovada',
                                    store_name: 'beta-new.cl',
                                    category_user: { name: 'PREMIUM', user_id: 8888 },
                                    plan: { name: 'SUPPLIER PREMIUM' }
                                }
                            }
                        ]
                    };
                }
                throw new Error(`Unexpected HTTP request at startData=${startData}`);
            })
        };

        try {
            const result = await runScraper({
                db,
                workerConfig: multiBatchConfig,
                dropiClient: mockDropiClient,
                now: new Date('2026-06-10T13:00:00Z'),
                staggerMs: 0,
                logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
            });

            expect(result.status).toBe('finished');
            expect(result.countries[0].productsSynced).toBe(3);
            expect(mockDropiClient.fetchProductsPage).toHaveBeenCalledTimes(2);
            // Batch 1 inserta el vendedor y batch 2 detecta cambio de huella y actualiza metadatos
            expect(sellerBulkCreateSpy).toHaveBeenCalledTimes(2);

            const sellers = await db.Seller.findAll();
            expect(sellers).toHaveLength(1);
            expect(sellers[0].dropiId).toBe(601);
            expect(sellers[0].name).toBe('Tienda Beta Renovada');
            expect(sellers[0].storeName).toBe('beta-new.cl');
            expect(sellers[0].badge).toBe('PREMIUM');
            expect(sellers[0].planName).toBe('SUPPLIER PREMIUM');

            const products = await db.Product.findAll({ order: [['dropiId', 'ASC']] });
            expect(products).toHaveLength(3);
            for (const product of products) {
                expect(product.SellerId).toBe(sellers[0].id);
            }
        } finally {
            sellerBulkCreateSpy.mockRestore();
        }
    });
});

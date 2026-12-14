import { describe, it, expect, vi } from 'vitest';
import { syncInventoryBatch } from '../../src/domain/useCases/syncInventoryBatch.js';

describe('syncInventoryBatch useCase (Unit - In-Memory Repos)', () => {
    const createInMemoryDeps = ({
        existingRows = [],
        categories = [],
        sellers = [],
        lastFinishedAt = null
    } = {}) => {
        const categoryStore = categories.map((c) => ({ ...c }));
        let nextCatId = categoryStore.reduce((max, c) => Math.max(max, c.id), 0) + 1;
        const sellerStore = sellers.map((s) => ({ ...s }));
        let nextSellerId = sellerStore.reduce((max, s) => Math.max(max, s.id), 0) + 1;

        const appliedUpdates = [];
        const createdProducts = [];

        const inventoryRepository = {
            ensureCategoriesByNames: vi.fn(async (names) => {
                const results = [];
                for (const name of names) {
                    let found = categoryStore.find((c) => c.name.toLowerCase() === name.toLowerCase());
                    if (!found) {
                        found = { id: nextCatId++, name };
                        categoryStore.push(found);
                    }
                    results.push(found);
                }
                return results;
            }),
            ensureSellers: vi.fn(async (sellerList) => {
                const map = new Map();
                for (const seller of sellerList) {
                    const key = `${seller.country}:${seller.dropiId}`;
                    let found = sellerStore.find(
                        (s) => s.country === seller.country && s.dropiId === seller.dropiId
                    );
                    if (!found) {
                        found = {
                            id: nextSellerId++,
                            dropiId: seller.dropiId,
                            country: seller.country,
                            name: seller.name,
                            storeName: seller.storeName ?? null,
                            badge: seller.badge ?? null,
                            planName: seller.planName ?? null
                        };
                        sellerStore.push(found);
                    } else {
                        Object.assign(found, {
                            name: seller.name,
                            storeName: seller.storeName ?? null,
                            badge: seller.badge ?? null,
                            planName: seller.planName ?? null
                        });
                    }
                    map.set(key, { id: found.id, fingerprint: seller.fingerprint });
                }
                return map;
            }),
            findExistingProductsForSync: vi.fn(async (ids) =>
                existingRows.filter((row) => ids.includes(row.id))
            ),
            applyExistingProductUpdates: vi.fn(async (payload) => {
                appliedUpdates.push(payload);
            }),
            createProductsWithDetails: vi.fn(async (prepared) => {
                createdProducts.push(...prepared);
                return prepared;
            })
        };

        const workerRunRepository = {
            getLastFinishedRun: vi.fn(async () =>
                lastFinishedAt
                    ? { id: 1, workerName: 'scraper', status: 'finished', finishedAt: lastFinishedAt }
                    : null
            )
        };

        return {
            inventoryRepository,
            workerRunRepository,
            appliedUpdates,
            createdProducts,
            categoryStore,
            sellerStore
        };
    };

    const baseExistingRow = (overrides = {}) => ({
        id: 10,
        dropiId: 500,
        name: 'Producto Base',
        image: 'https://d39ru7awumhhs2.cloudfront.net/base.jpg',
        sale_price: '20000.00',
        url: 'https://dropi.cl/product/500/producto-base',
        country: 'Chile',
        Stock: { id: 1, ProductId: 10, quantity: 50, updatedAt: new Date('2026-06-10T11:00:00Z') },
        ProductVariations: [
            {
                id: 100,
                dropiVariationId: null,
                sku: 'SKU-500',
                sale_price: '20000.00',
                stock: 50,
                attributes: []
            }
        ],
        Categories: [{ id: 1, name: 'Otros' }],
        ...overrides
    });

    it('creates organic sale and updates stock, metadata, variations, and categories in one batch', async () => {
        const now = new Date('2026-06-10T12:00:00Z');
        const deps = createInMemoryDeps({
            existingRows: [baseExistingRow()],
            categories: [{ id: 1, name: 'Otros' }],
            lastFinishedAt: new Date('2026-06-10T11:00:00Z')
        });

        const summary = await syncInventoryBatch(
            {
                existingProducts: [
                    {
                        id: 10,
                        rawProduct: {
                            id: 500,
                            name: 'Producto Renombrado',
                            sku: 'SKU-500',
                            sale_price: '22000',
                            stock: 38,
                            gallery: [{ urlS3: 'nuevo.jpg' }],
                            categories: [{ name: 'Tecnología' }]
                        }
                    }
                ],
                dropiDetailsBaseUrl: 'https://dropi.cl/product/',
                country: 'Chile',
                now
            },
            deps
        );

        expect(deps.appliedUpdates).toHaveLength(1);
        const batch = deps.appliedUpdates[0];
        expect(batch.stockUpdates).toEqual([{ id: 1, ProductId: 10, quantity: 38 }]);
        expect(batch.salesToCreate).toEqual([{ ProductId: 10, quantitySold: 12, saleDate: now }]);
        expect(batch.productUpdates).toEqual([
            {
                id: 10,
                dropiId: 500,
                country: 'Chile',
                name: 'Producto Renombrado',
                image: 'https://d39ru7awumhhs2.cloudfront.net/nuevo.jpg',
                sale_price: 22000,
                url: 'https://dropi.cl/product/500/producto-renombrado',
                SellerId: null
            }
        ]);
        expect(batch.variationReplacements).toHaveLength(1);
        expect(batch.categoryReplacements).toHaveLength(1);
        expect(summary.updatedCount).toBe(1);
        expect(summary.salesCreatedCount).toBe(1);
    });

    it('uses pre-fetched lastFinishedRun without querying workerRunRepository', async () => {
        const now = new Date('2026-06-10T12:00:00Z');
        const deps = createInMemoryDeps({
            existingRows: [baseExistingRow()],
            categories: [{ id: 1, name: 'Otros' }]
        });

        await syncInventoryBatch(
            {
                existingProducts: [
                    {
                        id: 10,
                        rawProduct: {
                            id: 500,
                            name: 'Producto Base',
                            sku: 'SKU-500',
                            sale_price: '20000',
                            stock: 45,
                            gallery: [{ urlS3: 'base.jpg' }]
                        }
                    }
                ],
                dropiDetailsBaseUrl: 'https://dropi.cl/product/',
                country: 'Chile',
                lastFinishedRun: { finishedAt: new Date('2026-06-10T11:00:00Z') },
                now
            },
            deps
        );

        expect(deps.workerRunRepository.getLastFinishedRun).not.toHaveBeenCalled();
        expect(deps.appliedUpdates[0].salesToCreate).toEqual([
            { ProductId: 10, quantitySold: 5, saleDate: now }
        ]);
    });

    it('blocks fake sales on stock zeroing (>= 30 -> <= 2) and batch withdrawal (> maxAllowedSales)', async () => {
        const now = new Date('2026-06-10T12:00:00Z');
        const deps = createInMemoryDeps({
            existingRows: [
                baseExistingRow({
                    id: 10,
                    Stock: {
                        id: 1,
                        ProductId: 10,
                        quantity: 500,
                        updatedAt: new Date('2026-06-10T11:00:00Z')
                    }
                }),
                baseExistingRow({
                    id: 11,
                    dropiId: 501,
                    Stock: {
                        id: 2,
                        ProductId: 11,
                        quantity: 1000,
                        updatedAt: new Date('2026-06-10T11:00:00Z')
                    }
                })
            ],
            lastFinishedAt: new Date('2026-06-10T11:00:00Z')
        });

        const summary = await syncInventoryBatch(
            {
                existingProducts: [
                    { id: 10, rawProduct: { id: 500, name: 'Producto Base', sale_price: 20000, stock: 0 } },
                    { id: 11, rawProduct: { id: 501, name: 'Producto Base', sale_price: 20000, stock: 103 } }
                ],
                dropiDetailsBaseUrl: 'https://dropi.cl/product/',
                country: 'Chile',
                now
            },
            deps
        );

        expect(deps.appliedUpdates[0].salesToCreate).toHaveLength(0);
        expect(summary.zeroingSkippedCount).toBe(1);
        expect(summary.batchWithdrawalSkippedCount).toBe(1);
    });

    it('redistributes sales evenly across offline days using WorkerRun (> 25h offline)', async () => {
        const now = new Date('2026-06-10T12:00:00Z');
        const threeDaysAgo = new Date(now.getTime() - 72 * 3600 * 1000);
        const deps = createInMemoryDeps({
            existingRows: [
                baseExistingRow({
                    Stock: { id: 1, ProductId: 10, quantity: 60, updatedAt: now }
                })
            ],
            lastFinishedAt: threeDaysAgo
        });

        const summary = await syncInventoryBatch(
            {
                existingProducts: [
                    { id: 10, rawProduct: { id: 500, name: 'Producto Base', sale_price: 20000, stock: 28 } }
                ],
                dropiDetailsBaseUrl: 'https://dropi.cl/product/',
                country: 'Chile',
                now
            },
            deps
        );

        expect(deps.workerRunRepository.getLastFinishedRun).toHaveBeenCalledWith('scraper');
        expect(deps.appliedUpdates[0].salesToCreate.map((s) => s.quantitySold)).toEqual([10, 10, 12]);
        expect(summary.redistributedCount).toBe(1);
    });

    it('creates nonexistent products with real categories, variations, canonical sale_price, and no suggested_price', async () => {
        const deps = createInMemoryDeps();

        const summary = await syncInventoryBatch(
            {
                nonexistentProducts: [
                    {
                        id: 601,
                        name: 'Zapatos Pro',
                        stock: 0,
                        gallery: [{ urlS3: 'zapatos.jpg' }],
                        categories: [{ name: 'Calzado Deportivo' }],
                        sale_price: '30000',
                        suggested_price: '1.00',
                        variations: [
                            { id: 901, sku: 'ZAP-1', sale_price: '28000', stock: 15 },
                            { id: 902, sku: 'ZAP-2', sale_price: '31000', stock: 20 }
                        ]
                    }
                ],
                dropiDetailsBaseUrl: 'https://dropi.cl/product/',
                country: 'Chile'
            },
            deps
        );

        expect(deps.createdProducts).toHaveLength(1);
        expect(deps.createdProducts[0].stock).toBe(35);
        expect(deps.createdProducts[0].sale_price).toBe(28000);
        expect(deps.createdProducts[0].suggested_price).toBeUndefined();
        expect(deps.createdProducts[0].url).toBe('https://dropi.cl/product/601/zapatos-pro');
        expect(deps.createdProducts[0].variations).toHaveLength(2);
        expect(deps.createdProducts[0].categories).toEqual(['Calzado Deportivo']);
        expect(summary.createdProductsCount).toBe(1);
    });

    it('performs ZERO DB writes and ZERO category queries when existing product is completely unchanged', async () => {
        const now = new Date('2026-06-10T12:00:00Z');
        const deps = createInMemoryDeps({
            existingRows: [baseExistingRow()],
            categories: [{ id: 1, name: 'Otros' }]
        });

        const summary = await syncInventoryBatch(
            {
                existingProducts: [
                    {
                        id: 10,
                        rawProduct: {
                            id: 500,
                            name: 'Producto Base',
                            sku: 'SKU-500',
                            sale_price: '20000',
                            stock: 50,
                            gallery: [{ urlS3: 'base.jpg' }],
                            categories: [{ name: 'Otros' }]
                        }
                    }
                ],
                dropiDetailsBaseUrl: 'https://dropi.cl/product/',
                country: 'Chile',
                lastFinishedRun: { finishedAt: new Date('2026-06-10T11:00:00Z') },
                now
            },
            deps
        );

        expect(deps.inventoryRepository.ensureCategoriesByNames).not.toHaveBeenCalled();
        expect(deps.inventoryRepository.applyExistingProductUpdates).not.toHaveBeenCalled();
        expect(summary.updatedCount).toBe(0);
        expect(summary.salesCreatedCount).toBe(0);
    });

    it('records 0 sales on restock while updating stock and variations cleanly', async () => {
        const now = new Date('2026-06-10T12:00:00Z');
        const deps = createInMemoryDeps({
            existingRows: [baseExistingRow()],
            categories: [{ id: 1, name: 'Otros' }]
        });

        const summary = await syncInventoryBatch(
            {
                existingProducts: [
                    {
                        id: 10,
                        rawProduct: {
                            id: 500,
                            name: 'Producto Base',
                            sku: 'SKU-500',
                            sale_price: '20000',
                            stock: 80,
                            gallery: [{ urlS3: 'base.jpg' }],
                            categories: [{ name: 'Otros' }]
                        }
                    }
                ],
                dropiDetailsBaseUrl: 'https://dropi.cl/product/',
                country: 'Chile',
                lastFinishedRun: { finishedAt: new Date('2026-06-10T11:00:00Z') },
                now
            },
            deps
        );

        expect(deps.inventoryRepository.ensureCategoriesByNames).not.toHaveBeenCalled();
        expect(deps.appliedUpdates).toHaveLength(1);
        expect(deps.appliedUpdates[0].stockUpdates).toEqual([{ id: 1, ProductId: 10, quantity: 80 }]);
        expect(deps.appliedUpdates[0].salesToCreate).toEqual([]);
        expect(deps.appliedUpdates[0].productUpdates).toEqual([]);
        expect(deps.appliedUpdates[0].categoryReplacements).toEqual([]);
        expect(summary.updatedCount).toBe(1);
        expect(summary.salesCreatedCount).toBe(0);
    });

    it('handles VARIABLE product variation-level hourly sale without touching unchanged product metadata or categories', async () => {
        const now = new Date('2026-06-10T12:00:00Z');
        const variableRow = baseExistingRow({
            id: 20,
            dropiId: 700,
            name: 'Polera Variable',
            image: 'https://d39ru7awumhhs2.cloudfront.net/polera.jpg',
            sale_price: '12000.00',
            url: 'https://dropi.cl/product/700/polera-variable',
            Stock: { id: 2, ProductId: 20, quantity: 30, updatedAt: new Date('2026-06-10T11:00:00Z') },
            ProductVariations: [
                {
                    id: 201,
                    dropiVariationId: 9001,
                    sku: 'POL-S',
                    sale_price: '12000.00',
                    stock: 20,
                    attributes: [{ name: 'Talla', value: 'S' }]
                },
                {
                    id: 202,
                    dropiVariationId: 9002,
                    sku: 'POL-M',
                    sale_price: '14000.00',
                    stock: 10,
                    attributes: [{ name: 'Talla', value: 'M' }]
                }
            ],
            Categories: [{ id: 5, name: 'Moda' }]
        });

        const deps = createInMemoryDeps({
            existingRows: [variableRow],
            categories: [{ id: 5, name: 'Moda' }]
        });

        const summary = await syncInventoryBatch(
            {
                existingProducts: [
                    {
                        id: 20,
                        rawProduct: {
                            id: 700,
                            name: 'Polera Variable',
                            sale_price: '12000',
                            stock: 0,
                            gallery: [{ urlS3: 'polera.jpg' }],
                            categories: [{ name: 'Moda' }],
                            variations: [
                                {
                                    id: 9001,
                                    sku: 'POL-S',
                                    sale_price: '12000',
                                    stock: 14,
                                    attribute_values: [{ attribute_name: 'Talla', value: 'S' }]
                                },
                                {
                                    id: 9002,
                                    sku: 'POL-M',
                                    sale_price: '14000',
                                    stock: 10,
                                    attribute_values: [{ attribute_name: 'Talla', value: 'M' }]
                                }
                            ]
                        }
                    }
                ],
                dropiDetailsBaseUrl: 'https://dropi.cl/product/',
                country: 'Chile',
                lastFinishedRun: { finishedAt: new Date('2026-06-10T11:00:00Z') },
                now
            },
            deps
        );

        expect(deps.inventoryRepository.ensureCategoriesByNames).not.toHaveBeenCalled();
        expect(deps.appliedUpdates).toHaveLength(1);
        expect(deps.appliedUpdates[0].stockUpdates).toEqual([{ id: 2, ProductId: 20, quantity: 24 }]);
        expect(deps.appliedUpdates[0].salesToCreate).toEqual([
            { ProductId: 20, quantitySold: 6, saleDate: now }
        ]);
        expect(deps.appliedUpdates[0].productUpdates).toEqual([]);
        expect(deps.appliedUpdates[0].categoryReplacements).toEqual([]);
        expect(deps.appliedUpdates[0].variationReplacements).toHaveLength(1);
        expect(summary.updatedCount).toBe(1);
        expect(summary.salesCreatedCount).toBe(1);
    });

    it('reuses categoryIdCache across batches to avoid repeated Categories queries', async () => {
        const deps = createInMemoryDeps({ categories: [{ id: 9, name: 'Hogar' }] });
        const categoryIdCache = new Map([['hogar', 9]]);

        await syncInventoryBatch(
            {
                nonexistentProducts: [
                    {
                        id: 801,
                        name: 'Lámpara LED',
                        stock: 10,
                        sale_price: '9990',
                        categories: [{ name: 'Hogar' }]
                    }
                ],
                dropiDetailsBaseUrl: 'https://dropi.cl/product/',
                country: 'Chile',
                categoryIdCache
            },
            deps
        );

        expect(deps.inventoryRepository.ensureCategoriesByNames).not.toHaveBeenCalled();
        expect(deps.createdProducts[0].matchedCategoryIds).toEqual([9]);
    });

    it('ensures sellers via sellerIdCache, backfills SellerId, and preserves SellerId on partial productUpdates', async () => {
        const now = new Date('2026-06-10T12:00:00Z');
        const deps = createInMemoryDeps({
            existingRows: [
                baseExistingRow({ id: 10, dropiId: 500, SellerId: null }),
                baseExistingRow({ id: 11, dropiId: 501, SellerId: 77 })
            ],
            categories: [{ id: 1, name: 'Otros' }]
        });
        const sellerIdCache = new Map([
            ['Chile:9001', { id: 42, fingerprint: 'Tienda Uno|uno.cl|PREMIUM|SUPPLIER PREMIUM' }]
        ]);

        // 1) Backfill SellerId when cached seller matches, and preserve existing SellerId=77 when user is omitted
        await syncInventoryBatch(
            {
                existingProducts: [
                    {
                        id: 10,
                        rawProduct: {
                            id: 500,
                            name: 'Producto Base',
                            sku: 'SKU-500',
                            sale_price: '20000',
                            stock: 50,
                            gallery: [{ urlS3: 'base.jpg' }],
                            categories: [{ name: 'Otros' }],
                            user: {
                                id: 9001,
                                name: 'Tienda Uno',
                                store_name: 'uno.cl',
                                category_user: { name: 'PREMIUM' },
                                plan: { name: 'SUPPLIER PREMIUM' }
                            }
                        }
                    },
                    {
                        id: 11,
                        rawProduct: {
                            id: 501,
                            name: 'Producto Renombrado Sin User',
                            sku: 'SKU-500',
                            sale_price: '20000',
                            stock: 50,
                            gallery: [{ urlS3: 'base.jpg' }],
                            categories: [{ name: 'Otros' }],
                            user: null
                        }
                    }
                ],
                nonexistentProducts: [
                    {
                        id: 999,
                        name: 'Producto Nuevo Con Vendedor',
                        stock: 10,
                        sale_price: '15000',
                        user: {
                            id: 9002,
                            name: 'Vendedor\u00a0Nuevo',
                            store_name: 'nuevo.cl'
                        }
                    }
                ],
                dropiDetailsBaseUrl: 'https://dropi.cl/product/',
                country: 'Chile',
                lastFinishedRun: { finishedAt: new Date('2026-06-10T11:00:00Z') },
                sellerIdCache,
                now
            },
            deps
        );

        // Only 9002 was uncached; 9001 hit sellerIdCache with identical fingerprint
        expect(deps.inventoryRepository.ensureSellers).toHaveBeenCalledTimes(1);
        expect(deps.inventoryRepository.ensureSellers.mock.calls[0][0]).toHaveLength(1);
        expect(deps.inventoryRepository.ensureSellers.mock.calls[0][0][0].dropiId).toBe(9002);

        expect(deps.appliedUpdates[0].productUpdates).toEqual([
            expect.objectContaining({ id: 10, SellerId: 42 }),
            expect.objectContaining({ id: 11, name: 'Producto Renombrado Sin User', SellerId: 77 })
        ]);
        expect(deps.createdProducts[0].sellerId).toBe(1);
        expect(sellerIdCache.get('Chile:9002')).toEqual({
            id: 1,
            fingerprint: 'Vendedor Nuevo|nuevo.cl||'
        });

        // 2) Re-running with changed seller metadata triggers ensureSellers for that seller
        await syncInventoryBatch(
            {
                nonexistentProducts: [
                    {
                        id: 1000,
                        name: 'Otro Producto',
                        stock: 5,
                        sale_price: '12000',
                        user: {
                            id: 9002,
                            name: 'Vendedor Nuevo',
                            store_name: 'nuevo.cl',
                            category_user: { name: 'VERIFICADO' }
                        }
                    }
                ],
                dropiDetailsBaseUrl: 'https://dropi.cl/product/',
                country: 'Chile',
                sellerIdCache
            },
            deps
        );
        expect(deps.inventoryRepository.ensureSellers).toHaveBeenCalledTimes(2);
    });
});

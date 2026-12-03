import { describe, it, expect, vi } from 'vitest';
import { syncInventoryBatch } from '../../src/domain/useCases/syncInventoryBatch.js';

describe('syncInventoryBatch useCase (Unit - In-Memory Repos)', () => {
    const createInMemoryDeps = ({
        stocks = [],
        categories = [{ id: 1, name: 'Otros' }],
        lastFinishedAt = null
    } = {}) => {
        const stockRecords = stocks.map((s) => ({ ...s }));
        const createdSales = [];
        const createdProducts = [];

        const inventoryRepository = {
            findStocksByProductIds: vi.fn(async (ids) =>
                stockRecords.filter((s) => ids.includes(s.ProductId))
            ),
            updateStockQuantity: vi.fn(async (stockItem, quantity) => {
                const target = stockRecords.find((s) => s.id === stockItem.id);
                if (target) target.quantity = quantity;
            }),
            findAllCategories: vi.fn(async () => categories),
            createProductsWithStockAndCategories: vi.fn(async (prepared) => {
                for (const item of prepared) {
                    createdProducts.push(item);
                }
                return prepared;
            })
        };

        const salesRepository = {
            createSale: vi.fn(async (sale) => {
                createdSales.push(sale);
                return sale;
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
            salesRepository,
            workerRunRepository,
            stockRecords,
            createdSales,
            createdProducts
        };
    };

    it('creates organic sale and updates stock on normal decrement', async () => {
        const now = new Date('2026-06-10T12:00:00Z');
        const deps = createInMemoryDeps({
            stocks: [{ id: 1, ProductId: 10, quantity: 50, updatedAt: new Date('2026-06-10T11:00:00Z') }],
            lastFinishedAt: new Date('2026-06-10T11:00:00Z')
        });

        const summary = await syncInventoryBatch(
            {
                existingProductsWithStock: [{ id: 10, stock: 38 }],
                now
            },
            deps
        );

        expect(deps.stockRecords[0].quantity).toBe(38);
        expect(deps.createdSales).toHaveLength(1);
        expect(deps.createdSales[0]).toEqual({ ProductId: 10, quantitySold: 12, saleDate: now });
        expect(summary.salesCreatedCount).toBe(1);
    });

    it('blocks fake sales on stock zeroing (>= 30 -> <= 2)', async () => {
        const now = new Date('2026-06-10T12:00:00Z');
        const deps = createInMemoryDeps({
            stocks: [{ id: 1, ProductId: 10, quantity: 500, updatedAt: new Date('2026-06-10T11:00:00Z') }],
            lastFinishedAt: new Date('2026-06-10T11:00:00Z')
        });

        const summary = await syncInventoryBatch(
            {
                existingProductsWithStock: [{ id: 10, stock: 0 }],
                now
            },
            deps
        );

        expect(deps.stockRecords[0].quantity).toBe(0);
        expect(deps.createdSales).toHaveLength(0);
        expect(summary.zeroingSkippedCount).toBe(1);
    });

    it('blocks fake sales on batch withdrawal (> maxAllowedSales in regular scan)', async () => {
        const now = new Date('2026-06-10T12:00:00Z');
        const deps = createInMemoryDeps({
            stocks: [{ id: 1, ProductId: 10, quantity: 1000, updatedAt: new Date('2026-06-10T11:00:00Z') }],
            lastFinishedAt: new Date('2026-06-10T11:00:00Z')
        });

        const summary = await syncInventoryBatch(
            {
                existingProductsWithStock: [{ id: 10, stock: 103 }],
                now
            },
            deps
        );

        expect(deps.stockRecords[0].quantity).toBe(103);
        expect(deps.createdSales).toHaveLength(0);
        expect(summary.batchWithdrawalSkippedCount).toBe(1);
    });

    it('redistributes sales evenly across offline days using WorkerRun from DB (> 25h offline)', async () => {
        const now = new Date('2026-06-10T12:00:00Z');
        const threeDaysAgo = new Date(now.getTime() - 72 * 3600 * 1000);
        const deps = createInMemoryDeps({
            stocks: [{ id: 1, ProductId: 10, quantity: 60, updatedAt: now }],
            lastFinishedAt: threeDaysAgo
        });

        const summary = await syncInventoryBatch(
            {
                existingProductsWithStock: [{ id: 10, stock: 28 }],
                now
            },
            deps
        );

        expect(deps.workerRunRepository.getLastFinishedRun).toHaveBeenCalledWith('scraper');
        expect(deps.stockRecords[0].quantity).toBe(28);
        expect(deps.createdSales).toHaveLength(3);
        expect(deps.createdSales.map((s) => s.quantitySold)).toEqual([10, 10, 12]);
        expect(summary.redistributedCount).toBe(1);
    });

    it('prepares nonexistent products with warehouse & variation stock and creates them atomically', async () => {
        const deps = createInMemoryDeps({
            categories: [
                { id: 1, name: 'Otros' },
                { id: 2, name: 'Tecnología' }
            ]
        });

        const summary = await syncInventoryBatch(
            {
                nonexistentProducts: [
                    {
                        id: 601,
                        name: 'Zapatos Pro',
                        stock: 0,
                        gallery: [{ urlS3: 'zapatos.jpg' }],
                        categories: [{ name: 'tecnologia' }],
                        sale_price: '30000',
                        suggested_price: '55000',
                        warehouse_product: [{ stock: 10 }],
                        variations: [{ stock: 15 }, { stock: 20 }]
                    }
                ],
                dropiDetailsBaseUrl: 'https://dropi.cl/product/',
                country: 'Chile'
            },
            deps
        );

        expect(deps.createdProducts).toHaveLength(1);
        expect(deps.createdProducts[0].stock).toBe(35);
        expect(deps.createdProducts[0].url).toBe('https://dropi.cl/product/601/zapatos-pro');
        expect(deps.createdProducts[0].matchedCategoryIds).toEqual([2]);
        expect(summary.createdProductsCount).toBe(1);
    });
});

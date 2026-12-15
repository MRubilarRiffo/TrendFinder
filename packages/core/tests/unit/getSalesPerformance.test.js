import { describe, it, expect, vi } from 'vitest';
import {
    getSalesPerformance,
    SALES_SORT_CONFIG,
    SALES_SORT_OPTIONS,
    VALID_SALES_PERIODS
} from '../../src/domain/useCases/getSalesPerformance.js';
import { ValidationError } from '../../src/domain/errors/ValidationError.js';

describe('getSalesPerformance useCase (Unit - In-Memory Repo)', () => {
    const createInMemoryRepos = ({ sales = [], products = [] } = {}) => {
        const salesRepository = {
            aggregateSalesByDateRange: vi.fn(
                async ({ startDate, endDate, midDate, country, sellerId = null }) => {
                    const grouped = new Map();

                    if (sellerId !== null) {
                        for (const product of products) {
                            if (product.SellerId !== sellerId) continue;
                            if (country && product.country !== country) continue;
                            grouped.set(product.id, {
                                ProductId: product.id,
                                totalQuantitySold: 0,
                                recentSales: 0,
                                oldSales: 0,
                                Product: product
                            });
                        }
                    }

                    for (const row of sales) {
                        const t = new Date(row.saleDate).getTime();
                        if (t < startDate.getTime() || t > endDate.getTime()) continue;
                        if (country && row.Product?.country !== country) continue;
                        if (sellerId !== null && row.Product?.SellerId !== sellerId) continue;

                        const productId = row.ProductId ?? row.Product.id;
                        if (!grouped.has(productId)) {
                            grouped.set(productId, {
                                ProductId: productId,
                                totalQuantitySold: 0,
                                recentSales: 0,
                                oldSales: 0,
                                Product: row.Product
                            });
                        }
                        const bucket = grouped.get(productId);
                        bucket.totalQuantitySold += row.quantitySold;
                        if (t >= midDate.getTime()) {
                            bucket.recentSales += row.quantitySold;
                        } else {
                            bucket.oldSales += row.quantitySold;
                        }
                    }
                    return Array.from(grouped.values());
                }
            ),
            findDailySalesForPeriod: vi.fn(async ({ startDate, endDate, productIds }) => {
                const map = new Map();
                for (const row of sales) {
                    const t = new Date(row.saleDate).getTime();
                    if (t < startDate.getTime() || t > endDate.getTime()) continue;
                    const productId = row.ProductId ?? row.Product.id;
                    if (Array.isArray(productIds) && !productIds.includes(productId)) continue;
                    const day = new Date(row.saleDate).toISOString().slice(0, 10);
                    const key = `${productId}:${day}`;
                    map.set(key, (map.get(key) || 0) + row.quantitySold);
                }
                return Array.from(map.entries()).map(([key, dailyQty]) => {
                    const [ProductId, saleDay] = key.split(':');
                    return { ProductId: Number(ProductId), saleDay, dailyQty };
                });
            })
        };

        return { salesRepository };
    };

    it('supports standard periods [1, 7, 15, 30] reading exclusively from ProductSales', async () => {
        expect(VALID_SALES_PERIODS).toEqual([1, 7, 15, 30]);

        const now = new Date('2026-06-10T15:00:00Z');
        const product = {
            id: 101,
            name: 'Cepillo Alisador',
            country: 'Chile',
            image: 'img.jpg',
            sale_price: '15000.00',
            url: 'https://dropi.cl/101',
            Stock: { quantity: 40 }
        };
        const repos = createInMemoryRepos({
            sales: [
                {
                    ProductId: 101,
                    quantitySold: 6,
                    saleDate: new Date('2026-06-02T10:00:00Z'),
                    Product: product
                },
                {
                    ProductId: 101,
                    quantitySold: 14,
                    saleDate: new Date('2026-06-09T10:00:00Z'),
                    Product: product
                }
            ]
        });

        const result = await getSalesPerformance({ days: 15, sortBy: 'profit', limit: 10, now }, repos);

        expect(repos.salesRepository.aggregateSalesByDateRange).toHaveBeenCalledTimes(1);
        expect(repos.salesRepository.findDailySalesForPeriod).toHaveBeenCalledWith(
            expect.objectContaining({ productIds: [101] })
        );
        expect(result.source).toBe('product_sale');
        expect(result.periodDays).toBe(15);
        expect(result.startDate).toBeNull();
        expect(result.endDate).toBeNull();
        expect(result.rows).toHaveLength(1);
        expect(result.rows[0].metrics.totalQuantitySold).toBe(20);
        expect(result.rows[0].metrics.dailySales).toHaveLength(15);
        expect(result.rows[0].metrics.totalProfit).toBe(20 * 8000);
        expect(result.rows[0].metrics.totalRevenue).toBe(
            Math.round(20 * result.rows[0].financialBreakdown.cod.suggestedPrice * 100) / 100
        );
        expect(result.rows[0].metrics.hasLowStock).toBe(true);
    });

    it('preserves exact dailySales in sparse 30-day sparkline windows without capping high-volume days', async () => {
        const now = new Date('2026-12-10T18:00:00Z');
        const product = {
            id: 118,
            name: 'Pack 30 Bolsas Herméticas Reutilizables',
            country: 'Chile',
            image: 'bolsas.jpg',
            sale_price: '3800.00',
            url: 'https://dropi.cl/118',
            Stock: { quantity: 120 }
        };
        const repos = createInMemoryRepos({
            sales: [
                {
                    ProductId: 118,
                    quantitySold: 30,
                    saleDate: new Date('2026-12-08T12:00:00Z'),
                    Product: product
                },
                {
                    ProductId: 118,
                    quantitySold: 273,
                    saleDate: new Date('2026-12-09T12:00:00Z'),
                    Product: product
                },
                {
                    ProductId: 118,
                    quantitySold: 77,
                    saleDate: new Date('2026-12-10T12:00:00Z'),
                    Product: product
                }
            ]
        });

        const result = await getSalesPerformance({ days: 30, sortBy: 'sales', limit: 10, now }, repos);

        expect(result.rows).toHaveLength(1);
        expect(result.rows[0].metrics.totalQuantitySold).toBe(380);
        expect(result.rows[0].metrics.dailySales).toHaveLength(30);
        expect(result.rows[0].metrics.dailySales.slice(0, 27)).toEqual(new Array(27).fill(0));
        expect(result.rows[0].metrics.dailySales.slice(-3)).toEqual([30, 273, 77]);
    });

    it('recalculates totalRevenue, totalProfit, performanceRate, and dropScore from financialParams', async () => {
        const product = {
            id: 101,
            name: 'Cepillo Alisador',
            country: 'Chile',
            image: 'img.jpg',
            sale_price: '15000.00',
            url: 'https://dropi.cl/101',
            Stock: { quantity: 40 }
        };
        const repos = createInMemoryRepos({
            sales: [
                {
                    ProductId: 101,
                    quantitySold: 10,
                    saleDate: new Date('2026-06-08T12:00:00Z'),
                    Product: product
                }
            ]
        });

        const defaultRes = await getSalesPerformance(
            { startDate: '2026-06-07', endDate: '2026-06-09' },
            repos
        );
        const customRes = await getSalesPerformance(
            {
                startDate: '2026-06-07',
                endDate: '2026-06-09',
                financialParams: { desiredProfitCod: 30000, cpaCod: 10000, deliveryRatePctCod: 0.5 }
            },
            repos
        );

        expect(defaultRes.rows[0].metrics.totalProfit).toBe(80000);
        expect(customRes.rows[0].metrics.totalProfit).toBe(300000);
        expect(customRes.rows[0].metrics.totalRevenue).toBeGreaterThan(
            defaultRes.rows[0].metrics.totalRevenue
        );
        expect(customRes.rows[0].metrics.dropScore).toBeGreaterThan(defaultRes.rows[0].metrics.dropScore);
    });

    it('rejects invalid financialParams before calling salesRepository', async () => {
        const repos = createInMemoryRepos();
        await expect(
            getSalesPerformance({ days: 7, financialParams: { commissionPctPrepaid: 1 } }, repos)
        ).rejects.toBeInstanceOf(ValidationError);
        expect(repos.salesRepository.aggregateSalesByDateRange).not.toHaveBeenCalled();
    });

    it('supports decoded cursor pagination without Base64 encoding and fetches daily sales only for paged rows', async () => {
        const p1 = { id: 1, name: 'P1', country: 'Chile', sale_price: 10000, Stock: { quantity: 10 } };
        const p2 = { id: 2, name: 'P2', country: 'Chile', sale_price: 10000, Stock: { quantity: 10 } };
        const p3 = { id: 3, name: 'P3', country: 'Chile', sale_price: 10000, Stock: { quantity: 10 } };

        const repos = createInMemoryRepos({
            sales: [
                { ProductId: 1, quantitySold: 2, saleDate: new Date('2026-06-02T12:00:00Z'), Product: p1 },
                { ProductId: 2, quantitySold: 5, saleDate: new Date('2026-06-02T12:00:00Z'), Product: p2 },
                { ProductId: 3, quantitySold: 9, saleDate: new Date('2026-06-02T12:00:00Z'), Product: p3 }
            ]
        });

        const page1 = await getSalesPerformance(
            { startDate: '2026-06-01', endDate: '2026-06-03', sortBy: 'profit', limit: 1 },
            repos
        );
        expect(page1.rows).toHaveLength(1);
        expect(page1.rows[0].product.id).toBe(3);
        expect(page1.hasMore).toBe(true);
        expect(repos.salesRepository.findDailySalesForPeriod).toHaveBeenLastCalledWith(
            expect.objectContaining({ productIds: [3] })
        );

        const page2 = await getSalesPerformance(
            {
                startDate: '2026-06-01',
                endDate: '2026-06-03',
                sortBy: 'profit',
                limit: 1,
                cursor: { value: page1.rows[0].metrics.totalProfit, id: page1.rows[0].id, dir: 'next' }
            },
            repos
        );
        expect(page2.rows).toHaveLength(1);
        expect(page2.rows[0].product.id).toBe(2);
        expect(page2.hasMore).toBe(true);
    });

    it('rejects invalid periods, partial dates, inverted ranges, invalid sortBy, and string cursors', async () => {
        const repos = createInMemoryRepos();

        await expect(getSalesPerformance({ days: 14 }, repos)).rejects.toBeInstanceOf(ValidationError);
        await expect(getSalesPerformance({ startDate: '2026-06-01' }, repos)).rejects.toBeInstanceOf(
            ValidationError
        );
        await expect(
            getSalesPerformance({ startDate: '2026-06-10', endDate: '2026-06-01' }, repos)
        ).rejects.toBeInstanceOf(ValidationError);
        await expect(getSalesPerformance({ days: 7, sortBy: 'invalid' }, repos)).rejects.toBeInstanceOf(
            ValidationError
        );
        await expect(
            getSalesPerformance({ days: 7, cursor: 'eyJ2YWx1ZSI6MTB9' }, repos)
        ).rejects.toBeInstanceOf(ValidationError);
    });

    it('exposes 8 sort criteria in SALES_SORT_CONFIG and SALES_SORT_OPTIONS and sorts accurately', async () => {
        expect(Object.keys(SALES_SORT_CONFIG)).toEqual([
            'profit',
            'sales',
            'sales_asc',
            'revenue',
            'performance',
            'trend',
            'breakout',
            'dropScore'
        ]);
        expect(SALES_SORT_OPTIONS).toEqual({
            profit: 'totalProfit',
            sales: 'totalQuantitySold',
            sales_asc: 'totalQuantitySold',
            revenue: 'totalRevenue',
            performance: 'performanceRate',
            trend: 'trendGrowth',
            breakout: 'breakoutScore',
            dropScore: 'dropScore'
        });

        const pLow = { id: 10, name: 'Low', country: 'Chile', sale_price: 25000, Stock: { quantity: 10 } };
        const pMid = { id: 20, name: 'Mid', country: 'Chile', sale_price: 10000, Stock: { quantity: 20 } };
        const pHigh = { id: 30, name: 'High', country: 'Chile', sale_price: 5000, Stock: { quantity: 30 } };

        const repos = createInMemoryRepos({
            sales: [
                { ProductId: 10, quantitySold: 2, saleDate: new Date('2026-06-02T12:00:00Z'), Product: pLow },
                { ProductId: 20, quantitySold: 5, saleDate: new Date('2026-06-08T12:00:00Z'), Product: pMid },
                {
                    ProductId: 30,
                    quantitySold: 20,
                    saleDate: new Date('2026-06-09T12:00:00Z'),
                    Product: pHigh
                }
            ]
        });

        const descSales = await getSalesPerformance(
            { startDate: '2026-06-01', endDate: '2026-06-10', sortBy: 'sales', limit: 10 },
            repos
        );
        expect(descSales.rows.map((r) => r.product.id)).toEqual([30, 20, 10]);

        const ascSales = await getSalesPerformance(
            { startDate: '2026-06-01', endDate: '2026-06-10', sortBy: 'sales_asc', limit: 10 },
            repos
        );
        expect(ascSales.orderColumn).toBe('totalQuantitySold');
        expect(ascSales.rows.map((r) => r.product.id)).toEqual([10, 20, 30]);

        const byDropScore = await getSalesPerformance(
            { startDate: '2026-06-01', endDate: '2026-06-10', sortBy: 'dropScore', limit: 10 },
            repos
        );
        expect(byDropScore.orderColumn).toBe('dropScore');
        expect(byDropScore.rows[0].metrics.dropScore).toBeGreaterThanOrEqual(
            byDropScore.rows[1].metrics.dropScore
        );
        expect(byDropScore.rows[1].metrics.dropScore).toBeGreaterThanOrEqual(
            byDropScore.rows[2].metrics.dropScore
        );
    });

    it('includes zero-sale products only when sellerId is provided and supports bidirectional cursor pagination for sales_asc with tie-breaking', async () => {
        const sellerProducts = [
            {
                id: 1,
                SellerId: 7,
                name: 'Zero A',
                country: 'Chile',
                sale_price: 8000,
                Stock: { quantity: 15 }
            },
            {
                id: 2,
                SellerId: 7,
                name: 'Zero B',
                country: 'Chile',
                sale_price: 9000,
                Stock: { quantity: 12 }
            },
            {
                id: 3,
                SellerId: 7,
                name: 'Five A',
                country: 'Chile',
                sale_price: 10000,
                Stock: { quantity: 20 }
            },
            {
                id: 4,
                SellerId: 7,
                name: 'Five B',
                country: 'Chile',
                sale_price: 10000,
                Stock: { quantity: 25 }
            },
            { id: 5, SellerId: 7, name: 'Ten', country: 'Chile', sale_price: 12000, Stock: { quantity: 30 } },
            {
                id: 6,
                SellerId: 99,
                name: 'Other Seller',
                country: 'Chile',
                sale_price: 5000,
                Stock: { quantity: 5 }
            }
        ];
        const repos = createInMemoryRepos({
            products: sellerProducts,
            sales: [
                {
                    ProductId: 3,
                    quantitySold: 5,
                    saleDate: new Date('2026-06-05T12:00:00Z'),
                    Product: sellerProducts[2]
                },
                {
                    ProductId: 4,
                    quantitySold: 5,
                    saleDate: new Date('2026-06-05T12:00:00Z'),
                    Product: sellerProducts[3]
                },
                {
                    ProductId: 5,
                    quantitySold: 10,
                    saleDate: new Date('2026-06-05T12:00:00Z'),
                    Product: sellerProducts[4]
                }
            ]
        });

        // Without sellerId: 0-sale products are never included even if repo returned them
        const withoutSeller = await getSalesPerformance(
            { startDate: '2026-06-01', endDate: '2026-06-06', sortBy: 'sales_asc', limit: 10 },
            repos
        );
        expect(withoutSeller.rows.map((r) => r.product.id)).toEqual([3, 4, 5]);

        // With sellerId: includes 0-sale products, ordered ASC with id tie-breaker
        const page1 = await getSalesPerformance(
            { startDate: '2026-06-01', endDate: '2026-06-06', sellerId: '7', sortBy: 'sales_asc', limit: 2 },
            repos
        );
        expect(repos.salesRepository.aggregateSalesByDateRange).toHaveBeenLastCalledWith(
            expect.objectContaining({ sellerId: 7 })
        );
        expect(page1.rows.map((r) => r.product.id)).toEqual([1, 2]);
        expect(page1.rows[0].metrics.totalQuantitySold).toBe(0);
        expect(page1.rows[0].metrics.totalRevenue).toBe(0);
        expect(page1.rows[0].metrics.totalProfit).toBe(0);
        expect(page1.rows[0].metrics.dailySales).toEqual([0, 0, 0, 0, 0, 0]);
        expect(page1.hasMore).toBe(true);

        const page2 = await getSalesPerformance(
            {
                startDate: '2026-06-01',
                endDate: '2026-06-06',
                sellerId: 7,
                sortBy: 'sales_asc',
                limit: 2,
                cursor: { value: page1.rows[1].metrics.totalQuantitySold, id: page1.rows[1].id, dir: 'next' }
            },
            repos
        );
        expect(page2.rows.map((r) => r.product.id)).toEqual([3, 4]);
        expect(page2.hasMore).toBe(true);

        const page3 = await getSalesPerformance(
            {
                startDate: '2026-06-01',
                endDate: '2026-06-06',
                sellerId: 7,
                sortBy: 'sales_asc',
                limit: 2,
                cursor: { value: page2.rows[1].metrics.totalQuantitySold, id: page2.rows[1].id, dir: 'next' }
            },
            repos
        );
        expect(page3.rows.map((r) => r.product.id)).toEqual([5]);
        expect(page3.hasMore).toBe(false);

        const backToPage2 = await getSalesPerformance(
            {
                startDate: '2026-06-01',
                endDate: '2026-06-06',
                sellerId: 7,
                sortBy: 'sales_asc',
                limit: 2,
                cursor: { value: page3.rows[0].metrics.totalQuantitySold, id: page3.rows[0].id, dir: 'prev' }
            },
            repos
        );
        expect(backToPage2.isPrev).toBe(true);
        expect(backToPage2.hasMore).toBe(true);
        expect(backToPage2.rows.map((r) => r.product.id)).toEqual([3, 4]);

        const backToPage1 = await getSalesPerformance(
            {
                startDate: '2026-06-01',
                endDate: '2026-06-06',
                sellerId: 7,
                sortBy: 'sales_asc',
                limit: 2,
                cursor: {
                    value: backToPage2.rows[0].metrics.totalQuantitySold,
                    id: backToPage2.rows[0].id,
                    dir: 'prev'
                }
            },
            repos
        );
        expect(backToPage1.isPrev).toBe(true);
        expect(backToPage1.hasMore).toBe(false);
        expect(backToPage1.rows.map((r) => r.product.id)).toEqual([1, 2]);
    });

    it('rejects invalid sellerId values with ValidationError before querying repository', async () => {
        const repos = createInMemoryRepos();
        const invalidIds = ['', '   ', '0', 0, -5, 'abc', '1.5', '1e2', 2147483648, '2147483648'];

        for (const sellerId of invalidIds) {
            await expect(getSalesPerformance({ days: 7, sellerId }, repos)).rejects.toBeInstanceOf(
                ValidationError
            );
        }
        expect(repos.salesRepository.aggregateSalesByDateRange).not.toHaveBeenCalled();
    });
});

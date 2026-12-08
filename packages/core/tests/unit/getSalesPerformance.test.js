import { describe, it, expect, vi } from 'vitest';
import { getSalesPerformance, VALID_SALES_PERIODS } from '../../src/domain/useCases/getSalesPerformance.js';
import { ValidationError } from '../../src/domain/errors/ValidationError.js';

describe('getSalesPerformance useCase (Unit - In-Memory Repo)', () => {
    const createInMemoryRepos = ({ sales = [] } = {}) => {
        const salesRepository = {
            aggregateSalesByDateRange: vi.fn(async ({ startDate, endDate, midDate, country }) => {
                const grouped = new Map();
                for (const row of sales) {
                    const t = new Date(row.saleDate).getTime();
                    if (t < startDate.getTime() || t > endDate.getTime()) continue;
                    if (country && row.Product?.country !== country) continue;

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
            }),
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
});

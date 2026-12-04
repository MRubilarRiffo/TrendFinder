import { describe, it, expect, vi } from 'vitest';
import { getSalesPerformance } from '../../src/domain/useCases/getSalesPerformance.js';
import { ValidationError } from '../../src/domain/errors/ValidationError.js';

describe('getSalesPerformance useCase (Unit - In-Memory Repos)', () => {
    const createInMemoryRepos = ({ snapshots = [], sales = [] } = {}) => {
        const salesSnapshotRepository = {
            findSalesPerformance: vi.fn(async ({ periodDays, country, orderColumn, limit, cursorData }) => {
                let filtered = snapshots.filter((s) => s.periodDays === periodDays);
                if (country) {
                    filtered = filtered.filter((s) => s.Product?.country === country);
                }
                const isPrev = cursorData?.dir === 'prev';
                if (cursorData) {
                    filtered = filtered.filter((s) => {
                        const val = Number(s[orderColumn]);
                        if (isPrev) {
                            return (
                                val > cursorData.value || (val === cursorData.value && s.id < cursorData.id)
                            );
                        }
                        return val < cursorData.value || (val === cursorData.value && s.id > cursorData.id);
                    });
                }
                filtered.sort((a, b) => {
                    const diff = Number(b[orderColumn]) - Number(a[orderColumn]);
                    if (diff !== 0) return isPrev ? -diff : diff;
                    return isPrev ? b.id - a.id : a.id - b.id;
                });
                const hasMore = filtered.length > limit;
                const rows = hasMore ? filtered.slice(0, limit) : filtered;
                if (isPrev) rows.reverse();
                return { snapshots: rows, periodDays, hasMore, isPrev, orderColumn };
            })
        };

        const salesRepository = {
            findSalesByDateRange: vi.fn(async ({ startDate, endDate, country }) => {
                return sales.filter((row) => {
                    const t = new Date(row.saleDate).getTime();
                    const inRange = t >= startDate.getTime() && t <= endDate.getTime();
                    const matchesCountry = !country || row.Product?.country === country;
                    return inRange && matchesCountry;
                });
            })
        };

        return { salesSnapshotRepository, salesRepository };
    };

    it('reads ONLY from SalesSnapshot repo for standard periods [1, 7, 30] with zero fallback', async () => {
        const repos = createInMemoryRepos({
            snapshots: [
                {
                    id: 11,
                    ProductId: 101,
                    periodDays: 7,
                    totalQuantitySold: 20,
                    totalProfit: 100000,
                    totalRevenue: 300000,
                    performanceRate: 33.33,
                    trendGrowth: 50,
                    breakoutScore: 0,
                    isBreakout: false,
                    dailySales: [2, 3, 2, 3, 4, 3, 3],
                    calculatedAt: new Date('2026-06-10T00:00:00Z'),
                    Product: {
                        id: 101,
                        dropiId: 9001,
                        name: 'Cepillo Alisador',
                        country: 'Chile',
                        image: 'img.jpg',
                        sale_price: '15000.00',
                        suggested_price: '20000.00',
                        url: 'https://dropi.cl/101',
                        Stock: { quantity: 40 }
                    }
                }
            ],
            sales: [
                {
                    id: 1,
                    ProductId: 999,
                    quantitySold: 5,
                    saleDate: new Date('2026-06-08T12:00:00Z'),
                    Product: {
                        id: 999,
                        name: 'Should Not Appear',
                        country: 'Chile',
                        sale_price: 10000,
                        suggested_price: 20000,
                        Stock: { quantity: 10 }
                    }
                }
            ]
        });

        const result = await getSalesPerformance({ days: 7, sortBy: 'profit', limit: 10 }, repos);

        expect(repos.salesSnapshotRepository.findSalesPerformance).toHaveBeenCalledTimes(1);
        expect(repos.salesRepository.findSalesByDateRange).not.toHaveBeenCalled();
        expect(result.source).toBe('snapshot');
        expect(result.periodDays).toBe(7);
        expect(result.hasMore).toBe(false);
        expect(result.isPrev).toBe(false);
        expect(result.rows).toHaveLength(1);
        expect(result.rows[0].id).toBe(11);
        expect(result.rows[0].product).toEqual({
            id: 101,
            name: 'Cepillo Alisador',
            country: 'Chile',
            image: 'img.jpg',
            url: 'https://dropi.cl/101',
            rawPrice: 15000,
            stock: 40
        });
        expect(result.rows[0].product.dropiId).toBeUndefined();
        expect(result.rows[0].metrics.hasLowStock).toBe(true);
        expect(result.rows[0].metrics.dropScore).toBeGreaterThanOrEqual(0);
        expect(result.rows[0].financialBreakdown.cod.weightedProfit).toBe(8000);
    });

    it('recalculates financialBreakdown and dropScore with custom financialParams in snapshot & custom range while preserving snapshot sort metrics', async () => {
        const snapshotProduct = {
            id: 101,
            name: 'Cepillo Alisador',
            country: 'Chile',
            image: 'img.jpg',
            sale_price: '15000.00',
            url: 'https://dropi.cl/101',
            Stock: { quantity: 40 }
        };
        const repos = createInMemoryRepos({
            snapshots: [
                {
                    id: 11,
                    ProductId: 101,
                    periodDays: 7,
                    totalQuantitySold: 20,
                    totalProfit: 100000,
                    totalRevenue: 300000,
                    performanceRate: 33.33,
                    trendGrowth: 50,
                    breakoutScore: 0,
                    isBreakout: false,
                    dailySales: [2, 3, 2, 3, 4, 3, 3],
                    calculatedAt: new Date('2026-06-10T00:00:00Z'),
                    Product: snapshotProduct
                }
            ],
            sales: [
                {
                    id: 1,
                    ProductId: 101,
                    quantitySold: 20,
                    saleDate: new Date('2026-06-08T12:00:00Z'),
                    Product: { ...snapshotProduct, suggested_price: '25000.00' }
                }
            ]
        });

        const customParams = { desiredProfitCod: 30000, cpaCod: 10000, deliveryRatePctCod: 0.5 };
        const defaultSnap = await getSalesPerformance({ days: 7 }, repos);
        const customSnap = await getSalesPerformance({ days: 7, financialParams: customParams }, repos);

        expect(customSnap.rows[0].metrics.totalProfit).toBe(100000);
        expect(customSnap.rows[0].metrics.performanceRate).toBe(33.33);
        expect(customSnap.rows[0].financialBreakdown.cod.weightedProfit).toBe(30000);
        expect(customSnap.rows[0].metrics.dropScore).toBeGreaterThan(defaultSnap.rows[0].metrics.dropScore);

        const customRange = await getSalesPerformance(
            {
                startDate: '2026-06-07',
                endDate: '2026-06-09',
                financialParams: customParams
            },
            repos
        );
        expect(customRange.rows[0].financialBreakdown.cod.weightedProfit).toBe(30000);
        expect(customRange.rows[0].product.dropiId).toBeUndefined();
    });

    it('rejects invalid financialParams before calling any repository', async () => {
        const repos = createInMemoryRepos();
        await expect(
            getSalesPerformance({ days: 7, financialParams: { commissionPctPrepaid: 1 } }, repos)
        ).rejects.toBeInstanceOf(ValidationError);
        expect(repos.salesSnapshotRepository.findSalesPerformance).not.toHaveBeenCalled();
        expect(repos.salesRepository.findSalesByDateRange).not.toHaveBeenCalled();
    });

    it('returns empty rows for standard period without falling back to ProductSale repo', async () => {
        const repos = createInMemoryRepos({
            snapshots: [],
            sales: [
                {
                    id: 1,
                    ProductId: 999,
                    quantitySold: 5,
                    saleDate: new Date('2026-06-08T12:00:00Z'),
                    Product: {
                        id: 999,
                        name: 'Ignored',
                        country: 'Chile',
                        sale_price: 10000,
                        suggested_price: 20000,
                        Stock: { quantity: 10 }
                    }
                }
            ]
        });

        const result = await getSalesPerformance({ days: 30 }, repos);

        expect(repos.salesSnapshotRepository.findSalesPerformance).toHaveBeenCalledTimes(1);
        expect(repos.salesRepository.findSalesByDateRange).not.toHaveBeenCalled();
        expect(result.rows).toEqual([]);
        expect(result.hasMore).toBe(false);
    });

    it('reads ONLY from ProductSale repo for custom date ranges with zero fallback to snapshots', async () => {
        const product = {
            id: 202,
            dropiId: 8002,
            name: 'Lámpara Solar',
            country: 'Chile',
            image: 'lamp.jpg',
            sale_price: '12000.00',
            suggested_price: '25000.00',
            url: 'https://dropi.cl/202',
            Stock: { quantity: 100 }
        };
        const repos = createInMemoryRepos({
            snapshots: [
                {
                    id: 55,
                    ProductId: 101,
                    periodDays: 7,
                    totalQuantitySold: 99,
                    totalProfit: 999999,
                    totalRevenue: 999999,
                    Product: {
                        id: 101,
                        name: 'Snapshot Item',
                        country: 'Chile',
                        sale_price: 1000,
                        Stock: { quantity: 5 }
                    }
                }
            ],
            sales: [
                {
                    id: 1,
                    ProductId: 202,
                    quantitySold: 4,
                    saleDate: new Date('2026-06-04T10:00:00Z'),
                    Product: product
                },
                {
                    id: 2,
                    ProductId: 202,
                    quantitySold: 6,
                    saleDate: new Date('2026-06-05T10:00:00Z'),
                    Product: product
                }
            ]
        });

        const result = await getSalesPerformance(
            {
                startDate: '2026-06-01',
                endDate: '2026-06-05',
                sortBy: 'sales',
                limit: 10
            },
            repos
        );

        expect(repos.salesRepository.findSalesByDateRange).toHaveBeenCalledTimes(1);
        expect(repos.salesSnapshotRepository.findSalesPerformance).not.toHaveBeenCalled();
        expect(result.source).toBe('product_sale');
        expect(result.startDate).toBe('2026-06-01');
        expect(result.endDate).toBe('2026-06-05');
        expect(result.rows).toHaveLength(1);
        expect(result.rows[0].product.id).toBe(202);
        expect(result.rows[0].metrics.totalQuantitySold).toBe(10);
        expect(result.rows[0].metrics.totalRevenue).toBe(120000);
        expect(result.rows[0].metrics.totalProfit).toBe(130000);
        expect(result.rows[0].metrics.dailySales).toEqual([0, 0, 0, 4, 6]);
    });

    it('supports decoded cursor criteria in custom date range without Base64 encoding', async () => {
        const p1 = {
            id: 1,
            dropiId: 1,
            name: 'P1',
            country: 'Chile',
            sale_price: 10000,
            suggested_price: 15000,
            Stock: { quantity: 10 }
        };
        const p2 = {
            id: 2,
            dropiId: 2,
            name: 'P2',
            country: 'Chile',
            sale_price: 10000,
            suggested_price: 20000,
            Stock: { quantity: 10 }
        };
        const p3 = {
            id: 3,
            dropiId: 3,
            name: 'P3',
            country: 'Chile',
            sale_price: 10000,
            suggested_price: 30000,
            Stock: { quantity: 10 }
        };

        const repos = createInMemoryRepos({
            sales: [
                {
                    id: 1,
                    ProductId: 1,
                    quantitySold: 1,
                    saleDate: new Date('2026-06-02T12:00:00Z'),
                    Product: p1
                }, // profit 5k
                {
                    id: 2,
                    ProductId: 2,
                    quantitySold: 1,
                    saleDate: new Date('2026-06-02T12:00:00Z'),
                    Product: p2
                }, // profit 10k
                {
                    id: 3,
                    ProductId: 3,
                    quantitySold: 1,
                    saleDate: new Date('2026-06-02T12:00:00Z'),
                    Product: p3
                } // profit 20k
            ]
        });

        const page1 = await getSalesPerformance(
            {
                startDate: '2026-06-01',
                endDate: '2026-06-03',
                sortBy: 'profit',
                limit: 1
            },
            repos
        );

        expect(page1.rows).toHaveLength(1);
        expect(page1.rows[0].product.id).toBe(3);
        expect(page1.hasMore).toBe(true);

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

    it('rejects Base64 string cursors, invalid periods, partial dates, or inverted ranges with ValidationError', async () => {
        const repos = createInMemoryRepos();

        await expect(getSalesPerformance({ days: 15 }, repos)).rejects.toBeInstanceOf(ValidationError);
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

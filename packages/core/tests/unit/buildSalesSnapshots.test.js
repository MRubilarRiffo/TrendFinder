import { describe, it, expect, vi } from 'vitest';
import { buildSalesSnapshots } from '../../src/domain/useCases/buildSalesSnapshots.js';

describe('buildSalesSnapshots useCase (Unit - In-Memory Repos)', () => {
    it('builds 1, 7, and 30-day closed-midnight UTC snapshots with Tukey winsorization', async () => {
        const storedSnapshots = {};
        const now = new Date('2026-06-10T04:30:00Z'); // midnight is 2026-06-10T00:00:00.000Z

        const salesRepository = {
            aggregateSalesForPeriod: vi.fn(async ({ startDate }) => {
                const days = Math.round((new Date('2026-06-10T00:00:00Z') - startDate) / 86400000);
                if (days === 1) {
                    return [
                        {
                            ProductId: 1,
                            totalQuantitySold: 2,
                            totalProfit: 30000,
                            totalRevenue: 40000,
                            recentSales: 2,
                            oldSales: 0
                        }
                    ];
                }
                return [
                    {
                        ProductId: 1,
                        totalQuantitySold: 505,
                        totalProfit: 7575000,
                        totalRevenue: 10100000,
                        recentSales: 502,
                        oldSales: 3
                    }
                ];
            }),
            findDailySalesForPeriod: vi.fn(async ({ startDate }) => {
                const days = Math.round((new Date('2026-06-10T00:00:00Z') - startDate) / 86400000);
                if (days === 1) {
                    return [{ ProductId: 1, saleDay: '2026-06-09', dailyQty: 2 }];
                }
                return [
                    { ProductId: 1, saleDay: '2026-06-05', dailyQty: 3 },
                    { ProductId: 1, saleDay: '2026-06-08', dailyQty: 500 }, // spike to be winsorized
                    { ProductId: 1, saleDay: '2026-06-09', dailyQty: 2 }
                ];
            })
        };

        const salesSnapshotRepository = {
            replaceSnapshotsForPeriod: vi.fn(async (period, snapshots) => {
                storedSnapshots[period] = snapshots;
                return snapshots.length;
            })
        };

        const result = await buildSalesSnapshots({ now }, { salesRepository, salesSnapshotRepository });

        expect(result.calculatedAt.toISOString()).toBe('2026-06-10T00:00:00.000Z');
        expect(result.periods).toEqual({ 1: 1, 7: 1, 30: 1 });

        expect(storedSnapshots[1]).toHaveLength(1);
        expect(storedSnapshots[1][0].dailySales).toEqual([2]);

        expect(storedSnapshots[7]).toHaveLength(1);
        expect(storedSnapshots[7][0].dailySales).toHaveLength(7);
        // Spike 500 on 2026-06-08 (index 5 in [Jun 3..Jun 9]) must be winsorized <= 15
        expect(storedSnapshots[7][0].dailySales[5]).toBeLessThanOrEqual(15);
        expect(storedSnapshots[7][0].totalQuantitySold).toBe(505);

        expect(storedSnapshots[30][0].dailySales).toHaveLength(30);
    });
});

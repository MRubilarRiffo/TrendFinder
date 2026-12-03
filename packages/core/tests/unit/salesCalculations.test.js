import { describe, it, expect } from 'vitest';
import {
    calculateSalesAverage,
    calculatePerformanceRate,
    calculateTrendGrowth,
    calculateBreakoutMetrics,
    calculateDropScore,
    winsorizeDailySales
} from '../../src/domain/math/salesCalculations.js';

describe('Sales Calculations', () => {
    describe('calculateSalesAverage', () => {
        it('returns 0 when totalQuantitySold is 0 or negative', () => {
            expect(calculateSalesAverage({ totalQuantitySold: 0, daysEvaluated: 30 })).toBe(0);
            expect(calculateSalesAverage({ totalQuantitySold: -5, daysEvaluated: 30 })).toBe(0);
        });

        it('calculates standard daily average over evaluated period', () => {
            const start = new Date('2026-01-01T00:00:00Z');
            const end = new Date('2026-01-31T00:00:00Z');
            const avg = calculateSalesAverage({
                totalQuantitySold: 60,
                daysEvaluated: 30,
                start,
                end
            });
            expect(avg).toBe(2.0);
        });

        it('clamps evaluated days to effective life if first sale occurred after period start', () => {
            const start = new Date('2026-01-01T00:00:00.000Z');
            const end = new Date('2026-01-31T00:00:00.000Z');
            const firstSaleDate = new Date('2026-01-21T00:00:00.000Z');

            const avg = calculateSalesAverage({
                totalQuantitySold: 20,
                daysEvaluated: 30,
                productSales: [{ saleDate: firstSaleDate, quantitySold: 20 }],
                start,
                end
            });
            expect(avg).toBe(2.0);
        });

        it('uses createdAt as fallback when product has no sales history yet', () => {
            const start = new Date('2026-01-01T00:00:00.000Z');
            const end = new Date('2026-01-31T00:00:00.000Z');
            const createdAt = new Date('2026-01-16T00:00:00.000Z');

            const avg = calculateSalesAverage({
                totalQuantitySold: 30,
                daysEvaluated: 30,
                productSales: [],
                createdAt,
                start,
                end
            });
            expect(avg).toBe(2.0);
        });
    });

    describe('calculatePerformanceRate', () => {
        it('returns 0 when totalRevenue is zero, negative, or non-numeric', () => {
            expect(calculatePerformanceRate(5000, 0)).toBe(0);
            expect(calculatePerformanceRate(5000, -100)).toBe(0);
            expect(calculatePerformanceRate(null, null)).toBe(0);
        });

        it('calculates percentage profit over revenue rounded to 2 decimal places', () => {
            expect(calculatePerformanceRate(30000, 40000)).toBe(75);
            expect(calculatePerformanceRate(100000, 300000)).toBe(33.33);
            expect(calculatePerformanceRate(-5000, 10000)).toBe(-50);
        });
    });

    describe('calculateTrendGrowth', () => {
        it('returns 0 when there are no sales in either half', () => {
            expect(calculateTrendGrowth(0, 0)).toBe(0);
        });

        it('calculates positive and negative percentage growth', () => {
            expect(calculateTrendGrowth(20, 10)).toBe(100.0);
            expect(calculateTrendGrowth(30, 20)).toBe(50.0);
            expect(calculateTrendGrowth(2, 10)).toBe(-80.0);
            expect(calculateTrendGrowth(0, 10)).toBe(-100.0);
        });

        it('applies logarithmic acceleration scaling from 0 old sales', () => {
            expect(calculateTrendGrowth(1, 0)).toBe(100.0);
            expect(calculateTrendGrowth(10, 0)).toBe(200.0);
            expect(calculateTrendGrowth(100, 0)).toBe(300.0);
        });

        it('caps percentages within [-99999.99, 99999.99]', () => {
            expect(calculateTrendGrowth(10000000, 1)).toBeLessThanOrEqual(99999.99);
            expect(calculateTrendGrowth(0, 1)).toBe(-100);
        });
    });

    describe('calculateBreakoutMetrics', () => {
        it('returns isBreakout: false below threshold or when oldSales > 0', () => {
            expect(calculateBreakoutMetrics(1, 0, 15)).toEqual({ isBreakout: false, breakoutScore: 0 });
            expect(calculateBreakoutMetrics(50, 5, 15)).toEqual({ isBreakout: false, breakoutScore: 0 });
        });

        it('detects breakout and calculates weighted score', () => {
            expect(calculateBreakoutMetrics(10, 0, 10)).toEqual({
                isBreakout: true,
                breakoutScore: 20.0
            });
        });
    });

    describe('calculateDropScore', () => {
        it('bounds score strictly between 0 and 100', () => {
            expect(
                calculateDropScore({
                    salePrice: 100000,
                    suggestedPriceCod: 100000,
                    trendGrowth: -100,
                    totalQuantitySold: 0,
                    periodDays: 7,
                    isBreakout: false
                })
            ).toBe(0);

            expect(
                calculateDropScore({
                    salePrice: 10000,
                    suggestedPriceCod: 50000,
                    trendGrowth: 500,
                    totalQuantitySold: 500,
                    periodDays: 7,
                    isBreakout: true
                })
            ).toBe(100);
        });

        it('adds 15 points breakout bonus', () => {
            const base = {
                salePrice: 20000,
                suggestedPriceCod: 35000,
                trendGrowth: 50,
                totalQuantitySold: 14,
                periodDays: 7
            };
            const regular = calculateDropScore({ ...base, isBreakout: false });
            const breakout = calculateDropScore({ ...base, isBreakout: true });
            expect(breakout).toBe(Math.min(100, regular + 15));
        });
    });

    describe('winsorizeDailySales', () => {
        it('returns copy unchanged when length < 4', () => {
            expect(winsorizeDailySales([])).toEqual([]);
            expect(winsorizeDailySales([5])).toEqual([5]);
            expect(winsorizeDailySales([5, 10, 15])).toEqual([5, 10, 15]);
        });

        it('preserves organic high-volume winners', () => {
            const winner = [300, 350, 320, 290, 310, 340, 330];
            expect(winsorizeDailySales(winner)).toEqual(winner);
        });

        it('caps isolated statistical outliers', () => {
            const spike = [0, 0, 2, 1, 897, 0, 0];
            const winsorized = winsorizeDailySales(spike);
            expect(winsorized[4]).toBeLessThanOrEqual(15);
            expect(winsorized[2]).toBe(2);
        });
    });
});

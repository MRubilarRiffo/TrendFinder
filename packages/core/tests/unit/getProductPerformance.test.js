import { describe, it, expect, vi } from 'vitest';
import {
    getProductPerformance,
    resolveEvaluationPeriod
} from '../../src/domain/useCases/getProductPerformance.js';
import { NotFoundError } from '../../src/domain/errors/NotFoundError.js';
import { ValidationError } from '../../src/domain/errors/ValidationError.js';

describe('getProductPerformance useCase (Unit - In-Memory Repo)', () => {
    it('resolves 30 days by default and exact UTC custom range', () => {
        const def = resolveEvaluationPeriod();
        expect(def.daysEvaluated).toBe(30);

        const custom = resolveEvaluationPeriod('2026-05-01', '2026-05-10');
        expect(custom.daysEvaluated).toBe(10);
        expect(custom.start.toISOString()).toBe('2026-05-01T00:00:00.000Z');
        expect(custom.end.toISOString()).toBe('2026-05-10T23:59:59.999Z');
    });

    it('computes continuous daily history with Tukey winsorization, financial revenue, and exposes variations', async () => {
        const mockProduct = {
            id: 1,
            dropiId: 1001,
            name: 'Silla Gamer',
            country: 'Chile',
            image: 'silla.jpg',
            url: 'https://dropi.cl/1',
            sale_price: 25000,
            Stock: { quantity: 15 },
            ProductVariations: [
                {
                    id: 11,
                    dropiVariationId: 9001,
                    sku: 'SIL-NG',
                    sale_price: '25000.00',
                    stock: 10,
                    attributes: [{ name: 'Color', value: 'Negro' }]
                },
                {
                    id: 12,
                    dropiVariationId: 9002,
                    sku: 'SIL-RJ',
                    sale_price: '27000.00',
                    stock: 5,
                    attributes: [{ name: 'Color', value: 'Rojo' }]
                }
            ],
            createdAt: new Date('2026-05-01T00:00:00Z'),
            ProductSales: [
                { quantitySold: 2, saleDate: new Date('2026-06-01T10:00:00Z') },
                { quantitySold: 1, saleDate: new Date('2026-06-02T10:00:00Z') },
                { quantitySold: 500, saleDate: new Date('2026-06-03T10:00:00Z') },
                { quantitySold: 2, saleDate: new Date('2026-06-04T10:00:00Z') },
                { quantitySold: 1, saleDate: new Date('2026-06-05T10:00:00Z') }
            ]
        };

        const productPerformanceRepository = {
            findProductPerformance: vi.fn(async () => [mockProduct])
        };

        const result = await getProductPerformance(
            { productId: 1, startDate: '2026-06-01', endDate: '2026-06-05', country: 'Chile' },
            { productPerformanceRepository }
        );

        expect(result.product.variations).toEqual([
            {
                id: 11,
                dropiVariationId: 9001,
                sku: 'SIL-NG',
                salePrice: 25000,
                stock: 10,
                attributes: [{ name: 'Color', value: 'Negro' }]
            },
            {
                id: 12,
                dropiVariationId: 9002,
                sku: 'SIL-RJ',
                salePrice: 27000,
                stock: 5,
                attributes: [{ name: 'Color', value: 'Rojo' }]
            }
        ]);
        expect(result.salesHistory.map((d) => d.date)).toEqual([
            '2026-06-01',
            '2026-06-02',
            '2026-06-03',
            '2026-06-04',
            '2026-06-05'
        ]);
        expect(result.metrics.maxDailySales).toBeLessThanOrEqual(15);
        expect(result.metrics.hasLowStock).toBe(true);
        expect(result.metrics.isHighTicket).toBe(true);
        expect(result.metrics.totalRevenue).toBe(
            Math.round(506 * result.financialBreakdown.cod.suggestedPrice * 100) / 100
        );
        expect(Object.keys(result.metrics).sort()).toEqual([
            'dropScore',
            'hasLowStock',
            'isBreakout',
            'isDeclining',
            'isHighTicket',
            'maxDailySales',
            'totalQuantitySold',
            'totalRevenue',
            'trendGrowthPercentage'
        ]);
    });

    it('recalculates financialBreakdown, totalRevenue, and dropScore using custom financialParams', async () => {
        const mockProduct = {
            id: 1,
            dropiId: 1001,
            name: 'Silla Gamer',
            country: 'Chile',
            image: 'silla.jpg',
            url: 'https://dropi.cl/1',
            sale_price: 25000,
            Stock: { quantity: 15 },
            ProductVariations: [],
            ProductSales: [{ quantitySold: 10, saleDate: new Date('2026-06-05T10:00:00Z') }]
        };
        const productPerformanceRepository = {
            findProductPerformance: vi.fn(async () => [mockProduct])
        };

        const defaultRes = await getProductPerformance(
            { productId: 1, startDate: '2026-06-01', endDate: '2026-06-05' },
            { productPerformanceRepository }
        );
        const customRes = await getProductPerformance(
            {
                productId: 1,
                startDate: '2026-06-01',
                endDate: '2026-06-05',
                financialParams: { desiredProfitCod: 35000, cpaCod: 10000, deliveryRatePctCod: 0.5 }
            },
            { productPerformanceRepository }
        );

        expect(customRes.financialBreakdown.cod.weightedProfit).toBe(35000);
        expect(customRes.metrics.totalRevenue).toBeGreaterThan(defaultRes.metrics.totalRevenue);
        expect(customRes.metrics.dropScore).toBeGreaterThan(defaultRes.metrics.dropScore);

        await expect(
            getProductPerformance(
                { productId: 1, financialParams: { deliveryRatePctCod: 0 } },
                { productPerformanceRepository }
            )
        ).rejects.toBeInstanceOf(ValidationError);
        expect(productPerformanceRepository.findProductPerformance).toHaveBeenCalledTimes(2);
    });

    it('throws NotFoundError (404) when product does not exist', async () => {
        const productPerformanceRepository = {
            findProductPerformance: vi.fn(async () => [])
        };

        await expect(
            getProductPerformance({ productId: 999 }, { productPerformanceRepository })
        ).rejects.toBeInstanceOf(NotFoundError);
    });

    it('throws ValidationError (400) for invalid productId or date range', async () => {
        const productPerformanceRepository = { findProductPerformance: vi.fn() };
        await expect(
            getProductPerformance({ productId: -1 }, { productPerformanceRepository })
        ).rejects.toBeInstanceOf(ValidationError);

        await expect(
            getProductPerformance(
                { productId: 1, startDate: '2026-06-10', endDate: '2026-06-01' },
                { productPerformanceRepository }
            )
        ).rejects.toBeInstanceOf(ValidationError);
    });
});

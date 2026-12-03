import { describe, it, expect } from 'vitest';
import { formatSalesPerformanceResponse } from '../../src/presenters/salesPresenter.js';
import {
    formatLatestProductsResponse,
    formatSearchProductsResponse,
    formatProductStatsResponse
} from '../../src/presenters/productPresenter.js';

const sampleFinancial = {
    costPrice: 45000,
    prepaid: { suggestedPrice: 79900, commissionAmount: 4794, netProfit: 21000 },
    cod: { suggestedPrice: 89900, deliveredProfit: 32000, weightedProfit: 24500 }
};

describe('HTTP Presenters parity', () => {
    it('formats sales performance response with all legacy fields and formatted currencies', () => {
        const domainResult = {
            source: 'snapshot',
            periodDays: 7,
            startDate: null,
            endDate: null,
            orderColumn: 'totalProfit',
            hasMore: true,
            isPrev: false,
            rows: [
                {
                    id: 1,
                    product: {
                        id: 101,
                        dropiId: 9001,
                        name: 'Depiladora Láser',
                        country: 'Colombia',
                        image: 'img.jpg',
                        url: 'https://dropi.co/9001',
                        rawPrice: 45000,
                        stock: 150
                    },
                    metrics: {
                        dropScore: 88,
                        isDeclining: false,
                        isHighTicket: false,
                        hasLowStock: false,
                        isBreakout: false,
                        totalQuantitySold: 120,
                        totalRevenue: 10788000,
                        totalProfit: 2940000,
                        performanceRate: 85.2,
                        trendGrowth: 45.5,
                        breakoutScore: 0,
                        dailySales: [10, 20, 30],
                        calculatedAt: '2026-06-10T00:00:00.000Z'
                    },
                    financialBreakdown: sampleFinancial
                }
            ]
        };

        const response = formatSalesPerformanceResponse(domainResult, {
            prevCursor: null,
            nextCursor: 'abc'
        });

        expect(response.success).toBe(true);
        expect(response.source).toBe('snapshot');
        expect(response.periodDays).toBe(7);
        expect(response.pagination).toEqual({ prevCursor: null, nextCursor: 'abc' });
        expect(response.data).toHaveLength(1);

        const item = response.data[0];
        expect(item).toMatchObject({
            productId: 101,
            dropiId: 9001,
            name: 'Depiladora Láser',
            country: 'Colombia',
            image: 'img.jpg',
            url: 'https://dropi.co/9001',
            rawPrice: 45000,
            stock: 150,
            isDeclining: false,
            isHighTicket: false,
            hasLowStock: false,
            isBreakout: false,
            rawSuggestedPriceCod: 89900,
            rawUnitProfitCod: 24500,
            rawSuggestedPricePrepaid: 79900,
            rawUnitProfitPrepaid: 21000,
            totalQuantitySold: 120,
            performanceRate: 85.2,
            trendGrowth: 45.5,
            breakoutScore: 0,
            dailySales: [10, 20, 30],
            dropScore: 88
        });
        expect(typeof item.price).toBe('string');
        expect(item.suggestedPrice).toBe(item.suggestedPriceCod);
        expect(item.unitProfit).toBe(item.unitProfitCod);
        expect(typeof item.totalRevenue).toBe('string');
        expect(typeof item.totalProfit).toBe('string');
    });

    it('formats latest and search product items with identical field structure', () => {
        const domainProducts = [
            {
                id: 201,
                dropiId: 8001,
                name: 'Humidificador LED',
                country: 'Colombia',
                image: 'hum.jpg',
                rawPrice: 32000,
                stock: 80,
                url: 'https://dropi.co/8001',
                addedAt: '2026-06-01T00:00:00.000Z',
                financialBreakdown: sampleFinancial
            }
        ];

        const latest = formatLatestProductsResponse(domainProducts);
        const search = formatSearchProductsResponse(domainProducts);

        expect(latest).toEqual(search);
        expect(latest[0]).toMatchObject({
            productId: 201,
            dropiId: 8001,
            name: 'Humidificador LED',
            country: 'Colombia',
            rawPrice: 32000,
            stock: 80,
            url: 'https://dropi.co/8001',
            addedAt: '2026-06-01T00:00:00.000Z'
        });
        expect(latest[0].suggestedPrice).toBe(latest[0].suggestedPriceCod);
        expect(latest[0].unitProfit).toBe(latest[0].unitProfitCod);
    });

    it('formats product stats response with salesInfo, financialBreakdown, and salesHistory', () => {
        const performanceData = {
            product: {
                id: 101,
                dropiId: 9001,
                name: 'Depiladora Láser',
                country: 'Colombia',
                image: 'img.jpg',
                url: 'https://dropi.co/9001',
                stock: 150,
                rawPrice: 45000
            },
            period: { startDate: '2026-06-01', endDate: '2026-06-10', daysEvaluated: 10 },
            metrics: {
                dropScore: 88,
                isDeclining: false,
                isHighTicket: false,
                hasLowStock: false,
                trendGrowthPercentage: 46,
                isBreakout: false,
                breakoutScore: 0,
                totalQuantitySold: 120,
                totalRevenue: 10788000,
                totalProfit: 2940000,
                salesAverage: 12,
                maxDailySales: 30
            },
            financialBreakdown: sampleFinancial,
            salesHistory: [{ date: '2026-06-01', quantity: 10 }]
        };

        const formatted = formatProductStatsResponse(performanceData);
        expect(formatted).toMatchObject({
            productId: 101,
            dropiId: 9001,
            dropScore: 88,
            rawPrice: 45000,
            rawSuggestedPriceCod: 89900,
            rawUnitProfitCod: 24500,
            rawSuggestedPricePrepaid: 79900,
            rawUnitProfitPrepaid: 21000,
            financialBreakdown: sampleFinancial,
            salesHistory: [{ date: '2026-06-01', quantity: 10 }]
        });
        expect(formatted.salesInfo).toMatchObject({
            totalQuantitySold: 120,
            salesAverage: 12,
            maxDailySales: 30,
            trendGrowthPercentage: 46,
            isBreakout: false,
            breakoutScore: 0
        });
        expect(typeof formatted.salesInfo.totalRevenue).toBe('string');
        expect(typeof formatted.salesInfo.totalProfit).toBe('string');
    });
});

import { describe, it, expect } from 'vitest';
import * as pricingFormatter from '../../src/presenters/pricingFormatter.js';
import { formatSalesPerformanceResponse } from '../../src/presenters/salesPresenter.js';
import {
    formatLatestProductsResponse,
    formatSearchProductsResponse,
    formatProductStatsResponse
} from '../../src/presenters/productPresenter.js';
import {
    formatSellersResponse,
    formatSellerDetailsResponse,
    formatSellerProductsResponse
} from '../../src/presenters/sellerPresenter.js';

const sampleFinancial = {
    costPrice: 45000,
    prepaid: { suggestedPrice: 79900, commissionAmount: 4794, netProfit: 21000 },
    cod: { suggestedPrice: 89900, deliveredProfit: 32000, weightedProfit: 24500 }
};

describe('HTTP Presenters minimal contract', () => {
    it('exports formatSuggestedPricing without formatRawPricing or legacy aliases', () => {
        expect(typeof pricingFormatter.formatSuggestedPricing).toBe('function');
        expect(pricingFormatter.formatRawPricing).toBeUndefined();

        const formatted = pricingFormatter.formatSuggestedPricing(sampleFinancial, 'Colombia');
        expect(Object.keys(formatted).sort()).toEqual([
            'suggestedPriceCod',
            'suggestedPricePrepaid',
            'unitProfitCod',
            'unitProfitPrepaid'
        ]);
        expect(formatted).toEqual({
            suggestedPriceCod: '$\u00a089.900',
            unitProfitCod: '$\u00a024.500',
            suggestedPricePrepaid: '$\u00a079.900',
            unitProfitPrepaid: '$\u00a021.000'
        });
    });

    it('formats sales performance response with exact minimal fields and zero legacy fields', () => {
        const domainResult = {
            source: 'product_sale',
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

        expect(response).toEqual({
            success: true,
            source: 'product_sale',
            periodDays: 7,
            pagination: { prevCursor: null, nextCursor: 'abc' },
            data: [
                {
                    productId: 101,
                    name: 'Depiladora Láser',
                    country: 'Colombia',
                    image: 'img.jpg',
                    url: 'https://dropi.co/9001',
                    price: '$\u00a045.000',
                    suggestedPriceCod: '$\u00a089.900',
                    unitProfitCod: '$\u00a024.500',
                    suggestedPricePrepaid: '$\u00a079.900',
                    unitProfitPrepaid: '$\u00a021.000',
                    isDeclining: false,
                    isHighTicket: false,
                    hasLowStock: false,
                    isBreakout: false,
                    totalQuantitySold: 120,
                    totalRevenue: '$\u00a010.788.000',
                    totalProfit: '$\u00a02.940.000',
                    performanceRate: 85.2,
                    trendGrowth: 45.5,
                    breakoutScore: 0,
                    calculatedAt: '2026-06-10T00:00:00.000Z',
                    dailySales: [10, 20, 30],
                    dropScore: 88
                }
            ]
        });
    });

    it('formats latest products with exact minimal fields (no pricing breakdown or dropiId)', () => {
        const domainLatest = [
            {
                id: 201,
                name: 'Humidificador LED',
                country: 'Colombia',
                image: 'hum.jpg',
                rawPrice: 32000,
                stock: 80
            }
        ];

        expect(formatLatestProductsResponse(domainLatest)).toEqual([
            {
                productId: 201,
                name: 'Humidificador LED',
                country: 'Colombia',
                image: 'hum.jpg',
                price: '$\u00a032.000',
                stock: 80
            }
        ]);
    });

    it('formats search products with exact minimal fields and COD/Prepaid pricing', () => {
        const domainSearch = [
            {
                id: 201,
                name: 'Humidificador LED',
                country: 'Colombia',
                image: 'hum.jpg',
                rawPrice: 32000,
                stock: 80,
                financialBreakdown: sampleFinancial
            }
        ];

        expect(formatSearchProductsResponse(domainSearch)).toEqual([
            {
                productId: 201,
                name: 'Humidificador LED',
                country: 'Colombia',
                image: 'hum.jpg',
                stock: 80,
                price: '$\u00a032.000',
                suggestedPriceCod: '$\u00a089.900',
                unitProfitCod: '$\u00a024.500',
                suggestedPricePrepaid: '$\u00a079.900',
                unitProfitPrepaid: '$\u00a021.000'
            }
        ]);
    });

    it('formats product stats response with exact minimal fields, salesInfo, and salesHistory', () => {
        const performanceData = {
            product: {
                id: 101,
                dropiId: 9001,
                name: 'Depiladora Láser',
                country: 'Colombia',
                image: 'img.jpg',
                url: 'https://dropi.co/9001',
                stock: 150,
                rawPrice: 45000,
                seller: {
                    id: 9,
                    dropiId: 2563,
                    name: 'Jesus',
                    storeName: 'glopi.cl',
                    badge: 'PREMIUM',
                    planName: 'SUPPLIER PREMIUM'
                },
                variations: [
                    {
                        id: 1,
                        dropiVariationId: 7001,
                        sku: 'DEP-BLK',
                        salePrice: 45000,
                        stock: 100,
                        attributes: [{ name: 'Color', value: 'Negro' }]
                    },
                    {
                        id: 2,
                        dropiVariationId: 7002,
                        sku: 'DEP-WHT',
                        salePrice: 48000,
                        stock: 50,
                        attributes: [{ name: 'Color', value: 'Blanco' }]
                    }
                ]
            },
            period: { startDate: '2026-06-01', endDate: '2026-06-10', daysEvaluated: 10 },
            metrics: {
                dropScore: 88,
                isDeclining: false,
                isHighTicket: false,
                hasLowStock: false,
                trendGrowthPercentage: 46,
                isBreakout: false,
                totalQuantitySold: 120,
                totalRevenue: 10788000,
                maxDailySales: 30
            },
            financialBreakdown: sampleFinancial,
            salesHistory: [{ date: '2026-06-01', quantity: 10 }]
        };

        expect(formatProductStatsResponse(performanceData)).toEqual({
            productId: 101,
            dropiId: 9001,
            name: 'Depiladora Láser',
            country: 'Colombia',
            image: 'img.jpg',
            url: 'https://dropi.co/9001',
            stock: 150,
            price: '$\u00a045.000',
            suggestedPriceCod: '$\u00a089.900',
            unitProfitCod: '$\u00a024.500',
            suggestedPricePrepaid: '$\u00a079.900',
            unitProfitPrepaid: '$\u00a021.000',
            seller: {
                id: 9,
                dropiId: 2563,
                name: 'Jesus',
                storeName: 'glopi.cl',
                badge: 'PREMIUM',
                planName: 'SUPPLIER PREMIUM'
            },
            variations: [
                {
                    id: 1,
                    dropiVariationId: 7001,
                    sku: 'DEP-BLK',
                    price: '$\u00a045.000',
                    stock: 100,
                    attributes: [{ name: 'Color', value: 'Negro' }]
                },
                {
                    id: 2,
                    dropiVariationId: 7002,
                    sku: 'DEP-WHT',
                    price: '$\u00a048.000',
                    stock: 50,
                    attributes: [{ name: 'Color', value: 'Blanco' }]
                }
            ],
            dropScore: 88,
            isHighTicket: false,
            isDeclining: false,
            hasLowStock: false,
            salesInfo: {
                totalQuantitySold: 120,
                totalRevenue: '$\u00a010.788.000',
                trendGrowthPercentage: 46,
                maxDailySales: 30,
                isBreakout: false
            },
            salesHistory: [{ date: '2026-06-01', quantity: 10 }]
        });

        const withoutSeller = formatProductStatsResponse({
            ...performanceData,
            product: { ...performanceData.product, seller: undefined }
        });
        expect(withoutSeller.seller).toBeNull();
    });

    it('formats sellers list, seller details, and minimal seller products (no suggested pricing)', () => {
        const sellerRow = {
            id: 9,
            dropiId: 2563,
            country: 'Chile',
            name: 'Jesus',
            storeName: 'glopi.cl',
            badge: 'PREMIUM',
            planName: 'SUPPLIER PREMIUM',
            productCount: 12,
            totalStock: 420,
            totalUnitsSold: 85
        };

        const listResponse = formatSellersResponse(
            {
                periodDays: 7,
                startDate: '2026-06-01',
                endDate: '2026-06-07',
                hasMore: true,
                sellers: [sellerRow]
            },
            { nextCursor: 'next-tok', prevCursor: null },
            15
        );

        expect(listResponse).toEqual({
            success: true,
            periodDays: 7,
            startDate: '2026-06-01',
            endDate: '2026-06-07',
            pagination: {
                nextCursor: 'next-tok',
                prevCursor: null,
                hasMore: true,
                limit: 15
            },
            data: [sellerRow]
        });

        const detailsResponse = formatSellerDetailsResponse({
            periodDays: 15,
            startDate: null,
            endDate: null,
            seller: sellerRow
        });

        expect(detailsResponse).toEqual({
            success: true,
            periodDays: 15,
            data: sellerRow
        });

        const productsResponse = formatSellerProductsResponse(
            {
                sellerId: 9,
                hasMore: false,
                products: [
                    {
                        id: 301,
                        name: 'Sérum Facial',
                        country: 'Chile',
                        image: 'https://img.test/301.jpg',
                        rawPrice: 12990,
                        stock: 40,
                        categories: ['Belleza', 'Cuidado Facial']
                    }
                ]
            },
            { nextCursor: null, prevCursor: 'prev-tok' },
            10
        );

        expect(productsResponse).toEqual({
            success: true,
            sellerId: 9,
            pagination: {
                nextCursor: null,
                prevCursor: 'prev-tok',
                hasMore: false,
                limit: 10
            },
            data: [
                {
                    productId: 301,
                    name: 'Sérum Facial',
                    country: 'Chile',
                    image: 'https://img.test/301.jpg',
                    price: '$12.990',
                    stock: 40,
                    categories: ['Belleza', 'Cuidado Facial']
                }
            ]
        });
        expect(productsResponse.data[0].suggestedPriceCod).toBeUndefined();
        expect(productsResponse.data[0].suggestedPricePrepaid).toBeUndefined();
    });
});

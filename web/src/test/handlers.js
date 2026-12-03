import { http, HttpResponse } from 'msw';

export const mockTrendingProducts = [
    {
        productId: 'prod-101',
        dropiId: 'dropi-101',
        name: 'Depiladora Láser IPL',
        country: 'Colombia',
        image: 'https://via.placeholder.com/200',
        url: 'https://dropi.co/products/101',
        price: '$ 45.000',
        rawPrice: 45000,
        suggestedPriceCod: '$ 89.900',
        rawSuggestedPriceCod: 89900,
        unitProfitCod: '$ 24.500',
        rawUnitProfitCod: 24500,
        suggestedPricePrepaid: '$ 79.900',
        rawSuggestedPricePrepaid: 79900,
        unitProfitPrepaid: '$ 21.000',
        rawUnitProfitPrepaid: 21000,
        suggestedPrice: '$ 89.900',
        unitProfit: '$ 24.500',
        totalQuantitySold: 120,
        totalRevenue: '$ 10.788.000',
        totalProfit: '$ 2.940.000',
        trendGrowth: 45.5,
        performanceRate: 85.2,
        breakoutScore: 0,
        dropScore: 88,
        isBreakout: false,
        isHighTicket: false,
        isDeclining: false,
        hasLowStock: false,
        stock: 150,
        calculatedAt: '2026-03-07T12:00:00.000Z',
        dailySales: [10, 15, 20, 18, 25, 22, 30]
    },
    {
        productId: 'prod-102',
        dropiId: 'dropi-102',
        name: 'Reloj Smartwatch Ultra',
        country: 'Chile',
        image: 'https://via.placeholder.com/200',
        url: 'https://dropi.co/products/102',
        price: '$ 12.000',
        rawPrice: 12000,
        suggestedPriceCod: '$ 29.990',
        rawSuggestedPriceCod: 29990,
        unitProfitCod: '$ 9.500',
        rawUnitProfitCod: 9500,
        suggestedPricePrepaid: '$ 26.990',
        rawSuggestedPricePrepaid: 26990,
        unitProfitPrepaid: '$ 8.000',
        rawUnitProfitPrepaid: 8000,
        suggestedPrice: '$ 29.990',
        unitProfit: '$ 9.500',
        totalQuantitySold: 45,
        totalRevenue: '$ 1.349.550',
        totalProfit: '$ 427.500',
        trendGrowth: -12.3,
        performanceRate: 62.0,
        breakoutScore: 18.5,
        dropScore: 65,
        isBreakout: true,
        isHighTicket: true,
        isDeclining: false,
        hasLowStock: true,
        stock: 12,
        calculatedAt: '2026-03-07T12:00:00.000Z',
        dailySales: [2, 5, 8, 12, 10, 9, 8]
    }
];

export const mockLatestProducts = [
    {
        productId: 'prod-201',
        dropiId: 'dropi-201',
        name: 'Humidificador Ultrasónico LED',
        country: 'Colombia',
        price: '$ 32.000',
        rawPrice: 32000,
        suggestedPriceCod: '$ 74.900',
        unitProfitCod: '$ 20.000',
        suggestedPricePrepaid: '$ 64.900',
        unitProfitPrepaid: '$ 18.500',
        suggestedPrice: '$ 74.900',
        unitProfit: '$ 20.000',
        stock: 80,
        image: 'https://via.placeholder.com/200',
        url: 'https://dropi.co/products/201',
        addedAt: '2026-03-07T10:00:00.000Z'
    }
];

export const mockProductStats = {
    productId: 'prod-101',
    dropiId: 'dropi-999',
    name: 'Depiladora Láser IPL',
    country: 'Colombia',
    image: 'https://via.placeholder.com/200',
    price: '$ 45.000',
    rawPrice: 45000,
    stock: 150,
    dropScore: 88,
    isHighTicket: false,
    isDeclining: false,
    hasLowStock: false,
    suggestedPriceCod: '$ 89.900',
    rawSuggestedPriceCod: 89900,
    unitProfitCod: '$ 24.500',
    rawUnitProfitCod: 24500,
    suggestedPricePrepaid: '$ 79.900',
    rawSuggestedPricePrepaid: 79900,
    unitProfitPrepaid: '$ 21.000',
    rawUnitProfitPrepaid: 21000,
    suggestedPrice: '$ 89.900',
    unitProfit: '$ 24.500',
    url: 'https://dropi.co/products/999',
    salesInfo: {
        totalQuantitySold: 120,
        totalRevenue: '$ 10.788.000',
        totalProfit: '$ 2.940.000',
        salesAverage: 17.14,
        trendGrowthPercentage: 45.5,
        maxDailySales: 30,
        isBreakout: false,
        breakoutScore: 0
    },
    salesHistory: [
        { date: '2026-03-01', quantity: 10 },
        { date: '2026-03-02', quantity: 15 },
        { date: '2026-03-03', quantity: 20 },
        { date: '2026-03-04', quantity: 18 },
        { date: '2026-03-05', quantity: 25 },
        { date: '2026-03-06', quantity: 22 },
        { date: '2026-03-07', quantity: 30 }
    ]
};

export const handlers = [
    // GET /api/sales
    http.get('*/api/sales', ({ request }) => {
        const url = new URL(request.url);
        const sortBy = url.searchParams.get('sortBy');
        const days = Number(url.searchParams.get('days')) || 7;
        const country = url.searchParams.get('country');

        const filteredData = country
            ? mockTrendingProducts.filter((item) => item.country === country)
            : mockTrendingProducts;

        return HttpResponse.json({
            success: true,
            source: 'snapshot',
            periodDays: days,
            data: filteredData,
            pagination: {
                prevCursor: null,
                nextCursor: 'next-cursor-token'
            },
            meta: { sortBy }
        });
    }),

    // GET /api/products/latest
    http.get('*/api/products/latest', ({ request }) => {
        const url = new URL(request.url);
        const country = url.searchParams.get('country');
        const filteredData = country
            ? mockLatestProducts.filter((item) => item.country === country)
            : mockLatestProducts;

        return HttpResponse.json({
            success: true,
            totalReturned: filteredData.length,
            data: filteredData
        });
    }),

    // GET /api/products/stats/:id
    http.get('*/api/products/stats/:id', ({ params }) => {
        const { id } = params;
        if (id === 'error-id') {
            return HttpResponse.json({ success: false, data: null }, { status: 404 });
        }

        return HttpResponse.json({
            success: true,
            period: {
                startDate: '2026-03-01',
                endDate: '2026-03-07'
            },
            data: {
                ...mockProductStats,
                productId: id,
                dropiId: id
            }
        });
    }),

    // GET /api/products/search
    http.get('*/api/products/search', ({ request }) => {
        const url = new URL(request.url);
        const query = url.searchParams.get('q') || '';
        const country = url.searchParams.get('country');
        const page = Number(url.searchParams.get('page')) || 1;
        const limit = Number(url.searchParams.get('limit')) || 10;

        if (query.toLowerCase().includes('nada')) {
            return HttpResponse.json({
                success: true,
                query,
                data: [],
                pagination: {
                    page,
                    limit,
                    totalMatches: 0,
                    totalPages: 0,
                    hasNextPage: false,
                    hasPrevPage: false
                }
            });
        }

        return HttpResponse.json({
            success: true,
            query,
            data: [
                {
                    productId: 'search-1',
                    dropiId: 'dropi-search-1',
                    name: `Producto con término ${query}`,
                    country: country || 'Colombia',
                    image: 'https://via.placeholder.com/200',
                    url: 'https://dropi.co/products/search-1',
                    price: '$ 25.000',
                    rawPrice: 25000,
                    suggestedPriceCod: '$ 59.900',
                    unitProfitCod: '$ 15.000',
                    suggestedPricePrepaid: '$ 49.900',
                    unitProfitPrepaid: '$ 12.000',
                    suggestedPrice: '$ 59.900',
                    unitProfit: '$ 15.000',
                    stock: 45,
                    addedAt: '2026-03-07T09:00:00.000Z'
                }
            ],
            pagination: {
                page,
                limit,
                totalMatches: 1,
                totalPages: 1,
                hasNextPage: false,
                hasPrevPage: page > 1
            }
        });
    })
];

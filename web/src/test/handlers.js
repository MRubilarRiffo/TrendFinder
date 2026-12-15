import { http, HttpResponse } from 'msw';

export const mockFinancialDefaults = {
    shippingCostPrepaid: 5000,
    cpaPrepaid: 8000,
    desiredProfitPrepaid: 8000,
    commissionPctPrepaid: 0.06,
    shippingCostCod: 8000,
    cpaCod: 4000,
    desiredProfitCod: 8000,
    deliveryRatePctCod: 0.7,
    failedShippingCostCod: 8000
};

const formatMockCurrency = (amount) => {
    const rounded = Math.round(Number(amount) || 0);
    return `$ ${rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
};

const parseQueryFinancialOverrides = (searchParams) => {
    const overrides = {};
    let hasCustomOverride = false;

    for (const [key, defaultValue] of Object.entries(mockFinancialDefaults)) {
        const raw = searchParams.get(key);
        if (raw !== null && raw !== '') {
            const parsed = Number(raw);
            if (!Number.isNaN(parsed)) {
                overrides[key] = parsed;
                if (parsed !== defaultValue) {
                    hasCustomOverride = true;
                }
                continue;
            }
        }
        overrides[key] = defaultValue;
    }

    return { params: overrides, hasCustomOverride };
};

const computeDynamicPricing = (costPrice, searchParams, baseline) => {
    const { params, hasCustomOverride } = parseQueryFinancialOverrides(searchParams);
    if (!hasCustomOverride) {
        return baseline;
    }

    const subtotalPrepaid =
        costPrice + params.shippingCostPrepaid + params.cpaPrepaid + params.desiredProfitPrepaid;
    const suggestedPrepaid = subtotalPrepaid / (1 - params.commissionPctPrepaid);
    const profitPrepaid =
        suggestedPrepaid -
        costPrice -
        params.shippingCostPrepaid -
        params.cpaPrepaid -
        suggestedPrepaid * params.commissionPctPrepaid;

    const failRateCod = 1 - params.deliveryRatePctCod;
    const weightedLossCod = (params.failedShippingCostCod + params.cpaCod) * failRateCod;
    const deliveredProfitCod = (params.desiredProfitCod + weightedLossCod) / params.deliveryRatePctCod;
    const suggestedCod = costPrice + params.shippingCostCod + params.cpaCod + deliveredProfitCod;

    return {
        suggestedPriceCod: formatMockCurrency(suggestedCod),
        unitProfitCod: formatMockCurrency(deliveredProfitCod),
        suggestedPricePrepaid: formatMockCurrency(suggestedPrepaid),
        unitProfitPrepaid: formatMockCurrency(profitPrepaid)
    };
};

export const mockTrendingProducts = [
    {
        productId: 'prod-101',
        sellerId: 12,
        name: 'Depiladora Láser IPL',
        country: 'Colombia',
        image: 'https://via.placeholder.com/200',
        url: 'https://dropi.co/products/101',
        price: '$ 45.000',
        stock: 150,
        suggestedPriceCod: '$ 89.900',
        unitProfitCod: '$ 24.500',
        suggestedPricePrepaid: '$ 79.900',
        unitProfitPrepaid: '$ 21.000',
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
        calculatedAt: '2026-03-07T12:00:00.000Z',
        dailySales: [10, 15, 20, 18, 25, 22, 30]
    },
    {
        productId: 'prod-102',
        sellerId: 12,
        name: 'Reloj Smartwatch Ultra',
        country: 'Chile',
        image: 'https://via.placeholder.com/200',
        url: 'https://dropi.co/products/102',
        price: '$ 12.000',
        stock: 8,
        suggestedPriceCod: '$ 29.990',
        unitProfitCod: '$ 9.500',
        suggestedPricePrepaid: '$ 26.990',
        unitProfitPrepaid: '$ 8.000',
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
        calculatedAt: '2026-03-07T12:00:00.000Z',
        dailySales: [2, 5, 8, 12, 10, 9, 8]
    },
    {
        productId: 'prod-103',
        sellerId: 12,
        name: 'Lámpara Solar Jardín',
        country: 'Chile',
        image: 'https://via.placeholder.com/200',
        url: 'https://dropi.co/products/103',
        price: '$ 9.500',
        stock: 60,
        suggestedPriceCod: '$ 24.990',
        unitProfitCod: '$ 8.000',
        suggestedPricePrepaid: '$ 21.990',
        unitProfitPrepaid: '$ 7.500',
        totalQuantitySold: 0,
        totalRevenue: '$ 0',
        totalProfit: '$ 0',
        trendGrowth: 0,
        performanceRate: 0,
        breakoutScore: 0,
        dropScore: 22,
        isBreakout: false,
        isHighTicket: false,
        isDeclining: false,
        hasLowStock: false,
        calculatedAt: '2026-03-07T12:00:00.000Z',
        dailySales: [0, 0, 0, 0, 0, 0, 0]
    }
];

const TRENDING_COST_PRICES = {
    'prod-101': 45000,
    'prod-102': 12000,
    'prod-103': 9500
};

const parseCurrencyAmount = (formatted) => Number(String(formatted || '0').replace(/[^0-9-]/g, '')) || 0;

export const mockLatestProducts = [
    {
        productId: 'prod-201',
        name: 'Humidificador Ultrasónico LED',
        country: 'Colombia',
        price: '$ 32.000',
        stock: 80,
        image: 'https://via.placeholder.com/200'
    }
];

export const mockProductStats = {
    productId: 'prod-101',
    dropiId: 'dropi-999',
    name: 'Depiladora Láser IPL',
    country: 'Colombia',
    image: 'https://via.placeholder.com/200',
    price: '$ 45.000',
    stock: 150,
    dropScore: 88,
    isHighTicket: false,
    isDeclining: false,
    hasLowStock: false,
    suggestedPriceCod: '$ 89.900',
    unitProfitCod: '$ 24.500',
    suggestedPricePrepaid: '$ 79.900',
    unitProfitPrepaid: '$ 21.000',
    url: 'https://dropi.co/products/999',
    seller: {
        id: 12,
        dropiId: 2563,
        name: 'Importadora Glopi',
        storeName: 'glopi.cl',
        badge: 'PREMIUM',
        planName: 'SUPPLIER PREMIUM'
    },
    salesInfo: {
        totalQuantitySold: 120,
        totalRevenue: '$ 10.788.000',
        trendGrowthPercentage: 45.5,
        maxDailySales: 30,
        isBreakout: false
    },
    salesHistory: [
        { date: '2026-03-01', quantity: 10 },
        { date: '2026-03-02', quantity: 15 },
        { date: '2026-03-03', quantity: 20 },
        { date: '2026-03-04', quantity: 18 },
        { date: '2026-03-05', quantity: 25 },
        { date: '2026-03-06', quantity: 22 },
        { date: '2026-03-07', quantity: 30 }
    ],
    variations: [
        {
            id: 1,
            dropiVariationId: 501,
            sku: 'IPL-BLK-01',
            price: '$ 45.000',
            stock: 100,
            attributes: { Color: 'Negro', Voltaje: '110V' }
        },
        {
            id: 2,
            dropiVariationId: 502,
            sku: 'IPL-WHT-02',
            price: '$ 48.000',
            stock: 8,
            attributes: { Color: 'Blanco', Voltaje: '220V' }
        }
    ]
};

export const mockSellers = [
    {
        id: 12,
        dropiId: 2563,
        country: 'Chile',
        name: 'Importadora Glopi',
        storeName: 'glopi.cl',
        badge: 'PREMIUM',
        planName: 'SUPPLIER PREMIUM',
        productCount: 24,
        totalStock: 1450,
        totalUnitsSold: 380
    },
    {
        id: 18,
        dropiId: 4102,
        country: 'Colombia',
        name: 'Comercializadora Andes',
        storeName: 'andesdirect.co',
        badge: 'VERIFICADO',
        planName: 'SUPPLIER PRO',
        productCount: 15,
        totalStock: 820,
        totalUnitsSold: 210
    }
];

export const handlers = [
    // GET /api/config/financial-defaults
    http.get('*/api/config/financial-defaults', () => {
        return HttpResponse.json({
            success: true,
            data: { ...mockFinancialDefaults }
        });
    }),

    // GET /api/sales
    http.get('*/api/sales', ({ request }) => {
        const url = new URL(request.url);
        const sortBy = url.searchParams.get('sortBy') || 'profit';
        const startDate = url.searchParams.get('startDate');
        const endDate = url.searchParams.get('endDate');
        const daysParam = url.searchParams.get('days');
        const country = url.searchParams.get('country');
        const sellerId = url.searchParams.get('sellerId');

        let filtered = mockTrendingProducts.filter((item) => {
            if (sellerId) {
                if (String(item.sellerId) !== String(sellerId)) return false;
            } else if (item.totalQuantitySold <= 0) {
                return false;
            }
            if (country && item.country !== country) return false;
            return true;
        });

        const sortComparators = {
            profit: (a, b) => parseCurrencyAmount(b.totalProfit) - parseCurrencyAmount(a.totalProfit),
            sales: (a, b) => b.totalQuantitySold - a.totalQuantitySold,
            sales_asc: (a, b) => a.totalQuantitySold - b.totalQuantitySold,
            dropScore: (a, b) => b.dropScore - a.dropScore,
            revenue: (a, b) => parseCurrencyAmount(b.totalRevenue) - parseCurrencyAmount(a.totalRevenue),
            performance: (a, b) => b.performanceRate - a.performanceRate,
            trend: (a, b) => b.trendGrowth - a.trendGrowth,
            breakout: (a, b) => b.breakoutScore - a.breakoutScore
        };

        const comparator = sortComparators[sortBy] || sortComparators.profit;
        filtered = [...filtered].sort(comparator).map((item) => {
            const pricing = computeDynamicPricing(
                TRENDING_COST_PRICES[item.productId] ?? 45000,
                url.searchParams,
                {
                    suggestedPriceCod: item.suggestedPriceCod,
                    unitProfitCod: item.unitProfitCod,
                    suggestedPricePrepaid: item.suggestedPricePrepaid,
                    unitProfitPrepaid: item.unitProfitPrepaid
                }
            );
            return { ...item, ...pricing };
        });

        const periodMetadata =
            startDate && endDate ? { startDate, endDate } : { periodDays: Number(daysParam) || 7 };

        return HttpResponse.json({
            success: true,
            source: 'product_sale',
            ...periodMetadata,
            data: filtered,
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
    http.get('*/api/products/stats/:id', ({ params, request }) => {
        const { id } = params;
        if (id === 'error-id') {
            return HttpResponse.json({ success: false, data: null }, { status: 404 });
        }

        const url = new URL(request.url);
        const pricing = computeDynamicPricing(45000, url.searchParams, {
            suggestedPriceCod: mockProductStats.suggestedPriceCod,
            unitProfitCod: mockProductStats.unitProfitCod,
            suggestedPricePrepaid: mockProductStats.suggestedPricePrepaid,
            unitProfitPrepaid: mockProductStats.unitProfitPrepaid
        });

        return HttpResponse.json({
            success: true,
            period: {
                startDate: '2026-03-01',
                endDate: '2026-03-07'
            },
            data: {
                ...mockProductStats,
                ...pricing,
                productId: id,
                dropiId: id
            }
        });
    }),

    // GET /api/products/search
    http.get('*/api/products/search', ({ request }) => {
        const url = new URL(request.url);
        if (url.searchParams.get('page') !== null) {
            return HttpResponse.json(
                {
                    success: false,
                    error: 'El parámetro "page" fue eliminado. Utiliza paginación por "cursor".'
                },
                { status: 400 }
            );
        }

        const query = url.searchParams.get('q') || '';
        const country = url.searchParams.get('country');
        const cursor = url.searchParams.get('cursor');
        const limit = Number(url.searchParams.get('limit')) || 12;

        if (query.toLowerCase().includes('nada')) {
            return HttpResponse.json({
                success: true,
                query,
                data: [],
                pagination: {
                    nextCursor: null,
                    prevCursor: null,
                    hasMore: false,
                    limit
                }
            });
        }

        const pricing = computeDynamicPricing(25000, url.searchParams, {
            suggestedPriceCod: '$ 59.900',
            unitProfitCod: '$ 15.000',
            suggestedPricePrepaid: '$ 49.900',
            unitProfitPrepaid: '$ 12.000'
        });

        return HttpResponse.json({
            success: true,
            query,
            data: [
                {
                    productId: cursor ? 'search-2' : 'search-1',
                    name: `Producto con término ${query}`,
                    country: country || 'Colombia',
                    image: 'https://via.placeholder.com/200',
                    price: '$ 25.000',
                    stock: 45,
                    ...pricing
                }
            ],
            pagination: {
                nextCursor: null,
                prevCursor: cursor ? 'search-prev-cursor' : null,
                hasMore: false,
                limit
            }
        });
    }),

    // GET /api/sellers
    http.get('*/api/sellers', ({ request }) => {
        const url = new URL(request.url);
        const country = url.searchParams.get('country');
        const badge = url.searchParams.get('badge');
        const q = (url.searchParams.get('q') || '').trim().toLowerCase();
        const sortBy = url.searchParams.get('sortBy') || 'sales_desc';
        const daysParam = url.searchParams.get('days');
        const startDate = url.searchParams.get('startDate');
        const endDate = url.searchParams.get('endDate');
        const limit = Number(url.searchParams.get('limit')) || 10;

        let filtered = [...mockSellers];
        if (country) {
            filtered = filtered.filter((seller) => seller.country === country);
        }
        if (badge) {
            filtered = filtered.filter((seller) => seller.badge === badge);
        }
        if (q) {
            filtered = filtered.filter(
                (seller) =>
                    seller.name.toLowerCase().includes(q) ||
                    (seller.storeName && seller.storeName.toLowerCase().includes(q)) ||
                    String(seller.dropiId) === q
            );
        }

        if (sortBy === 'products_desc') {
            filtered.sort((a, b) => b.productCount - a.productCount);
        } else if (sortBy === 'stock_desc') {
            filtered.sort((a, b) => b.totalStock - a.totalStock);
        } else if (sortBy === 'name_asc') {
            filtered.sort((a, b) => a.name.localeCompare(b.name));
        } else {
            filtered.sort((a, b) => b.totalUnitsSold - a.totalUnitsSold);
        }

        const periodMetadata =
            startDate && endDate
                ? { periodDays: null, startDate, endDate }
                : { periodDays: Number(daysParam) || 7 };

        return HttpResponse.json({
            success: true,
            ...periodMetadata,
            pagination: {
                nextCursor: null,
                prevCursor: null,
                hasMore: false,
                limit
            },
            data: filtered
        });
    }),

    // GET /api/sellers/:id
    http.get('*/api/sellers/:id', ({ params, request }) => {
        const { id } = params;
        if (id === '999' || id === 'error-id') {
            return HttpResponse.json({ success: false, error: 'Vendedor no encontrado' }, { status: 404 });
        }

        const url = new URL(request.url);
        const daysParam = url.searchParams.get('days');
        const startDate = url.searchParams.get('startDate');
        const endDate = url.searchParams.get('endDate');
        const seller = mockSellers.find((entry) => String(entry.id) === String(id)) || mockSellers[0];

        const periodMetadata =
            startDate && endDate
                ? { periodDays: null, startDate, endDate }
                : { periodDays: Number(daysParam) || 7 };

        return HttpResponse.json({
            success: true,
            ...periodMetadata,
            data: {
                ...seller,
                id: Number(id) || seller.id
            }
        });
    })
];

const E2E_FINANCIAL_DEFAULTS = {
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

const parseCurrencyAmount = (formatted) => Number(String(formatted || '0').replace(/[^0-9-]/g, '')) || 0;

const computeDynamicPricing = (costPrice, searchParams, baseline) => {
    const params = { ...E2E_FINANCIAL_DEFAULTS };
    let hasCustomOverride = false;

    for (const [key, defaultValue] of Object.entries(E2E_FINANCIAL_DEFAULTS)) {
        const raw = searchParams.get(key);
        if (raw !== null && raw !== '') {
            const parsed = Number(raw);
            if (!Number.isNaN(parsed)) {
                params[key] = parsed;
                if (parsed !== defaultValue) {
                    hasCustomOverride = true;
                }
            }
        }
    }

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
        unitProfitCod: formatMockCurrency(params.desiredProfitCod),
        suggestedPricePrepaid: formatMockCurrency(suggestedPrepaid),
        unitProfitPrepaid: formatMockCurrency(profitPrepaid)
    };
};

/**
 * Configura los interceptores herméticos de red (`page.route`) para los endpoints REST de TrendFinder.
 * @param {import('@playwright/test').Page} page - Instancia de página de Playwright.
 */
export async function setupMockApi(page) {
    const salesCatalog = [
        {
            productId: 'e2e-prod-1',
            sellerId: 12,
            costPrice: 45000,
            name: 'Depiladora Láser E2E',
            country: 'Colombia',
            image: 'https://via.placeholder.com/200',
            url: 'https://dropi.co/products/e2e-1',
            price: '$ 45.000',
            stock: 120,
            suggestedPriceCod: '$ 89.900',
            unitProfitCod: '$ 24.500',
            suggestedPricePrepaid: '$ 79.900',
            unitProfitPrepaid: '$ 21.000',
            isDeclining: false,
            isHighTicket: false,
            hasLowStock: false,
            isBreakout: false,
            totalQuantitySold: 150,
            totalRevenue: '$ 13.485.000',
            totalProfit: '$ 3.675.000',
            performanceRate: 85.0,
            trendGrowth: 45.5,
            breakoutScore: 0,
            calculatedAt: '2026-03-07T12:00:00.000Z',
            dailySales: [10, 15, 20, 25, 30],
            dropScore: 92
        },
        {
            productId: 'e2e-prod-2',
            sellerId: 12,
            costPrice: 18990,
            name: 'Reloj Deportivo E2E',
            country: 'Chile',
            image: 'https://via.placeholder.com/200',
            url: 'https://dropi.co/products/e2e-2',
            price: '$ 18.990',
            stock: 42,
            suggestedPriceCod: '$ 42.990',
            unitProfitCod: '$ 11.000',
            suggestedPricePrepaid: '$ 37.990',
            unitProfitPrepaid: '$ 9.500',
            isDeclining: false,
            isHighTicket: false,
            hasLowStock: false,
            isBreakout: true,
            totalQuantitySold: 40,
            totalRevenue: '$ 1.719.600',
            totalProfit: '$ 440.000',
            performanceRate: 68.0,
            trendGrowth: 120.0,
            breakoutScore: 24.5,
            calculatedAt: '2026-03-07T12:00:00.000Z',
            dailySales: [0, 5, 10, 12, 13],
            dropScore: 76
        },
        {
            productId: 'e2e-prod-3',
            sellerId: 12,
            costPrice: 9500,
            name: 'Lámpara Solar Sin Ventas E2E',
            country: 'Chile',
            image: 'https://via.placeholder.com/200',
            url: 'https://dropi.co/products/e2e-3',
            price: '$ 9.500',
            stock: 75,
            suggestedPriceCod: '$ 24.990',
            unitProfitCod: '$ 8.000',
            suggestedPricePrepaid: '$ 21.990',
            unitProfitPrepaid: '$ 7.200',
            isDeclining: false,
            isHighTicket: false,
            hasLowStock: false,
            isBreakout: false,
            totalQuantitySold: 0,
            totalRevenue: '$ 0',
            totalProfit: '$ 0',
            performanceRate: 0,
            trendGrowth: 0,
            breakoutScore: 0,
            calculatedAt: '2026-03-07T12:00:00.000Z',
            dailySales: [0, 0, 0, 0, 0],
            dropScore: 20
        }
    ];

    await page.route('**/api/config/financial-defaults*', async (route) => {
        await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
                success: true,
                data: { ...E2E_FINANCIAL_DEFAULTS }
            })
        });
    });

    await page.route('**/api/sales*', async (route) => {
        const url = new URL(route.request().url());
        const startDate = url.searchParams.get('startDate');
        const endDate = url.searchParams.get('endDate');
        const daysParam = url.searchParams.get('days');
        const country = url.searchParams.get('country');
        const sellerId = url.searchParams.get('sellerId');
        const sortBy = url.searchParams.get('sortBy') || 'profit';

        let filtered = salesCatalog.filter((item) => {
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
            const { costPrice, ...publicFields } = item;
            const pricing = computeDynamicPricing(costPrice, url.searchParams, {
                suggestedPriceCod: item.suggestedPriceCod,
                unitProfitCod: item.unitProfitCod,
                suggestedPricePrepaid: item.suggestedPricePrepaid,
                unitProfitPrepaid: item.unitProfitPrepaid
            });
            return { ...publicFields, ...pricing };
        });

        await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
                success: true,
                source: 'product_sale',
                ...(startDate && endDate ? { startDate, endDate } : { periodDays: Number(daysParam) || 7 }),
                data: filtered,
                pagination: { prevCursor: null, nextCursor: null }
            })
        });
    });

    await page.route('**/api/products/latest*', async (route) => {
        await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
                success: true,
                data: [
                    {
                        productId: 'e2e-prod-1',
                        name: 'Depiladora Láser E2E',
                        country: 'Colombia',
                        image: 'https://via.placeholder.com/200',
                        price: '$ 45.000',
                        stock: 120
                    }
                ]
            })
        });
    });

    await page.route('**/api/products/stats/**', async (route) => {
        const url = new URL(route.request().url());
        const pricing = computeDynamicPricing(45000, url.searchParams, {
            suggestedPriceCod: '$ 89.900',
            unitProfitCod: '$ 24.500',
            suggestedPricePrepaid: '$ 79.900',
            unitProfitPrepaid: '$ 21.000'
        });

        await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
                success: true,
                data: {
                    productId: 'e2e-prod-1',
                    dropiId: 'dropi-e2e-1',
                    name: 'Depiladora Láser E2E',
                    country: 'Colombia',
                    image: 'https://via.placeholder.com/200',
                    url: 'https://dropi.co/products/e2e-1',
                    seller: {
                        id: 12,
                        dropiId: 2563,
                        name: 'Importadora Glopi',
                        storeName: 'glopi.cl',
                        badge: 'PREMIUM',
                        planName: 'SUPPLIER PREMIUM'
                    },
                    stock: 120,
                    price: '$ 45.000',
                    ...pricing,
                    dropScore: 92,
                    isHighTicket: false,
                    isDeclining: false,
                    hasLowStock: false,
                    salesInfo: {
                        totalQuantitySold: 150,
                        totalRevenue: '$ 13.485.000',
                        trendGrowthPercentage: 45.5,
                        maxDailySales: 30,
                        isBreakout: false
                    },
                    salesHistory: [
                        { date: '2026-03-01', quantity: 20 },
                        { date: '2026-03-02', quantity: 30 }
                    ],
                    variations: [
                        {
                            id: 1,
                            dropiVariationId: 501,
                            sku: 'IPL-E2E-BLK',
                            price: '$ 45.000',
                            stock: 120,
                            attributes: { Color: 'Negro' }
                        }
                    ]
                }
            })
        });
    });

    await page.route('**/api/products/search*', async (route) => {
        const url = new URL(route.request().url());
        if (url.searchParams.get('page') !== null) {
            await route.fulfill({
                status: 400,
                contentType: 'application/json',
                body: JSON.stringify({
                    success: false,
                    error: 'El parámetro "page" fue eliminado. Utiliza paginación por "cursor".'
                })
            });
            return;
        }

        const query = url.searchParams.get('q') || '';
        const country = url.searchParams.get('country') || 'Colombia';
        const cursor = url.searchParams.get('cursor');
        const limit = Number(url.searchParams.get('limit')) || 12;
        const pricing = computeDynamicPricing(30000, url.searchParams, {
            suggestedPriceCod: '$ 65.000',
            unitProfitCod: '$ 18.000',
            suggestedPricePrepaid: '$ 55.000',
            unitProfitPrepaid: '$ 15.000'
        });

        await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
                success: true,
                query,
                data: [
                    {
                        productId: cursor ? 'e2e-search-2' : 'e2e-search-1',
                        name: `Producto E2E ${query}`,
                        country,
                        image: 'https://via.placeholder.com/200',
                        stock: 80,
                        price: '$ 30.000',
                        ...pricing
                    }
                ],
                pagination: {
                    nextCursor: null,
                    prevCursor: cursor ? 'e2e-search-prev' : null,
                    hasMore: false,
                    limit
                }
            })
        });
    });

    const sellersCatalog = [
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

    await page.route(/\/api\/sellers(\?.*)?$/, async (route) => {
        const url = new URL(route.request().url());
        const country = url.searchParams.get('country');
        const badge = url.searchParams.get('badge');
        const q = (url.searchParams.get('q') || '').trim().toLowerCase();
        const sortBy = url.searchParams.get('sortBy') || 'sales_desc';
        const cursor = url.searchParams.get('cursor');
        const startDate = url.searchParams.get('startDate');
        const endDate = url.searchParams.get('endDate');
        const daysParam = url.searchParams.get('days');
        const limit = Number(url.searchParams.get('limit')) || 10;

        let filtered = [...sellersCatalog];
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

        const isSecondCursor = cursor === 'e2e-sellers-next';
        const hasFilters = Boolean(country || badge || q);
        const pageItems = hasFilters ? filtered : isSecondCursor ? [sellersCatalog[1]] : [sellersCatalog[0]];

        const pagination = hasFilters
            ? { nextCursor: null, prevCursor: null, hasMore: false, limit }
            : isSecondCursor
              ? { nextCursor: null, prevCursor: 'e2e-sellers-prev', hasMore: false, limit }
              : { nextCursor: 'e2e-sellers-next', prevCursor: null, hasMore: true, limit };

        await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
                success: true,
                ...(startDate && endDate
                    ? { periodDays: null, startDate, endDate }
                    : { periodDays: Number(daysParam) || 7 }),
                pagination,
                data: pageItems
            })
        });
    });

    await page.route(/\/api\/sellers\/[^/?]+(\?.*)?$/, async (route) => {
        const url = new URL(route.request().url());
        const idMatch = url.pathname.match(/\/api\/sellers\/([^/]+)$/);
        const sellerId = Number(idMatch?.[1]) || 12;
        const startDate = url.searchParams.get('startDate');
        const endDate = url.searchParams.get('endDate');
        const daysParam = url.searchParams.get('days');
        const baseSeller = sellersCatalog.find((item) => item.id === sellerId) || sellersCatalog[0];
        const totalUnitsSold =
            startDate && endDate ? 512 : Number(daysParam) === 30 ? 890 : baseSeller.totalUnitsSold;

        await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
                success: true,
                ...(startDate && endDate
                    ? { periodDays: null, startDate, endDate }
                    : { periodDays: Number(daysParam) || 7 }),
                data: {
                    ...baseSeller,
                    totalUnitsSold
                }
            })
        });
    });
}

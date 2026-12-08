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
                source: 'product_sale',
                ...(startDate && endDate ? { startDate, endDate } : { periodDays: Number(daysParam) || 7 }),
                data: [
                    {
                        productId: 'e2e-prod-1',
                        name: 'Depiladora Láser E2E',
                        country: 'Colombia',
                        image: 'https://via.placeholder.com/200',
                        url: 'https://dropi.co/products/e2e-1',
                        price: '$ 45.000',
                        ...pricing,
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
                    }
                ],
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
        const query = url.searchParams.get('q') || '';
        const country = url.searchParams.get('country') || 'Colombia';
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
                data: [
                    {
                        productId: 'e2e-search-1',
                        name: `Producto E2E ${query}`,
                        country,
                        image: 'https://via.placeholder.com/200',
                        stock: 80,
                        price: '$ 30.000',
                        ...pricing
                    }
                ],
                pagination: {
                    totalMatches: 1,
                    totalPages: 1,
                    hasNextPage: false,
                    hasPrevPage: false
                }
            })
        });
    });
}

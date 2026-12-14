import { describe, it, expect, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import { server } from '../../test/server.js';
import {
    getFinancialDefaults,
    getTrendingProducts,
    getLatestProducts,
    getProductStats,
    searchProducts,
    getSellers,
    getSellerDetails,
    getSellerProducts
} from '../trendFinder.js';

describe('trendFinder API Service (MSW)', () => {
    it('lanza error explícito si falta la variable obligatoria VITE_API_URL', async () => {
        vi.resetModules();
        vi.stubEnv('VITE_API_URL', '');

        await expect(import('../trendFinder.js')).rejects.toThrow(
            'Falta la variable de entorno obligatoria VITE_API_URL.'
        );

        vi.unstubAllEnvs();
        vi.resetModules();
    });

    it('getTrendingProducts obtiene la lista paginada y productos en tendencia', async () => {
        const response = await getTrendingProducts(15, 'Colombia', 'profit', null, {
            desiredProfitCod: 25000,
            deliveryRatePctCod: 0.8
        });

        expect(response.success).toBe(true);
        expect(Array.isArray(response.data)).toBe(true);
        expect(response.data.length).toBeGreaterThan(0);
        expect(response.pagination).toBeDefined();
        expect(response.pagination.nextCursor).toBe('next-cursor-token');
    });

    it('getTrendingProducts envía startDate y endDate sin parámetro days cuando usa rango personalizado', async () => {
        const capturedUrls = [];
        server.use(
            http.get('*/api/sales', ({ request }) => {
                capturedUrls.push(request.url);
                return HttpResponse.json({
                    success: true,
                    data: [],
                    pagination: { prevCursor: null, nextCursor: null }
                });
            })
        );

        const response = await getTrendingProducts(null, 'Chile', 'sales', null, null, {
            startDate: '2026-03-01',
            endDate: '2026-03-15'
        });

        expect(response.success).toBe(true);
        expect(capturedUrls).toHaveLength(1);
        const parsed = new URL(capturedUrls[0]);
        expect(parsed.searchParams.get('startDate')).toBe('2026-03-01');
        expect(parsed.searchParams.get('endDate')).toBe('2026-03-15');
        expect(parsed.searchParams.get('days')).toBeNull();
        expect(parsed.searchParams.get('country')).toBe('Chile');
        expect(parsed.searchParams.get('sortBy')).toBe('sales');
    });

    it('getTrendingProducts retorna fallback controlado { success: false, data: [] } ante error de red', async () => {
        server.use(
            http.get('*/api/sales', () => {
                return HttpResponse.json({ success: false }, { status: 500 });
            })
        );
        const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

        const response = await getTrendingProducts(7, 'Colombia', 'profit');

        expect(response).toEqual({ success: false, data: [] });
        consoleSpy.mockRestore();
    });

    it('getFinancialDefaults obtiene los parámetros financieros por defecto desde /api/config/financial-defaults', async () => {
        const response = await getFinancialDefaults();

        expect(response.success).toBe(true);
        expect(response.data).toEqual({
            shippingCostPrepaid: 5000,
            cpaPrepaid: 8000,
            desiredProfitPrepaid: 8000,
            commissionPctPrepaid: 0.06,
            shippingCostCod: 8000,
            cpaCod: 4000,
            desiredProfitCod: 8000,
            deliveryRatePctCod: 0.7,
            failedShippingCostCod: 8000
        });
    });

    it('getFinancialDefaults retorna fallback controlado { success: false, data: null } ante error o cancelación', async () => {
        server.use(
            http.get('*/api/config/financial-defaults', () => {
                return HttpResponse.json({ success: false }, { status: 500 });
            })
        );
        const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

        const errorResponse = await getFinancialDefaults();
        expect(errorResponse).toEqual({ success: false, data: null });

        const controller = new AbortController();
        controller.abort();
        const abortedResponse = await getFinancialDefaults({ signal: controller.signal });
        expect(abortedResponse).toEqual({ success: false, data: null });

        consoleSpy.mockRestore();
    });

    it('getLatestProducts obtiene los productos más recientes y soporta filtro opcional de país sin parámetros financieros', async () => {
        const capturedUrls = [];
        server.use(
            http.get('*/api/products/latest', ({ request }) => {
                capturedUrls.push(request.url);
                return HttpResponse.json({
                    success: true,
                    totalReturned: 1,
                    data: [
                        {
                            productId: 'prod-201',
                            name: 'Humidificador Ultrasónico LED',
                            country: 'Colombia',
                            price: '$ 32.000',
                            stock: 80,
                            image: 'https://via.placeholder.com/200'
                        }
                    ]
                });
            })
        );

        const response = await getLatestProducts({
            country: 'Colombia',
            limit: 10,
            financialParams: { deliveryRatePctCod: 0.9 }
        });

        expect(response.success).toBe(true);
        expect(Array.isArray(response.data)).toBe(true);
        expect(response.data[0].name).toBe('Humidificador Ultrasónico LED');
        expect(capturedUrls[0]).toContain('country=Colombia');
        expect(capturedUrls[0]).toContain('limit=10');
        expect(capturedUrls[0]).not.toContain('deliveryRatePctCod');
    });

    it('getLatestProducts retorna fallback controlado { success: false, data: [] } ante error', async () => {
        server.use(
            http.get('*/api/products/latest', () => {
                return HttpResponse.json({ success: false }, { status: 500 });
            })
        );
        const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

        const response = await getLatestProducts();

        expect(response).toEqual({ success: false, data: [] });
        consoleSpy.mockRestore();
    });

    it('getProductStats obtiene estadísticas detalladas de un producto por ID', async () => {
        const response = await getProductStats('prod-101', '2026-03-01', '2026-03-07', 'Colombia');

        expect(response.success).toBe(true);
        expect(response.data).toBeDefined();
        expect(response.data.name).toBe('Depiladora Láser IPL');
        expect(response.data.salesInfo.totalQuantitySold).toBe(120);
        expect(response.data.salesHistory).toHaveLength(7);
    });

    it('getProductStats retorna fallback controlado { success: false, data: null } ante error HTTP', async () => {
        const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        const response = await getProductStats('error-id', '2026-03-01', '2026-03-07');

        expect(response).toEqual({ success: false, data: null });
        consoleSpy.mockRestore();
    });

    it('searchProducts busca productos con parámetros de consulta y paginación por cursor', async () => {
        const capturedUrls = [];
        server.use(
            http.get('*/api/products/search', ({ request }) => {
                capturedUrls.push(request.url);
                return HttpResponse.json({
                    success: true,
                    query: 'reloj',
                    data: [
                        {
                            productId: 'search-2',
                            name: 'Reloj Pro',
                            country: 'Chile',
                            image: 'https://via.placeholder.com/200',
                            price: '$ 25.000',
                            stock: 45,
                            suggestedPriceCod: '$ 59.900',
                            unitProfitCod: '$ 15.000',
                            suggestedPricePrepaid: '$ 49.900',
                            unitProfitPrepaid: '$ 12.000'
                        }
                    ],
                    pagination: {
                        nextCursor: 'next-abc',
                        prevCursor: 'prev-abc',
                        hasMore: true,
                        limit: 12
                    }
                });
            })
        );

        const response = await searchProducts('reloj', {
            country: 'Chile',
            cursor: 'cursor-1',
            limit: 12,
            sortBy: 'recent'
        });

        expect(response.success).toBe(true);
        expect(response.data).toHaveLength(1);
        expect(response.data[0].country).toBe('Chile');
        expect(response.pagination.nextCursor).toBe('next-abc');
        expect(response.pagination.prevCursor).toBe('prev-abc');
        expect(response.pagination.hasMore).toBe(true);
        expect(capturedUrls[0]).toContain('cursor=cursor-1');
        expect(capturedUrls[0]).not.toContain('page=');
    });

    it('searchProducts retorna fallback seguro ante error de servidor o cancelación con AbortController', async () => {
        server.use(
            http.get('*/api/products/search', () => {
                return HttpResponse.json({ success: false }, { status: 500 });
            })
        );
        const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

        const errorResponse = await searchProducts('reloj');
        expect(errorResponse).toEqual({
            success: false,
            data: [],
            pagination: { nextCursor: null, prevCursor: null, hasMore: false, limit: 12 }
        });

        const controller = new AbortController();
        controller.abort();
        const abortedResponse = await searchProducts('reloj', { signal: controller.signal });
        expect(abortedResponse.success).toBe(false);
        expect(abortedResponse.data).toEqual([]);

        consoleSpy.mockRestore();
    });

    it('getSellers consulta /api/sellers con periodo, filtros y paginación por cursor', async () => {
        const capturedUrls = [];
        server.use(
            http.get('*/api/sellers', ({ request }) => {
                capturedUrls.push(request.url);
                return HttpResponse.json({
                    success: true,
                    periodDays: 15,
                    pagination: { nextCursor: 's-next', prevCursor: null, hasMore: true, limit: 10 },
                    data: []
                });
            })
        );

        const res = await getSellers({
            days: 15,
            country: 'Chile',
            badge: 'PREMIUM',
            q: 'glopi',
            sortBy: 'sales_desc',
            cursor: 's-cur',
            limit: 10
        });

        expect(res.success).toBe(true);
        expect(res.pagination.nextCursor).toBe('s-next');
        const parsed = new URL(capturedUrls[0]);
        expect(parsed.searchParams.get('days')).toBe('15');
        expect(parsed.searchParams.get('country')).toBe('Chile');
        expect(parsed.searchParams.get('badge')).toBe('PREMIUM');
        expect(parsed.searchParams.get('q')).toBe('glopi');
        expect(parsed.searchParams.get('cursor')).toBe('s-cur');
    });

    it('getSellerDetails obtiene la ficha del vendedor y soporta rango personalizado o fallback ante 404', async () => {
        const res = await getSellerDetails(12, { startDate: '2026-03-01', endDate: '2026-03-10' });
        expect(res.success).toBe(true);
        expect(res.data.name).toBe('Importadora Glopi');
        expect(res.startDate).toBe('2026-03-01');

        const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        const notFound = await getSellerDetails('999', { days: 7 });
        expect(notFound).toEqual({ success: false, data: null });
        consoleSpy.mockRestore();
    });

    it('getSellerProducts consulta /api/sellers/:id/products por cursor sin enviar financialParams', async () => {
        const capturedUrls = [];
        server.use(
            http.get('*/api/sellers/:id/products', ({ request }) => {
                capturedUrls.push(request.url);
                return HttpResponse.json({
                    success: true,
                    sellerId: 12,
                    pagination: { nextCursor: null, prevCursor: null, hasMore: false, limit: 12 },
                    data: []
                });
            })
        );

        const res = await getSellerProducts(12, {
            sortBy: 'stock_desc',
            cursor: 'prod-cur',
            limit: 12,
            financialParams: { desiredProfitCod: 99999 }
        });

        expect(res.success).toBe(true);
        const parsed = new URL(capturedUrls[0]);
        expect(parsed.searchParams.get('sortBy')).toBe('stock_desc');
        expect(parsed.searchParams.get('cursor')).toBe('prod-cur');
        expect(parsed.searchParams.get('desiredProfitCod')).toBeNull();
    });
});

import { describe, it, expect, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import { server } from '../../test/server.js';
import { getTrendingProducts, getLatestProducts, getProductStats, searchProducts } from '../trendFinder.js';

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
        const response = await getTrendingProducts(7, 'Colombia', 'profit', null, {
            desiredProfitCod: 25000,
            deliveryRatePctCod: 0.8
        });

        expect(response.success).toBe(true);
        expect(Array.isArray(response.data)).toBe(true);
        expect(response.data.length).toBeGreaterThan(0);
        expect(response.pagination).toBeDefined();
        expect(response.pagination.nextCursor).toBe('next-cursor-token');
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

    it('getLatestProducts obtiene los productos más recientes y soporta filtro opcional de país', async () => {
        const response = await getLatestProducts(null, { country: 'Colombia', limit: 10 });

        expect(response.success).toBe(true);
        expect(Array.isArray(response.data)).toBe(true);
        expect(response.data[0].name).toBe('Humidificador Ultrasónico LED');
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

    it('searchProducts busca productos con parámetros de consulta y paginación', async () => {
        const response = await searchProducts('reloj', {
            country: 'Chile',
            page: 1,
            limit: 12,
            sortBy: 'recent'
        });

        expect(response.success).toBe(true);
        expect(response.data).toHaveLength(1);
        expect(response.data[0].country).toBe('Chile');
        expect(response.pagination.totalMatches).toBe(1);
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
            pagination: { totalMatches: 0, totalPages: 0 }
        });

        const controller = new AbortController();
        controller.abort();
        const abortedResponse = await searchProducts('reloj', { signal: controller.signal });
        expect(abortedResponse.success).toBe(false);
        expect(abortedResponse.data).toEqual([]);

        consoleSpy.mockRestore();
    });
});

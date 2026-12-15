import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DomainError } from '@trendfinder/core/domain/errors/DomainError.js';
import { createServer } from '../../src/server.js';
import { createGracefulShutdown } from '../../src/main.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const apiRoot = path.resolve(__dirname, '../..');

describe('Server Middleware, Config, Swagger, 404, 500 Sanitization, and Entrypoint Lifecycle', () => {
    const createMinimalRepos = (overrides = {}) => ({
        salesRepository: {
            aggregateSalesByDateRange: vi.fn().mockResolvedValue([]),
            findDailySalesForPeriod: vi.fn().mockResolvedValue([])
        },
        productCatalogueRepository: { findLatestProducts: vi.fn().mockResolvedValue([]) },
        productSearchRepository: {
            searchProducts: vi.fn().mockResolvedValue({
                products: [],
                hasMore: false,
                isPrev: false
            })
        },
        productPerformanceRepository: { findProductPerformance: vi.fn().mockResolvedValue([]) },
        sellerRepository: {
            findSellers: vi.fn().mockResolvedValue({ sellers: [], hasMore: false, isPrev: false }),
            findSellerById: vi.fn().mockResolvedValue(null)
        },
        ...overrides
    });

    it('returns JSON 404 for unknown routes and attaches Helmet/CORS security headers', async () => {
        const app = createServer({ repositories: createMinimalRepos(), nodeEnv: 'test' });

        const res = await request(app).get('/api/unknown-endpoint');
        expect(res.status).toBe(404);
        expect(res.body).toEqual({ success: false, error: 'Ruta no encontrada' });
        expect(res.headers['access-control-allow-origin']).toBe('*');
        expect(res.headers['cross-origin-resource-policy']).toBe('cross-origin');
    });

    it('exposes GET /api/config/financial-defaults with canonical defaults', async () => {
        const app = createServer({ repositories: createMinimalRepos(), nodeEnv: 'test' });

        const res = await request(app).get('/api/config/financial-defaults');
        expect(res.status).toBe(200);
        expect(res.body).toEqual({
            success: true,
            data: {
                shippingCostPrepaid: 5000,
                cpaPrepaid: 8000,
                desiredProfitPrepaid: 8000,
                commissionPctPrepaid: 0.06,
                shippingCostCod: 8000,
                cpaCod: 4000,
                desiredProfitCod: 8000,
                deliveryRatePctCod: 0.7,
                failedShippingCostCod: 8000
            }
        });
    });

    it('serves OpenAPI 3.1 spec at /api/docs.json and Swagger UI at /api/docs/ in non-production without rate-limiting', async () => {
        const blockingLimiter = (_req, res) =>
            res.status(429).json({ status: 'failed', message: 'rate limited' });
        const app = createServer({
            repositories: createMinimalRepos(),
            nodeEnv: 'development',
            limiter: blockingLimiter
        });

        const specRes = await request(app).get('/api/docs.json');
        expect(specRes.status).toBe(200);
        expect(specRes.body.openapi).toBe('3.1.0');
        expect(specRes.body.info.version).toBe('5.0.0');
        expect(specRes.body.tags.map((t) => t.name)).toContain('Sellers');
        expect(Object.keys(specRes.body.paths).sort()).toEqual([
            '/api/config/financial-defaults',
            '/api/products/latest',
            '/api/products/search',
            '/api/products/stats/{id}',
            '/api/sales',
            '/api/sellers',
            '/api/sellers/{id}'
        ]);

        const searchParams = specRes.body.paths['/api/products/search'].get.parameters.map(
            (p) => p.name || p.$ref
        );
        expect(searchParams).toContain('#/components/parameters/cursor');
        expect(searchParams).not.toContain('page');
        expect(specRes.body.components.schemas.SearchProductsResponse.properties.pagination.$ref).toBe(
            '#/components/schemas/CursorPagination'
        );
        expect(specRes.body.components.schemas.CursorPagination.required).toEqual([
            'nextCursor',
            'prevCursor',
            'hasMore',
            'limit'
        ]);
        expect(specRes.body.components.schemas.CursorPagination.properties.totalMatches).toBeUndefined();

        expect(specRes.body.components.schemas.ProductStatsData.required).toContain('seller');
        expect(specRes.body.components.schemas.ProductStatsData.properties.seller).toBeDefined();

        const salesParams = specRes.body.paths['/api/sales'].get.parameters;
        const sellerIdParam = salesParams.find((p) => p.name === 'sellerId');
        expect(sellerIdParam?.schema).toEqual({ type: 'integer', minimum: 1, maximum: 2147483647 });
        const sortByParam = salesParams.find((p) => p.name === 'sortBy');
        expect(sortByParam?.schema?.enum).toEqual([
            'profit',
            'sales',
            'sales_asc',
            'revenue',
            'performance',
            'trend',
            'breakout',
            'dropScore'
        ]);
        expect(specRes.body.components.schemas.SalesPerformanceItem.required).toContain('stock');
        expect(specRes.body.components.schemas.SalesPerformanceItem.properties.stock).toEqual({
            type: 'integer'
        });
        expect(specRes.body.components.schemas.SellerSummary).toBeDefined();
        expect(specRes.body.components.schemas.SellersResponse).toBeDefined();
        expect(specRes.body.components.schemas.SellerDetailsResponse).toBeDefined();
        expect(specRes.body.components.schemas.SellerProductItem).toBeUndefined();
        expect(specRes.body.components.schemas.SellerProductsResponse).toBeUndefined();

        const uiRes = await request(app).get('/api/docs/');
        expect(uiRes.status).toBe(200);
        expect(uiRes.text).toContain('Swagger UI');

        const apiRes = await request(app).get('/api/config/financial-defaults');
        expect(apiRes.status).toBe(429);
    });

    it('disables Swagger in production by default unless enableSwagger is true', async () => {
        const prodApp = createServer({
            repositories: createMinimalRepos(),
            nodeEnv: 'production'
        });
        expect((await request(prodApp).get('/api/docs.json')).status).toBe(404);
        expect((await request(prodApp).get('/api/docs/')).status).toBe(404);

        const prodWithSwagger = createServer({
            repositories: createMinimalRepos(),
            nodeEnv: 'production',
            enableSwagger: true
        });
        expect((await request(prodWithSwagger).get('/api/docs.json')).status).toBe(200);
        expect((await request(prodWithSwagger).get('/api/docs/')).status).toBe(200);
    });

    it('sanitizes unexpected 500 database errors in production mode', async () => {
        const repositories = createMinimalRepos({
            productCatalogueRepository: {
                findLatestProducts: vi
                    .fn()
                    .mockRejectedValue(new Error('PG_ERROR: relation "secret_table" does not exist'))
            }
        });
        const app = createServer({
            repositories,
            nodeEnv: 'production',
            logger: vi.fn()
        });

        const res = await request(app).get('/api/products/latest');
        expect(res.status).toBe(500);
        expect(res.body).toEqual({ success: false, error: 'Error interno del servidor' });
        expect(JSON.stringify(res.body)).not.toContain('PG_ERROR');
    });

    it('propagates custom DomainError statusCode cleanly', async () => {
        const repositories = createMinimalRepos({
            productCatalogueRepository: {
                findLatestProducts: vi.fn().mockRejectedValue(new DomainError('Service degraded', 503))
            }
        });
        const app = createServer({
            repositories,
            nodeEnv: 'development',
            logger: vi.fn()
        });

        const res = await request(app).get('/api/products/latest');
        expect(res.status).toBe(503);
        expect(res.body).toEqual({ success: false, error: 'Service degraded' });
    });

    it('gracefulShutdown closes HTTP server and db.conn cleanly', async () => {
        const closeServer = vi.fn((cb) => cb());
        const closeDb = vi.fn().mockResolvedValue(undefined);
        const exitFn = vi.fn();

        const shutdown = createGracefulShutdown({
            serverInstance: { close: closeServer },
            db: { conn: { close: closeDb } },
            exitFn,
            logger: vi.fn()
        });

        await shutdown('SIGTERM');

        expect(closeServer).toHaveBeenCalledOnce();
        expect(closeDb).toHaveBeenCalledOnce();
        expect(exitFn).toHaveBeenCalledWith(0);
    });

    it('uses zero dotenv and zero index.js files under apps/api/src and package.json', async () => {
        const pkg = JSON.parse(await fs.readFile(path.join(apiRoot, 'package.json'), 'utf-8'));
        expect(pkg.dependencies?.dotenv).toBeUndefined();
        expect(pkg.devDependencies?.dotenv).toBeUndefined();

        const srcDir = path.join(apiRoot, 'src');
        const entries = await fs.readdir(srcDir, { recursive: true });
        const indexFiles = entries.filter((entry) => path.basename(entry) === 'index.js');
        expect(indexFiles).toEqual([]);

        for (const entry of entries) {
            if (!entry.endsWith('.js')) continue;
            const content = await fs.readFile(path.join(srcDir, entry), 'utf-8');
            expect(content).not.toMatch(/['"]dotenv['"]/);
        }
    });
});

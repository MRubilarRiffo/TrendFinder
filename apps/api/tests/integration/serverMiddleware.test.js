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

describe('Server Middleware, 404, 500 Sanitization, and Entrypoint Lifecycle', () => {
    const createMinimalRepos = (overrides = {}) => ({
        salesSnapshotRepository: {
            findSalesPerformance: vi.fn().mockResolvedValue({ snapshots: [], hasMore: false, isPrev: false })
        },
        salesRepository: { findSalesByDateRange: vi.fn().mockResolvedValue([]) },
        productCatalogueRepository: { findLatestProducts: vi.fn().mockResolvedValue([]) },
        productSearchRepository: {
            searchProducts: vi.fn().mockResolvedValue({
                products: [],
                totalMatches: 0,
                totalPages: 0,
                page: 1,
                limit: 10,
                hasNextPage: false,
                hasPrevPage: false
            })
        },
        productPerformanceRepository: { findProductPerformance: vi.fn().mockResolvedValue([]) },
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

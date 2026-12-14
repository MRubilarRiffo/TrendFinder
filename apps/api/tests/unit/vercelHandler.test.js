import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import http from 'node:http';
import vercelHandler, { createServerlessHandler } from '../../src/server.js';

const createMockRepositories = () => ({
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
        findSellerById: vi.fn().mockResolvedValue(null),
        findSellerProducts: vi.fn().mockResolvedValue({ products: [], hasMore: false, isPrev: false })
    }
});

describe('Vercel serverless handler in server.js', () => {
    it('exports a default request handler function required by Vercel Express preset', () => {
        expect(typeof vercelHandler).toBe('function');
    });

    it('initializes database and repositories lazily once and serves HTTP requests', async () => {
        const mockDb = { conn: {} };
        const createDb = vi.fn().mockReturnValue(mockDb);
        const createRepos = vi.fn().mockReturnValue(createMockRepositories());
        const env = { NODE_ENV: 'test' };

        const handler = createServerlessHandler({ createDb, createRepos, env });

        expect(createDb).not.toHaveBeenCalled();
        expect(createRepos).not.toHaveBeenCalled();

        const server = http.createServer(handler);

        const firstRes = await request(server).get('/api/config/financial-defaults');
        expect(firstRes.status).toBe(200);
        expect(firstRes.body.success).toBe(true);

        const secondRes = await request(server).get('/api/config/financial-defaults');
        expect(secondRes.status).toBe(200);

        expect(createDb).toHaveBeenCalledTimes(1);
        expect(createDb).toHaveBeenCalledWith(env);
        expect(createRepos).toHaveBeenCalledTimes(1);
        expect(createRepos).toHaveBeenCalledWith(mockDb);
    });

    it('resets cached initialization and rethrows when database setup fails', async () => {
        const createDb = vi
            .fn()
            .mockImplementationOnce(() => {
                throw new Error('Missing DB_HOST');
            })
            .mockReturnValueOnce({ conn: {} });
        const createRepos = vi.fn().mockReturnValue(createMockRepositories());

        const handler = createServerlessHandler({
            createDb,
            createRepos,
            env: { NODE_ENV: 'test' }
        });

        await expect(handler({}, {})).rejects.toThrow('Missing DB_HOST');

        const server = http.createServer(handler);
        const res = await request(server).get('/api/config/financial-defaults');
        expect(res.status).toBe(200);
        expect(createDb).toHaveBeenCalledTimes(2);
    });
});

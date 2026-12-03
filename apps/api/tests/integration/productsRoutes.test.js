import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import { createRepositories } from '@trendfinder/core/infra/repositories/createRepositories.js';
import { createServer } from '../../src/server.js';
import { setupPostgresTestDb, resetPostgresTestDb } from '../helpers/pgTestDb.js';

describe('Products Routes (Integration - Supertest + PostgreSQL 19)', () => {
    let db;
    let app;
    let seededProducts;

    beforeAll(async () => {
        db = await setupPostgresTestDb();
        const repositories = createRepositories(db);
        app = createServer({ repositories, nodeEnv: 'test' });
    });

    beforeEach(async () => {
        await resetPostgresTestDb(db);

        const p1 = await db.Product.create({
            dropiId: 5001,
            name: 'Depiladora Láser IPL',
            country: 'Colombia',
            image: 'https://img.test/5001.jpg',
            sale_price: 45000,
            suggested_price: 89900,
            url: 'https://dropi.co/5001',
            createdAt: new Date('2026-06-01T10:00:00Z')
        });
        const p2 = await db.Product.create({
            dropiId: 5002,
            name: 'Smartwatch Ultra AMOLED',
            country: 'Chile',
            image: 'https://img.test/5002.jpg',
            sale_price: 18000,
            suggested_price: 38000,
            url: 'https://dropi.cl/5002',
            createdAt: new Date('2026-06-02T10:00:00Z')
        });
        const p3 = await db.Product.create({
            dropiId: 5003,
            name: 'Depiladora Facial Portátil',
            country: 'Colombia',
            image: 'https://img.test/5003.jpg',
            sale_price: 25000,
            suggested_price: 55000,
            url: 'https://dropi.co/5003',
            createdAt: new Date('2026-06-03T10:00:00Z')
        });

        await db.Stock.bulkCreate([
            { ProductId: p1.id, quantity: 100 },
            { ProductId: p2.id, quantity: 30 },
            { ProductId: p3.id, quantity: 60 }
        ]);

        await db.ProductSale.bulkCreate([
            { ProductId: p1.id, quantitySold: 10, saleDate: new Date('2026-06-02T12:00:00Z') },
            { ProductId: p1.id, quantitySold: 20, saleDate: new Date('2026-06-08T12:00:00Z') }
        ]);

        seededProducts = [p1, p2, p3];
    });

    afterAll(async () => {
        if (db?.sequelize) {
            await db.sequelize.close();
        }
    });

    describe('GET /api/products/latest', () => {
        it('returns latest products ordered newest-first with country filter and limit', async () => {
            const res = await request(app).get('/api/products/latest?limit=2&country=colombia');

            expect(res.status).toBe(200);
            expect(res.body.success).toBe(true);
            expect(res.body.totalReturned).toBe(2);
            expect(res.body.data.map((p) => p.dropiId)).toEqual([5003, 5001]);

            const item = res.body.data[0];
            expect(item).toHaveProperty('productId');
            expect(item).toHaveProperty('price');
            expect(item).toHaveProperty('rawPrice', 25000);
            expect(item).toHaveProperty('suggestedPriceCod');
            expect(item).toHaveProperty('unitProfitCod');
            expect(item).toHaveProperty('suggestedPricePrepaid');
            expect(item).toHaveProperty('unitProfitPrepaid');
            expect(item.suggestedPrice).toBe(item.suggestedPriceCod);
            expect(item.unitProfit).toBe(item.unitProfitCod);
            expect(item).toHaveProperty('stock', 60);
            expect(item).toHaveProperty('addedAt');
        });

        it('returns 400 on invalid country or limit', async () => {
            const badCountry = await request(app).get('/api/products/latest?country=Narnia');
            expect(badCountry.status).toBe(400);

            const badLimit = await request(app).get('/api/products/latest?limit=-2');
            expect(badLimit.status).toBe(400);
        });
    });

    describe('GET /api/products/search', () => {
        it('searches by multi-word tokens, supports pagination and sortBy', async () => {
            const res = await request(app).get(
                '/api/products/search?q=depiladora&country=colombia&limit=1&page=1&sortBy=price_asc'
            );

            expect(res.status).toBe(200);
            expect(res.body.success).toBe(true);
            expect(res.body.query).toBe('depiladora');
            expect(res.body.pagination).toEqual({
                page: 1,
                limit: 1,
                totalMatches: 2,
                totalPages: 2,
                hasNextPage: true,
                hasPrevPage: false
            });
            expect(res.body.data).toHaveLength(1);
            expect(res.body.data[0].dropiId).toBe(5003); // 25000 < 45000
        });

        it('searches by numeric dropiId', async () => {
            const res = await request(app).get('/api/products/search?q=5002');
            expect(res.status).toBe(200);
            expect(res.body.pagination.totalMatches).toBe(1);
            expect(res.body.data[0].dropiId).toBe(5002);
        });

        it('returns 400 for missing/short/wildcard/overlong q, bad page, bad limit, bad sortBy, bad country', async () => {
            const cases = [
                '/api/products/search',
                '/api/products/search?q=a',
                '/api/products/search?q=%25_%25',
                `/api/products/search?q=${'x'.repeat(101)}`,
                '/api/products/search?q=reloj&page=0',
                '/api/products/search?q=reloj&limit=abc',
                '/api/products/search?q=reloj&sortBy=invalid',
                '/api/products/search?q=reloj&country=Mars'
            ];

            for (const url of cases) {
                const res = await request(app).get(url);
                expect(res.status, `Expected 400 for ${url}`).toBe(400);
                expect(res.body.success).toBe(false);
            }
        });
    });

    describe('GET /api/products/stats/:id', () => {
        it('returns full product performance stats, financialBreakdown, and salesHistory', async () => {
            const product = seededProducts[0];
            const res = await request(app).get(
                `/api/products/stats/${product.id}?startDate=2026-06-01&endDate=2026-06-10&country=Colombia`
            );

            expect(res.status).toBe(200);
            expect(res.body.success).toBe(true);
            expect(res.body.period).toEqual({
                startDate: '2026-06-01',
                endDate: '2026-06-10',
                daysEvaluated: 10
            });

            const data = res.body.data;
            expect(data).toHaveProperty('productId', product.id);
            expect(data).toHaveProperty('dropiId', 5001);
            expect(data).toHaveProperty('dropScore');
            expect(data).toHaveProperty('financialBreakdown');
            expect(data.salesInfo).toMatchObject({
                totalQuantitySold: 30,
                maxDailySales: 20,
                isBreakout: false
            });
            expect(Array.isArray(data.salesHistory)).toBe(true);
            expect(data.salesHistory.length).toBeGreaterThan(0);
        });

        it('returns 404 when product ID does not exist or country does not match', async () => {
            const missing = await request(app).get('/api/products/stats/99999');
            expect(missing.status).toBe(404);
            expect(missing.body.success).toBe(false);

            const wrongCountry = await request(app).get(
                `/api/products/stats/${seededProducts[0].id}?country=Chile`
            );
            expect(wrongCountry.status).toBe(404);
            expect(wrongCountry.body.success).toBe(false);
        });

        it('returns 400 when :id is not a positive integer or date range / country is invalid', async () => {
            const badId = await request(app).get('/api/products/stats/abc');
            expect(badId.status).toBe(400);

            const zeroId = await request(app).get('/api/products/stats/0');
            expect(zeroId.status).toBe(400);

            const badDates = await request(app).get(
                `/api/products/stats/${seededProducts[0].id}?startDate=2026-06-10&endDate=2026-06-01`
            );
            expect(badDates.status).toBe(400);

            const badCountry = await request(app).get(
                `/api/products/stats/${seededProducts[0].id}?country=Unknown`
            );
            expect(badCountry.status).toBe(400);
        });
    });
});

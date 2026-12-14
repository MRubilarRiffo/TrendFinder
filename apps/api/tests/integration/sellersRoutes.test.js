import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import { createRepositories } from '@trendfinder/core/infra/repositories/createRepositories.js';
import { createServer } from '../../src/server.js';
import { setupPostgresTestDb, resetPostgresTestDb } from '../helpers/pgTestDb.js';

const daysAgoUtc = (daysAgo) => {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysAgo, 12, 0, 0));
};

describe('Sellers Routes (Integration - Supertest + PostgreSQL 19)', () => {
    let db;
    let app;
    let seededSellers;
    let seededProducts;

    beforeAll(async () => {
        db = await setupPostgresTestDb();
        const repositories = createRepositories(db);
        app = createServer({ repositories, nodeEnv: 'test' });
    });

    beforeEach(async () => {
        await resetPostgresTestDb(db);

        const s1 = await db.Seller.create({
            dropiId: 2563,
            country: 'Chile',
            name: 'Alfa Distribuciones',
            storeName: 'alfa.cl',
            badge: 'PREMIUM',
            planName: 'SUPPLIER PREMIUM'
        });
        const s2 = await db.Seller.create({
            dropiId: 2564,
            country: 'Chile',
            name: 'Beta Mayorista',
            storeName: 'beta.cl',
            badge: 'VERIFICADO',
            planName: 'SUPPLIER PRO'
        });
        const s3 = await db.Seller.create({
            dropiId: 3100,
            country: 'Colombia',
            name: 'Zeta Importaciones',
            storeName: null,
            badge: null,
            planName: null
        });

        const p1 = await db.Product.create({
            dropiId: 8001,
            name: 'Sérum Vitamina C',
            country: 'Chile',
            image: ' https://img.test/8001.jpg , https://img.test/8001-b.jpg ',
            sale_price: 12990,
            url: 'https://dropi.cl/8001',
            SellerId: s1.id
        });
        const p2 = await db.Product.create({
            dropiId: 8002,
            name: 'Crema Contorno Ojos',
            country: 'Chile',
            image: 'https://img.test/8002.jpg',
            sale_price: 8990,
            url: 'https://dropi.cl/8002',
            SellerId: s1.id
        });
        const p3 = await db.Product.create({
            dropiId: 8003,
            name: 'Lámpara Nocturna',
            country: 'Chile',
            image: 'https://img.test/8003.jpg',
            sale_price: 15990,
            url: 'https://dropi.cl/8003',
            SellerId: s2.id
        });
        const p4 = await db.Product.create({
            dropiId: 8004,
            name: 'Audífonos Sport',
            country: 'Colombia',
            image: 'https://img.test/8004.jpg',
            sale_price: 35000,
            url: 'https://dropi.co/8004',
            SellerId: s3.id
        });

        await db.Stock.bulkCreate([
            { ProductId: p1.id, quantity: 100 },
            { ProductId: p2.id, quantity: 50 },
            { ProductId: p3.id, quantity: 300 },
            { ProductId: p4.id, quantity: 20 }
        ]);

        const beautyCat = await db.Category.create({ name: 'Belleza' });
        const skinCat = await db.Category.create({ name: 'Cuidado Facial' });
        await p1.addCategories([beautyCat, skinCat]);
        await p2.addCategories([beautyCat]);

        // Múltiples ventas por producto para verificar ausencia de fan-out en totalStock
        await db.ProductSale.bulkCreate([
            { ProductId: p1.id, quantitySold: 25, saleDate: daysAgoUtc(1) },
            { ProductId: p1.id, quantitySold: 15, saleDate: daysAgoUtc(3) },
            { ProductId: p2.id, quantitySold: 10, saleDate: daysAgoUtc(2) },
            { ProductId: p3.id, quantitySold: 30, saleDate: daysAgoUtc(1) },
            { ProductId: p4.id, quantitySold: 5, saleDate: daysAgoUtc(2) },
            // Ventas históricas para rango personalizado
            { ProductId: p2.id, quantitySold: 200, saleDate: new Date('2026-06-05T12:00:00Z') },
            { ProductId: p3.id, quantitySold: 40, saleDate: new Date('2026-06-06T12:00:00Z') }
        ]);

        seededSellers = [s1, s2, s3];
        seededProducts = [p1, p2, p3, p4];
    });

    afterAll(async () => {
        if (db?.sequelize) {
            await db.sequelize.close();
        }
    });

    describe('GET /api/sellers', () => {
        it('returns sellers with dynamic metrics (no stock fan-out), filters, and sorting', async () => {
            const res = await request(app).get('/api/sellers?days=7&sortBy=sales_desc');

            expect(res.status).toBe(200);
            expect(res.body.success).toBe(true);
            expect(res.body.periodDays).toBe(7);
            expect(res.body.pagination).toEqual({
                nextCursor: null,
                prevCursor: null,
                hasMore: false,
                limit: 10
            });
            expect(res.body.data).toEqual([
                {
                    id: seededSellers[0].id,
                    dropiId: 2563,
                    country: 'Chile',
                    name: 'Alfa Distribuciones',
                    storeName: 'alfa.cl',
                    badge: 'PREMIUM',
                    planName: 'SUPPLIER PREMIUM',
                    productCount: 2,
                    totalStock: 150,
                    totalUnitsSold: 50
                },
                {
                    id: seededSellers[1].id,
                    dropiId: 2564,
                    country: 'Chile',
                    name: 'Beta Mayorista',
                    storeName: 'beta.cl',
                    badge: 'VERIFICADO',
                    planName: 'SUPPLIER PRO',
                    productCount: 1,
                    totalStock: 300,
                    totalUnitsSold: 30
                },
                {
                    id: seededSellers[2].id,
                    dropiId: 3100,
                    country: 'Colombia',
                    name: 'Zeta Importaciones',
                    storeName: null,
                    badge: null,
                    planName: null,
                    productCount: 1,
                    totalStock: 20,
                    totalUnitsSold: 5
                }
            ]);

            const byStock = await request(app).get('/api/sellers?sortBy=stock_desc');
            expect(byStock.status).toBe(200);
            expect(byStock.body.data.map((s) => s.id)).toEqual([
                seededSellers[1].id,
                seededSellers[0].id,
                seededSellers[2].id
            ]);

            const byProducts = await request(app).get('/api/sellers?sortBy=products_desc');
            expect(byProducts.status).toBe(200);
            expect(byProducts.body.data[0].id).toBe(seededSellers[0].id);

            const byBadge = await request(app).get('/api/sellers?country=chile&badge=premium');
            expect(byBadge.status).toBe(200);
            expect(byBadge.body.data).toHaveLength(1);
            expect(byBadge.body.data[0].id).toBe(seededSellers[0].id);

            const byStoreSearch = await request(app).get('/api/sellers?q=beta.cl');
            expect(byStoreSearch.status).toBe(200);
            expect(byStoreSearch.body.data).toHaveLength(1);
            expect(byStoreSearch.body.data[0].id).toBe(seededSellers[1].id);

            const byDropiIdSearch = await request(app).get('/api/sellers?q=3100');
            expect(byDropiIdSearch.status).toBe(200);
            expect(byDropiIdSearch.body.data).toHaveLength(1);
            expect(byDropiIdSearch.body.data[0].id).toBe(seededSellers[2].id);
        });

        it('supports custom date range (startDate+endDate) and cursor pagination (numeric & name_asc)', async () => {
            const customRes = await request(app).get(
                '/api/sellers?startDate=2026-06-05&endDate=2026-06-06&sortBy=sales_desc'
            );
            expect(customRes.status).toBe(200);
            expect(customRes.body.startDate).toBe('2026-06-05');
            expect(customRes.body.endDate).toBe('2026-06-06');
            expect(customRes.body.data[0].id).toBe(seededSellers[0].id);
            expect(customRes.body.data[0].totalUnitsSold).toBe(200);
            expect(customRes.body.data[1].totalUnitsSold).toBe(40);

            // Paginación alfabética name_asc con cursor string
            const page1 = await request(app).get('/api/sellers?sortBy=name_asc&limit=2');
            expect(page1.status).toBe(200);
            expect(page1.body.data.map((s) => s.id)).toEqual([seededSellers[0].id, seededSellers[1].id]);
            expect(page1.body.pagination).toEqual({
                nextCursor: expect.any(String),
                prevCursor: null,
                hasMore: true,
                limit: 2
            });

            const page2 = await request(app).get(
                `/api/sellers?sortBy=name_asc&limit=2&cursor=${encodeURIComponent(page1.body.pagination.nextCursor)}`
            );
            expect(page2.status).toBe(200);
            expect(page2.body.data.map((s) => s.id)).toEqual([seededSellers[2].id]);
            expect(page2.body.pagination).toEqual({
                nextCursor: null,
                prevCursor: expect.any(String),
                hasMore: false,
                limit: 2
            });

            const backToPage1 = await request(app).get(
                `/api/sellers?sortBy=name_asc&limit=2&cursor=${encodeURIComponent(page2.body.pagination.prevCursor)}`
            );
            expect(backToPage1.status).toBe(200);
            expect(backToPage1.body.data.map((s) => s.id)).toEqual([
                seededSellers[0].id,
                seededSellers[1].id
            ]);
            expect(backToPage1.body.pagination.prevCursor).toBeNull();
        });

        it('returns 400 ValidationError for invalid query parameters', async () => {
            const badUrls = [
                '/api/sellers?days=14',
                '/api/sellers?days=abc',
                '/api/sellers?startDate=2026-06-01',
                '/api/sellers?startDate=2026-06-10&endDate=2026-06-01',
                '/api/sellers?country=Brasil',
                '/api/sellers?badge=BADGE%25',
                '/api/sellers?q=a',
                '/api/sellers?sortBy=invalid',
                '/api/sellers?limit=0',
                '/api/sellers?cursor=not-valid-cursor',
                `/api/sellers?sortBy=sales_desc&cursor=${encodeURIComponent(
                    Buffer.from(JSON.stringify({ value: 'Alfa', id: 1, dir: 'next' })).toString('base64')
                )}`
            ];

            for (const url of badUrls) {
                const res = await request(app).get(url);
                expect(res.status, `Expected 400 for ${url}`).toBe(400);
                expect(res.body.success).toBe(false);
            }
        });
    });

    describe('GET /api/sellers/:id', () => {
        it('returns seller details with dynamic metrics for preset days and custom date range', async () => {
            const sellerId = seededSellers[0].id;
            const res = await request(app).get(`/api/sellers/${sellerId}?days=7`);
            expect(res.status).toBe(200);
            expect(res.body).toEqual({
                success: true,
                periodDays: 7,
                data: {
                    id: sellerId,
                    dropiId: 2563,
                    country: 'Chile',
                    name: 'Alfa Distribuciones',
                    storeName: 'alfa.cl',
                    badge: 'PREMIUM',
                    planName: 'SUPPLIER PREMIUM',
                    productCount: 2,
                    totalStock: 150,
                    totalUnitsSold: 50
                }
            });

            const customRes = await request(app).get(
                `/api/sellers/${sellerId}?startDate=2026-06-05&endDate=2026-06-06`
            );
            expect(customRes.status).toBe(200);
            expect(customRes.body.startDate).toBe('2026-06-05');
            expect(customRes.body.endDate).toBe('2026-06-06');
            expect(customRes.body.data.totalUnitsSold).toBe(200);
        });

        it('returns 404 when seller does not exist and 400 on invalid :id or period', async () => {
            const notFound = await request(app).get('/api/sellers/99999');
            expect(notFound.status).toBe(404);
            expect(notFound.body.success).toBe(false);

            for (const url of [
                '/api/sellers/abc',
                '/api/sellers/0',
                `/api/sellers/${seededSellers[0].id}?days=14`,
                `/api/sellers/${seededSellers[0].id}?startDate=2026-06-01`
            ]) {
                const res = await request(app).get(url);
                expect(res.status, `Expected 400 for ${url}`).toBe(400);
            }
        });
    });

    describe('GET /api/sellers/:id/products', () => {
        it('returns minimal product cards with categories, cursor pagination, and NO suggested pricing', async () => {
            const sellerId = seededSellers[0].id;
            const page1 = await request(app).get(
                `/api/sellers/${sellerId}/products?limit=1&sortBy=price_asc&desiredProfitCod=50000`
            );

            expect(page1.status).toBe(200);
            expect(page1.body.success).toBe(true);
            expect(page1.body.sellerId).toBe(sellerId);
            expect(page1.body.pagination).toEqual({
                nextCursor: expect.any(String),
                prevCursor: null,
                hasMore: true,
                limit: 1
            });
            expect(page1.body.data).toHaveLength(1);
            expect(Object.keys(page1.body.data[0]).sort()).toEqual([
                'categories',
                'country',
                'image',
                'name',
                'price',
                'productId',
                'stock'
            ]);
            expect(page1.body.data[0]).toEqual({
                productId: seededProducts[1].id,
                name: 'Crema Contorno Ojos',
                country: 'Chile',
                image: 'https://img.test/8002.jpg',
                price: '$8.990',
                stock: 50,
                categories: ['Belleza']
            });

            const page2 = await request(app).get(
                `/api/sellers/${sellerId}/products?limit=1&sortBy=price_asc&cursor=${encodeURIComponent(page1.body.pagination.nextCursor)}`
            );
            expect(page2.status).toBe(200);
            expect(page2.body.data[0].productId).toBe(seededProducts[0].id);
            expect(page2.body.data[0].image).toBe('https://img.test/8001.jpg');
            expect(page2.body.data[0].categories.sort()).toEqual(['Belleza', 'Cuidado Facial']);
            expect(page2.body.pagination.nextCursor).toBeNull();
            expect(page2.body.pagination.prevCursor).toEqual(expect.any(String));

            const backToPage1 = await request(app).get(
                `/api/sellers/${sellerId}/products?limit=1&sortBy=price_asc&cursor=${encodeURIComponent(page2.body.pagination.prevCursor)}`
            );
            expect(backToPage1.status).toBe(200);
            expect(backToPage1.body.data.map((p) => p.productId)).toEqual([seededProducts[1].id]);
            expect(backToPage1.body.pagination.prevCursor).toBeNull();
        });

        it('returns 400 on invalid :id, sortBy, limit, or cursor', async () => {
            const sellerId = seededSellers[0].id;
            const badUrls = [
                '/api/sellers/abc/products',
                '/api/sellers/0/products',
                `/api/sellers/${sellerId}/products?sortBy=invalid`,
                `/api/sellers/${sellerId}/products?limit=-1`,
                `/api/sellers/${sellerId}/products?cursor=bad`,
                `/api/sellers/${sellerId}/products?cursor=${encodeURIComponent(
                    Buffer.from(JSON.stringify({ value: 'stringVal', id: 1, dir: 'next' })).toString('base64')
                )}`
            ];

            for (const url of badUrls) {
                const res = await request(app).get(url);
                expect(res.status, `Expected 400 for ${url}`).toBe(400);
                expect(res.body.success).toBe(false);
            }
        });
    });
});

import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import { createRepositories } from '@trendfinder/core/infra/repositories/createRepositories.js';
import { createServer } from '../../src/server.js';
import { setupPostgresTestDb, resetPostgresTestDb } from '../helpers/pgTestDb.js';

const FINANCIAL_PARAM_CASES = [
    [
        'shippingCostPrepaid',
        10000,
        {
            suggestedPricePrepaid: '$\u00a075.532',
            unitProfitPrepaid: '$\u00a08.000',
            suggestedPriceCod: '$\u00a073.571',
            unitProfitCod: '$\u00a08.000'
        }
    ],
    [
        'cpaPrepaid',
        12000,
        {
            suggestedPricePrepaid: '$\u00a074.468',
            unitProfitPrepaid: '$\u00a08.000',
            suggestedPriceCod: '$\u00a073.571',
            unitProfitCod: '$\u00a08.000'
        }
    ],
    [
        'desiredProfitPrepaid',
        18000,
        {
            suggestedPricePrepaid: '$\u00a080.851',
            unitProfitPrepaid: '$\u00a018.000',
            suggestedPriceCod: '$\u00a073.571',
            unitProfitCod: '$\u00a08.000'
        }
    ],
    [
        'commissionPctPrepaid',
        0.12,
        {
            suggestedPricePrepaid: '$\u00a075.000',
            unitProfitPrepaid: '$\u00a08.000',
            suggestedPriceCod: '$\u00a073.571',
            unitProfitCod: '$\u00a08.000'
        }
    ],
    [
        'shippingCostCod',
        15000,
        {
            suggestedPricePrepaid: '$\u00a070.213',
            unitProfitPrepaid: '$\u00a08.000',
            suggestedPriceCod: '$\u00a080.571',
            unitProfitCod: '$\u00a08.000'
        }
    ],
    [
        'cpaCod',
        11000,
        {
            suggestedPricePrepaid: '$\u00a070.213',
            unitProfitPrepaid: '$\u00a08.000',
            suggestedPriceCod: '$\u00a083.571',
            unitProfitCod: '$\u00a08.000'
        }
    ],
    [
        'desiredProfitCod',
        22000,
        {
            suggestedPricePrepaid: '$\u00a070.213',
            unitProfitPrepaid: '$\u00a08.000',
            suggestedPriceCod: '$\u00a093.571',
            unitProfitCod: '$\u00a022.000'
        }
    ],
    [
        'deliveryRatePctCod',
        0.5,
        {
            suggestedPricePrepaid: '$\u00a070.213',
            unitProfitPrepaid: '$\u00a08.000',
            suggestedPriceCod: '$\u00a085.000',
            unitProfitCod: '$\u00a08.000'
        }
    ],
    [
        'failedShippingCostCod',
        18000,
        {
            suggestedPricePrepaid: '$\u00a070.213',
            unitProfitPrepaid: '$\u00a08.000',
            suggestedPriceCod: '$\u00a077.857',
            unitProfitCod: '$\u00a08.000'
        }
    ]
];

describe('Products Routes (Integration - Supertest + PostgreSQL 19)', () => {
    let db;
    let app;
    let seededProducts;
    let seededSeller;

    beforeAll(async () => {
        db = await setupPostgresTestDb();
        const repositories = createRepositories(db);
        app = createServer({ repositories, nodeEnv: 'test' });
    });

    beforeEach(async () => {
        await resetPostgresTestDb(db);

        seededSeller = await db.Seller.create({
            dropiId: 2563,
            country: 'Colombia',
            name: 'Distribuidora Glopi',
            storeName: 'glopi.co',
            badge: 'PREMIUM',
            planName: 'SUPPLIER PREMIUM'
        });

        const p1 = await db.Product.create({
            dropiId: 5001,
            name: 'Depiladora Láser IPL',
            country: 'Colombia',
            image: ' https://img.test/5001.jpg , https://img.test/5001-b.jpg ',
            sale_price: 45000,
            url: 'https://dropi.co/5001',
            SellerId: seededSeller.id,
            createdAt: new Date('2026-06-01T10:00:00Z')
        });
        const p2 = await db.Product.create({
            dropiId: 5002,
            name: 'Smartwatch Ultra AMOLED',
            country: 'Chile',
            image: 'https://img.test/5002.jpg',
            sale_price: 18000,
            url: 'https://dropi.cl/5002',
            createdAt: new Date('2026-06-02T10:00:00Z')
        });
        const p3 = await db.Product.create({
            dropiId: 5003,
            name: 'Depiladora Facial Portátil',
            country: 'Colombia',
            image: 'https://img.test/5003.jpg',
            sale_price: 25000,
            url: 'https://dropi.co/5003',
            createdAt: new Date('2026-06-03T10:00:00Z')
        });

        await db.Stock.bulkCreate([
            { ProductId: p1.id, quantity: 100 },
            { ProductId: p2.id, quantity: 30 },
            { ProductId: p3.id, quantity: 60 }
        ]);

        await db.ProductVariation.bulkCreate([
            {
                ProductId: p1.id,
                dropiVariationId: 9101,
                sku: 'DEP-IPL-BLK',
                sale_price: 45000,
                stock: 60,
                attributes: [{ name: 'Color', value: 'Negro' }]
            },
            {
                ProductId: p1.id,
                dropiVariationId: 9102,
                sku: 'DEP-IPL-WHT',
                sale_price: 48000,
                stock: 40,
                attributes: [{ name: 'Color', value: 'Blanco' }]
            },
            {
                ProductId: p2.id,
                dropiVariationId: null,
                sku: 'SW-ULTRA',
                sale_price: 18000,
                stock: 30,
                attributes: []
            },
            {
                ProductId: p3.id,
                dropiVariationId: null,
                sku: 'DEP-FAC',
                sale_price: 25000,
                stock: 60,
                attributes: []
            }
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
        it('returns latest products ordered newest-first with exact minimal fields and primary image', async () => {
            const res = await request(app).get('/api/products/latest?limit=2&country=colombia');

            expect(res.status).toBe(200);
            expect(res.body.success).toBe(true);
            expect(res.body.totalReturned).toBe(2);
            expect(res.body.data.map((p) => p.productId)).toEqual([
                seededProducts[2].id,
                seededProducts[0].id
            ]);

            const [first, second] = res.body.data;
            expect(Object.keys(first).sort()).toEqual([
                'country',
                'image',
                'name',
                'price',
                'productId',
                'stock'
            ]);
            expect(first.stock).toBe(60);
            expect(typeof first.price).toBe('string');
            expect(second.image).toBe('https://img.test/5001.jpg');
        });

        it('returns 400 on invalid country or limit', async () => {
            const badCountry = await request(app).get('/api/products/latest?country=Narnia');
            expect(badCountry.status).toBe(400);

            const badLimit = await request(app).get('/api/products/latest?limit=-2');
            expect(badLimit.status).toBe(400);
        });
    });

    describe('GET /api/products/search', () => {
        it('searches by multi-word tokens with cursor-only pagination (forward & backward), sortBy, minimal fields, and primary image', async () => {
            const page1 = await request(app).get(
                '/api/products/search?q=depiladora&country=colombia&limit=1&sortBy=price_asc'
            );

            expect(page1.status).toBe(200);
            expect(page1.body.success).toBe(true);
            expect(page1.body.query).toBe('depiladora');
            expect(page1.body.pagination).toEqual({
                nextCursor: expect.any(String),
                prevCursor: null,
                hasMore: true,
                limit: 1
            });
            expect(page1.body.data).toHaveLength(1);
            expect(page1.body.data[0].productId).toBe(seededProducts[2].id);
            expect(Object.keys(page1.body.data[0]).sort()).toEqual([
                'country',
                'image',
                'name',
                'price',
                'productId',
                'stock',
                'suggestedPriceCod',
                'suggestedPricePrepaid',
                'unitProfitCod',
                'unitProfitPrepaid'
            ]);

            const page2 = await request(app).get(
                `/api/products/search?q=depiladora&country=colombia&limit=1&sortBy=price_asc&cursor=${encodeURIComponent(page1.body.pagination.nextCursor)}`
            );
            expect(page2.status).toBe(200);
            expect(page2.body.data).toHaveLength(1);
            expect(page2.body.data[0].productId).toBe(seededProducts[0].id);
            expect(page2.body.pagination).toEqual({
                nextCursor: null,
                prevCursor: expect.any(String),
                hasMore: false,
                limit: 1
            });

            const backToPage1 = await request(app).get(
                `/api/products/search?q=depiladora&country=colombia&limit=1&sortBy=price_asc&cursor=${encodeURIComponent(page2.body.pagination.prevCursor)}`
            );
            expect(backToPage1.status).toBe(200);
            expect(backToPage1.body.data.map((item) => item.productId)).toEqual([seededProducts[2].id]);
            expect(backToPage1.body.pagination.prevCursor).toBeNull();
            expect(backToPage1.body.pagination.nextCursor).toEqual(expect.any(String));
        });

        it('supports string cursor pagination on sortBy=name_asc and sortBy=name_desc', async () => {
            const page1 = await request(app).get(
                '/api/products/search?q=depiladora&country=colombia&limit=1&sortBy=name_asc'
            );
            expect(page1.status).toBe(200);
            expect(page1.body.data[0].productId).toBe(seededProducts[2].id);
            expect(page1.body.pagination.hasMore).toBe(true);

            const page2 = await request(app).get(
                `/api/products/search?q=depiladora&country=colombia&limit=1&sortBy=name_asc&cursor=${encodeURIComponent(page1.body.pagination.nextCursor)}`
            );
            expect(page2.status).toBe(200);
            expect(page2.body.data[0].productId).toBe(seededProducts[0].id);
            expect(page2.body.pagination.nextCursor).toBeNull();
            expect(page2.body.pagination.prevCursor).toEqual(expect.any(String));

            const descPage1 = await request(app).get(
                '/api/products/search?q=depiladora&country=colombia&limit=1&sortBy=name_desc'
            );
            expect(descPage1.status).toBe(200);
            expect(descPage1.body.data[0].productId).toBe(seededProducts[0].id);
        });

        it('searches by numeric dropiId and extracts primary image', async () => {
            const res = await request(app).get('/api/products/search?q=5001');
            expect(res.status).toBe(200);
            expect(res.body.pagination).toEqual({
                nextCursor: null,
                prevCursor: null,
                hasMore: false,
                limit: 10
            });
            expect(res.body.data[0].productId).toBe(seededProducts[0].id);
            expect(res.body.data[0].image).toBe('https://img.test/5001.jpg');
        });

        it('recalculates suggested prices when custom financial params are provided', async () => {
            const defaultRes = await request(app).get('/api/products/search?q=5001');
            const customRes = await request(app).get(
                '/api/products/search?q=5001&desiredProfitCod=25000&desiredProfitPrepaid=25000'
            );

            expect(defaultRes.status).toBe(200);
            expect(customRes.status).toBe(200);

            expect(customRes.body.data[0].suggestedPriceCod).not.toBe(
                defaultRes.body.data[0].suggestedPriceCod
            );
            expect(customRes.body.data[0].unitProfitCod).not.toBe(defaultRes.body.data[0].unitProfitCod);
            expect(customRes.body.data[0].suggestedPricePrepaid).not.toBe(
                defaultRes.body.data[0].suggestedPricePrepaid
            );
            expect(customRes.body.data[0].unitProfitPrepaid).not.toBe(
                defaultRes.body.data[0].unitProfitPrepaid
            );
        });

        it.each(FINANCIAL_PARAM_CASES)(
            'recalculates exact formatted prices on GET /api/products/search when %s=%s',
            async (paramKey, paramValue, expectedPricing) => {
                const res = await request(app).get(`/api/products/search?q=5001&${paramKey}=${paramValue}`);
                expect(res.status).toBe(200);
                expect(res.body.data[0]).toMatchObject(expectedPricing);
            }
        );

        it('returns 400 for invalid search params, any ?page= parameter, bad cursor, or invalid financial params', async () => {
            const cases = [
                '/api/products/search',
                '/api/products/search?q=a',
                '/api/products/search?q=%25_%25',
                `/api/products/search?q=${'x'.repeat(101)}`,
                '/api/products/search?q=reloj&page=1',
                '/api/products/search?q=reloj&page=0',
                '/api/products/search?q=reloj&page=',
                '/api/products/search?q=reloj&page=abc',
                '/api/products/search?q=reloj&cursor=bad-cursor',
                `/api/products/search?q=reloj&sortBy=recent&cursor=${encodeURIComponent(
                    Buffer.from(JSON.stringify({ value: 'abc', id: 1, dir: 'next' })).toString('base64')
                )}`,
                '/api/products/search?q=reloj&limit=abc',
                '/api/products/search?q=reloj&sortBy=invalid',
                '/api/products/search?q=reloj&country=Mars',
                '/api/products/search?q=reloj&shippingCostPrepaid=-10',
                '/api/products/search?q=reloj&commissionPctPrepaid=1',
                '/api/products/search?q=reloj&deliveryRatePctCod=0',
                '/api/products/search?q=reloj&cpaCod=12abc'
            ];

            for (const url of cases) {
                const res = await request(app).get(url);
                expect(res.status, `Expected 400 for ${url}`).toBe(400);
                expect(res.body.success).toBe(false);
            }
        });
    });

    describe('GET /api/products/stats/:id', () => {
        it('returns minimal product performance stats, primary image, and salesHistory', async () => {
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
            expect(Object.keys(data).sort()).toEqual([
                'country',
                'dropScore',
                'dropiId',
                'hasLowStock',
                'image',
                'isDeclining',
                'isHighTicket',
                'name',
                'price',
                'productId',
                'salesHistory',
                'salesInfo',
                'seller',
                'stock',
                'suggestedPriceCod',
                'suggestedPricePrepaid',
                'unitProfitCod',
                'unitProfitPrepaid',
                'url',
                'variations'
            ]);
            expect(data.productId).toBe(product.id);
            expect(data.dropiId).toBe(5001);
            expect(data.image).toBe('https://img.test/5001.jpg');
            expect(data.seller).toEqual({
                id: seededSeller.id,
                dropiId: 2563,
                name: 'Distribuidora Glopi',
                storeName: 'glopi.co',
                badge: 'PREMIUM',
                planName: 'SUPPLIER PREMIUM'
            });
            expect(data.variations).toHaveLength(2);
            expect(data.variations[0]).toMatchObject({
                dropiVariationId: 9101,
                sku: 'DEP-IPL-BLK',
                price: '$\u00a045.000',
                stock: 60,
                attributes: [{ name: 'Color', value: 'Negro' }]
            });
            expect(data.variations[1]).toMatchObject({
                dropiVariationId: 9102,
                sku: 'DEP-IPL-WHT',
                price: '$\u00a048.000',
                stock: 40,
                attributes: [{ name: 'Color', value: 'Blanco' }]
            });
            expect(Object.keys(data.salesInfo).sort()).toEqual([
                'isBreakout',
                'maxDailySales',
                'totalQuantitySold',
                'totalRevenue',
                'trendGrowthPercentage'
            ]);
            expect(data.salesInfo).toMatchObject({
                totalQuantitySold: 30,
                maxDailySales: 20,
                isBreakout: false
            });
            expect(Array.isArray(data.salesHistory)).toBe(true);
            expect(data.salesHistory.length).toBeGreaterThan(0);

            const withoutSellerRes = await request(app).get(
                `/api/products/stats/${seededProducts[1].id}?startDate=2026-06-01&endDate=2026-06-10`
            );
            expect(withoutSellerRes.status).toBe(200);
            expect(withoutSellerRes.body.data.seller).toBeNull();
        });

        it('recalculates pricing when custom financial params are provided to stats/:id', async () => {
            const product = seededProducts[0];
            const defaultRes = await request(app).get(
                `/api/products/stats/${product.id}?startDate=2026-06-01&endDate=2026-06-10`
            );
            const customRes = await request(app).get(
                `/api/products/stats/${product.id}?startDate=2026-06-01&endDate=2026-06-10&desiredProfitCod=30000&desiredProfitPrepaid=30000`
            );

            expect(defaultRes.status).toBe(200);
            expect(customRes.status).toBe(200);
            expect(customRes.body.data.suggestedPriceCod).not.toBe(defaultRes.body.data.suggestedPriceCod);
            expect(customRes.body.data.unitProfitCod).not.toBe(defaultRes.body.data.unitProfitCod);
            expect(customRes.body.data.suggestedPricePrepaid).not.toBe(
                defaultRes.body.data.suggestedPricePrepaid
            );
            expect(customRes.body.data.unitProfitPrepaid).not.toBe(defaultRes.body.data.unitProfitPrepaid);
        });

        it.each(FINANCIAL_PARAM_CASES)(
            'recalculates exact formatted prices on GET /api/products/stats/:id when %s=%s',
            async (paramKey, paramValue, expectedPricing) => {
                const product = seededProducts[0];
                const res = await request(app).get(
                    `/api/products/stats/${product.id}?startDate=2026-06-01&endDate=2026-06-10&${paramKey}=${paramValue}`
                );
                expect(res.status).toBe(200);
                expect(res.body.data).toMatchObject(expectedPricing);
            }
        );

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

        it('returns 400 when :id, date range, country, or financial params are invalid', async () => {
            const cases = [
                '/api/products/stats/abc',
                '/api/products/stats/0',
                `/api/products/stats/${seededProducts[0].id}?startDate=2026-06-10&endDate=2026-06-01`,
                `/api/products/stats/${seededProducts[0].id}?country=Unknown`,
                `/api/products/stats/${seededProducts[0].id}?desiredProfitCod=-5`,
                `/api/products/stats/${seededProducts[0].id}?deliveryRatePctCod=1.5`,
                `/api/products/stats/${seededProducts[0].id}?commissionPctPrepaid=abc`
            ];

            for (const url of cases) {
                const res = await request(app).get(url);
                expect(res.status, `Expected 400 for ${url}`).toBe(400);
                expect(res.body.success).toBe(false);
            }
        });
    });
});

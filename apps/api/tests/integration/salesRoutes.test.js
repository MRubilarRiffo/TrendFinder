import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import { createRepositories } from '@trendfinder/core/infra/repositories/createRepositories.js';
import { createServer } from '../../src/server.js';
import { setupPostgresTestDb, resetPostgresTestDb } from '../helpers/pgTestDb.js';

describe('GET /api/sales (Integration - Supertest + PostgreSQL 19)', () => {
    let db;
    let app;

    beforeAll(async () => {
        db = await setupPostgresTestDb();
        const repositories = createRepositories(db);
        app = createServer({ repositories, nodeEnv: 'test' });
    });

    beforeEach(async () => {
        await resetPostgresTestDb(db);
    });

    afterAll(async () => {
        if (db?.sequelize) {
            await db.sequelize.close();
        }
    });

    const seedCatalogWithSnapshotsAndSales = async () => {
        const products = await Promise.all([
            db.Product.create({
                dropiId: 1001,
                name: 'Masajeador Cervical Pro',
                country: 'Colombia',
                image: ' https://img.test/1001.jpg , https://img.test/1001-alt.jpg ',
                sale_price: 45000,
                suggested_price: 89900,
                url: 'https://dropi.co/1001'
            }),
            db.Product.create({
                dropiId: 1002,
                name: 'Smartwatch Ultra Titan',
                country: 'Chile',
                image: 'https://img.test/1002.jpg',
                sale_price: 22000,
                suggested_price: 45000,
                url: 'https://dropi.cl/1002'
            }),
            db.Product.create({
                dropiId: 1003,
                name: 'Lámpara Solar Jardín',
                country: 'Colombia',
                image: 'https://img.test/1003.jpg',
                sale_price: 30000,
                suggested_price: 65000,
                url: 'https://dropi.co/1003'
            })
        ]);

        await db.Stock.bulkCreate([
            { ProductId: products[0].id, quantity: 120 },
            { ProductId: products[1].id, quantity: 15 },
            { ProductId: products[2].id, quantity: 80 }
        ]);

        // Seed SalesSnapshots (only for periodDays = 7 and 30; intentionally empty for 1)
        await db.SalesSnapshot.bulkCreate([
            {
                ProductId: products[0].id,
                periodDays: 7,
                totalQuantitySold: 100,
                totalRevenue: 4500000,
                totalProfit: 2000000,
                performanceRate: 80,
                trendGrowth: 40,
                breakoutScore: 10,
                isBreakout: false,
                dailySales: [10, 12, 15, 14, 16, 15, 18],
                calculatedAt: new Date('2026-06-10T00:00:00Z')
            },
            {
                ProductId: products[1].id,
                periodDays: 7,
                totalQuantitySold: 50,
                totalRevenue: 1100000,
                totalProfit: 600000,
                performanceRate: 60,
                trendGrowth: 120,
                breakoutScore: 85,
                isBreakout: true,
                dailySales: [0, 0, 0, 5, 10, 15, 20],
                calculatedAt: new Date('2026-06-10T00:00:00Z')
            },
            {
                ProductId: products[2].id,
                periodDays: 7,
                totalQuantitySold: 75,
                totalRevenue: 2250000,
                totalProfit: 1200000,
                performanceRate: 70,
                trendGrowth: 25,
                breakoutScore: 20,
                isBreakout: false,
                dailySales: [8, 9, 10, 11, 12, 12, 13],
                calculatedAt: new Date('2026-06-10T00:00:00Z')
            },
            {
                ProductId: products[0].id,
                periodDays: 30,
                totalQuantitySold: 400,
                totalRevenue: 18000000,
                totalProfit: 8000000,
                performanceRate: 82,
                trendGrowth: 35,
                breakoutScore: 0,
                isBreakout: false,
                dailySales: [12, 14, 16],
                calculatedAt: new Date('2026-06-10T00:00:00Z')
            }
        ]);

        // Seed ProductSales with DIFFERENT quantities to verify zero silent fallback
        await db.ProductSale.bulkCreate([
            {
                ProductId: products[1].id,
                quantitySold: 999,
                saleDate: new Date('2026-06-09T12:00:00Z')
            },
            {
                ProductId: products[2].id,
                quantitySold: 5,
                saleDate: new Date('2026-06-08T12:00:00Z')
            }
        ]);

        return products;
    };

    it('reads standard period (days=7) strictly from SalesSnapshots with exact minimal presenter fields and primary image', async () => {
        const products = await seedCatalogWithSnapshotsAndSales();

        const res = await request(app).get('/api/sales?days=7&sortBy=profit');

        expect(res.status).toBe(200);
        expect(res.body.success).toBe(true);
        expect(res.body.source).toBe('snapshot');
        expect(res.body.periodDays).toBe(7);
        expect(res.body.data).toHaveLength(3);

        // Ordered by totalProfit DESC: prod[0] (2M), prod[2] (1.2M), prod[1] (600k)
        expect(res.body.data.map((d) => d.productId)).toEqual([
            products[0].id,
            products[2].id,
            products[1].id
        ]);

        const first = res.body.data[0];
        expect(Object.keys(first).sort()).toEqual([
            'breakoutScore',
            'calculatedAt',
            'country',
            'dailySales',
            'dropScore',
            'hasLowStock',
            'image',
            'isBreakout',
            'isDeclining',
            'isHighTicket',
            'name',
            'performanceRate',
            'price',
            'productId',
            'suggestedPriceCod',
            'suggestedPricePrepaid',
            'totalProfit',
            'totalQuantitySold',
            'totalRevenue',
            'trendGrowth',
            'unitProfitCod',
            'unitProfitPrepaid',
            'url'
        ]);
        expect(first.image).toBe('https://img.test/1001.jpg');
        expect(first.totalQuantitySold).toBe(100);
        expect(first.performanceRate).toBe(80);
        expect(first.trendGrowth).toBe(40);
        expect(first.breakoutScore).toBe(10);
        expect(first.isHighTicket).toBe(false);
        expect(first.hasLowStock).toBe(false);
        expect(first.isDeclining).toBe(false);
        expect(first.isBreakout).toBe(false);
    });

    it('enforces zero silent fallback: empty SalesSnapshot (days=1) returns [] even when ProductSales exist', async () => {
        await seedCatalogWithSnapshotsAndSales();

        const res = await request(app).get('/api/sales?days=1');

        expect(res.status).toBe(200);
        expect(res.body.success).toBe(true);
        expect(res.body.source).toBe('snapshot');
        expect(res.body.periodDays).toBe(1);
        expect(res.body.data).toEqual([]);
        expect(res.body.pagination).toEqual({ prevCursor: null, nextCursor: null });
    });

    it('reads custom date range (startDate+endDate) strictly from ProductSales', async () => {
        const products = await seedCatalogWithSnapshotsAndSales();

        const res = await request(app).get('/api/sales?startDate=2026-06-08&endDate=2026-06-09&sortBy=sales');

        expect(res.status).toBe(200);
        expect(res.body.success).toBe(true);
        expect(res.body.source).toBe('product_sale');
        expect(res.body.startDate).toBe('2026-06-08');
        expect(res.body.endDate).toBe('2026-06-09');
        expect(res.body.data).toHaveLength(2);
        expect(res.body.data[0].productId).toBe(products[1].id);
        expect(res.body.data[0].totalQuantitySold).toBe(999);
        expect(res.body.data[1].productId).toBe(products[2].id);
        expect(res.body.data[1].totalQuantitySold).toBe(5);
    });

    it('recalculates suggested prices in both snapshot and custom range modes when financial params are provided', async () => {
        await seedCatalogWithSnapshotsAndSales();

        const defaultSnap = await request(app).get('/api/sales?days=7&sortBy=profit');
        const customSnap = await request(app).get(
            '/api/sales?days=7&sortBy=profit&desiredProfitCod=22000&desiredProfitPrepaid=22000'
        );

        expect(customSnap.status).toBe(200);
        expect(customSnap.body.data[0].suggestedPriceCod).not.toBe(
            defaultSnap.body.data[0].suggestedPriceCod
        );
        expect(customSnap.body.data[0].unitProfitCod).not.toBe(defaultSnap.body.data[0].unitProfitCod);
        expect(customSnap.body.data[0].suggestedPricePrepaid).not.toBe(
            defaultSnap.body.data[0].suggestedPricePrepaid
        );

        const defaultCustomRange = await request(app).get(
            '/api/sales?startDate=2026-06-08&endDate=2026-06-09&sortBy=sales'
        );
        const customRangeWithParams = await request(app).get(
            '/api/sales?startDate=2026-06-08&endDate=2026-06-09&sortBy=sales&desiredProfitCod=22000&desiredProfitPrepaid=22000'
        );

        expect(customRangeWithParams.status).toBe(200);
        expect(customRangeWithParams.body.data[0].suggestedPriceCod).not.toBe(
            defaultCustomRange.body.data[0].suggestedPriceCod
        );
        expect(customRangeWithParams.body.data[0].unitProfitPrepaid).not.toBe(
            defaultCustomRange.body.data[0].unitProfitPrepaid
        );
    });

    it.each([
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
    ])(
        'recalculates exact formatted prices on GET /api/sales when %s=%s',
        async (paramKey, paramValue, expectedPricing) => {
            await seedCatalogWithSnapshotsAndSales();

            const res = await request(app).get(`/api/sales?days=7&sortBy=profit&${paramKey}=${paramValue}`);
            expect(res.status).toBe(200);
            expect(res.body.data[0]).toMatchObject(expectedPricing);
        }
    );

    it('filters by normalized country and supports sortBy=breakout / trend / revenue', async () => {
        const products = await seedCatalogWithSnapshotsAndSales();

        const byCountry = await request(app).get('/api/sales?days=7&country=chile');
        expect(byCountry.status).toBe(200);
        expect(byCountry.body.data).toHaveLength(1);
        expect(byCountry.body.data[0].country).toBe('Chile');
        expect(byCountry.body.data[0].isBreakout).toBe(true);
        expect(byCountry.body.data[0].hasLowStock).toBe(true);
        expect(byCountry.body.data[0].isHighTicket).toBe(true);

        const byBreakout = await request(app).get('/api/sales?days=7&sortBy=breakout');
        expect(byBreakout.status).toBe(200);
        expect(byBreakout.body.data[0].productId).toBe(products[1].id);
    });

    it('supports Base64 cursor pagination forward and backward', async () => {
        const products = await seedCatalogWithSnapshotsAndSales();

        // Page 1 (limit 2): [products[0], products[2]]
        const page1 = await request(app).get('/api/sales?days=7&limit=2&sortBy=profit');
        expect(page1.status).toBe(200);
        expect(page1.body.data.map((d) => d.productId)).toEqual([products[0].id, products[2].id]);
        expect(page1.body.pagination.prevCursor).toBeNull();
        expect(page1.body.pagination.nextCursor).toEqual(expect.any(String));

        // Page 2 (nextCursor): [products[1]]
        const page2 = await request(app).get(
            `/api/sales?days=7&limit=2&sortBy=profit&cursor=${encodeURIComponent(page1.body.pagination.nextCursor)}`
        );
        expect(page2.status).toBe(200);
        expect(page2.body.data.map((d) => d.productId)).toEqual([products[1].id]);
        expect(page2.body.pagination.nextCursor).toBeNull();
        expect(page2.body.pagination.prevCursor).toEqual(expect.any(String));

        // Back to Page 1 (prevCursor)
        const backToPage1 = await request(app).get(
            `/api/sales?days=7&limit=2&sortBy=profit&cursor=${encodeURIComponent(page2.body.pagination.prevCursor)}`
        );
        expect(backToPage1.status).toBe(200);
        expect(backToPage1.body.data.map((d) => d.productId)).toEqual([products[0].id, products[2].id]);
        expect(backToPage1.body.pagination.prevCursor).toBeNull();
        expect(backToPage1.body.pagination.nextCursor).toEqual(expect.any(String));
    });

    it('returns 400 ValidationError for invalid days, sortBy, country, limit, cursor, date ranges, or financial params', async () => {
        const cases = [
            '/api/sales?days=15',
            '/api/sales?days=abc',
            '/api/sales?sortBy=invalid',
            '/api/sales?country=Brasil',
            '/api/sales?limit=0',
            '/api/sales?limit=abc',
            '/api/sales?cursor=not-a-valid-cursor',
            '/api/sales?startDate=2026-06-01',
            '/api/sales?endDate=2026-06-10',
            '/api/sales?startDate=2026-06-10&endDate=2026-06-01',
            '/api/sales?startDate=2026-02-30&endDate=2026-03-01',
            '/api/sales?days=7&shippingCostCod=-1',
            '/api/sales?days=7&cpaPrepaid=10px',
            '/api/sales?days=7&commissionPctPrepaid=1',
            '/api/sales?days=7&deliveryRatePctCod=0'
        ];

        for (const url of cases) {
            const res = await request(app).get(url);
            expect(res.status, `Expected 400 for ${url}`).toBe(400);
            expect(res.body.success).toBe(false);
            expect(typeof res.body.error).toBe('string');
        }
    });
});

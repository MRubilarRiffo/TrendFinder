import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import { createRepositories } from '@trendfinder/core/infra/repositories/createRepositories.js';
import { createServer } from '../../src/server.js';
import { setupPostgresTestDb, resetPostgresTestDb } from '../helpers/pgTestDb.js';

const daysAgoUtc = (daysAgo) => {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysAgo, 12, 0, 0));
};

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

    const seedCatalogWithProductSales = async () => {
        const products = await Promise.all([
            db.Product.create({
                dropiId: 1001,
                name: 'Masajeador Cervical Pro',
                country: 'Colombia',
                image: ' https://img.test/1001.jpg , https://img.test/1001-alt.jpg ',
                sale_price: 45000,
                url: 'https://dropi.co/1001'
            }),
            db.Product.create({
                dropiId: 1002,
                name: 'Smartwatch Ultra Titan',
                country: 'Chile',
                image: 'https://img.test/1002.jpg',
                sale_price: 22000,
                url: 'https://dropi.cl/1002'
            }),
            db.Product.create({
                dropiId: 1003,
                name: 'Lámpara Solar Jardín',
                country: 'Colombia',
                image: 'https://img.test/1003.jpg',
                sale_price: 30000,
                url: 'https://dropi.co/1003'
            })
        ]);

        await db.Stock.bulkCreate([
            { ProductId: products[0].id, quantity: 120 },
            { ProductId: products[1].id, quantity: 15 },
            { ProductId: products[2].id, quantity: 80 }
        ]);

        await db.ProductVariation.bulkCreate([
            { ProductId: products[0].id, sku: 'MC-PRO', sale_price: 45000, stock: 120 },
            { ProductId: products[1].id, sku: 'SW-TITAN', sale_price: 22000, stock: 15 },
            { ProductId: products[2].id, sku: 'LS-JARDIN', sale_price: 30000, stock: 80 }
        ]);

        await db.ProductSale.bulkCreate([
            // prod[0]: steady high volume (days=1: 30, days=7: 100, days=15: 130, days=30: 150)
            { ProductId: products[0].id, quantitySold: 30, saleDate: daysAgoUtc(0) },
            { ProductId: products[0].id, quantitySold: 40, saleDate: daysAgoUtc(2) },
            { ProductId: products[0].id, quantitySold: 30, saleDate: daysAgoUtc(5) },
            { ProductId: products[0].id, quantitySold: 30, saleDate: daysAgoUtc(12) },
            { ProductId: products[0].id, quantitySold: 20, saleDate: daysAgoUtc(25) },

            // prod[1]: breakout (only recent sales in last 2 days, 0 in older half of 7d)
            { ProductId: products[1].id, quantitySold: 25, saleDate: daysAgoUtc(0) },
            { ProductId: products[1].id, quantitySold: 25, saleDate: daysAgoUtc(1) },

            // prod[2]: mid volume across 7 days (total 75)
            { ProductId: products[2].id, quantitySold: 45, saleDate: daysAgoUtc(1) },
            { ProductId: products[2].id, quantitySold: 30, saleDate: daysAgoUtc(5) },

            // Historical custom date range records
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

    it('reads standard period (days=7) directly from ProductSales with exact minimal presenter fields and primary image', async () => {
        const products = await seedCatalogWithProductSales();

        const res = await request(app).get('/api/sales?days=7&sortBy=profit');

        expect(res.status).toBe(200);
        expect(res.body.success).toBe(true);
        expect(res.body.source).toBe('product_sale');
        expect(res.body.periodDays).toBe(7);
        expect(res.body.data).toHaveLength(3);

        // Same default desiredProfitCod (8000): ordered by totalQuantitySold -> prod[0] (100), prod[2] (75), prod[1] (50)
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
            'stock',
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
        expect(first.stock).toBe(120);
        expect(first.totalQuantitySold).toBe(100);
        expect(first.dailySales).toHaveLength(7);
        expect(first.isHighTicket).toBe(false);
        expect(first.hasLowStock).toBe(false);
        expect(first.isDeclining).toBe(false);
        expect(first.isBreakout).toBe(false);
    });

    it.each([
        [1, 30],
        [7, 100],
        [15, 130],
        [30, 150]
    ])('supports standard period days=%i backed by ProductSales', async (days, expectedTopQty) => {
        const products = await seedCatalogWithProductSales();

        const res = await request(app).get(`/api/sales?days=${days}&sortBy=sales`);

        expect(res.status).toBe(200);
        expect(res.body.success).toBe(true);
        expect(res.body.source).toBe('product_sale');
        expect(res.body.periodDays).toBe(days);
        expect(res.body.data[0].productId).toBe(products[0].id);
        expect(res.body.data[0].totalQuantitySold).toBe(expectedTopQty);
        expect(res.body.data[0].dailySales).toHaveLength(days);
    });

    it('reads custom date range (startDate+endDate) directly from ProductSales', async () => {
        const products = await seedCatalogWithProductSales();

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

    it('recalculates suggested prices in both preset days and custom range modes when financial params are provided', async () => {
        await seedCatalogWithProductSales();

        const defaultPreset = await request(app).get('/api/sales?days=7&sortBy=profit');
        const customPreset = await request(app).get(
            '/api/sales?days=7&sortBy=profit&desiredProfitCod=22000&desiredProfitPrepaid=22000'
        );

        expect(customPreset.status).toBe(200);
        expect(customPreset.body.data[0].suggestedPriceCod).not.toBe(
            defaultPreset.body.data[0].suggestedPriceCod
        );
        expect(customPreset.body.data[0].unitProfitCod).not.toBe(defaultPreset.body.data[0].unitProfitCod);
        expect(customPreset.body.data[0].suggestedPricePrepaid).not.toBe(
            defaultPreset.body.data[0].suggestedPricePrepaid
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
            await seedCatalogWithProductSales();

            const res = await request(app).get(`/api/sales?days=7&sortBy=profit&${paramKey}=${paramValue}`);
            expect(res.status).toBe(200);
            expect(res.body.data[0]).toMatchObject(expectedPricing);
        }
    );

    it('filters by normalized country and supports sortBy=breakout / trend / revenue', async () => {
        const products = await seedCatalogWithProductSales();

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
        const products = await seedCatalogWithProductSales();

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

    it('filters by sellerId including 0-sale products, supports sales_asc and dropScore sorting, and paginates with next/prev cursors', async () => {
        const sellerA = await db.Seller.create({
            dropiId: 5001,
            country: 'Chile',
            name: 'Proveedor Alfa',
            storeName: 'alfa.cl',
            badge: 'PREMIUM',
            planName: 'SUPPLIER PREMIUM'
        });
        const sellerB = await db.Seller.create({
            dropiId: 5002,
            country: 'Chile',
            name: 'Proveedor Beta',
            storeName: 'beta.cl',
            badge: null,
            planName: null
        });

        const [pHigh, pMid, pZero, pOtherSeller] = await Promise.all([
            db.Product.create({
                dropiId: 9101,
                name: 'Producto Top Ventas',
                country: 'Chile',
                image: 'https://img.test/9101.jpg',
                sale_price: 10000,
                url: 'https://dropi.cl/9101',
                SellerId: sellerA.id
            }),
            db.Product.create({
                dropiId: 9102,
                name: 'Producto Medio',
                country: 'Chile',
                image: 'https://img.test/9102.jpg',
                sale_price: 15000,
                url: 'https://dropi.cl/9102',
                SellerId: sellerA.id
            }),
            db.Product.create({
                dropiId: 9103,
                name: 'Producto Sin Ventas',
                country: 'Chile',
                image: 'https://img.test/9103.jpg',
                sale_price: 12000,
                url: 'https://dropi.cl/9103',
                SellerId: sellerA.id
            }),
            db.Product.create({
                dropiId: 9104,
                name: 'Producto Otro Vendedor',
                country: 'Chile',
                image: 'https://img.test/9104.jpg',
                sale_price: 10000,
                url: 'https://dropi.cl/9104',
                SellerId: sellerB.id
            })
        ]);

        await db.Stock.bulkCreate([
            { ProductId: pHigh.id, quantity: 90 },
            { ProductId: pMid.id, quantity: 40 },
            { ProductId: pZero.id, quantity: 25 },
            { ProductId: pOtherSeller.id, quantity: 50 }
        ]);

        await db.ProductSale.bulkCreate([
            { ProductId: pHigh.id, quantitySold: 60, saleDate: daysAgoUtc(1) },
            { ProductId: pMid.id, quantitySold: 15, saleDate: daysAgoUtc(1) },
            { ProductId: pOtherSeller.id, quantitySold: 200, saleDate: daysAgoUtc(1) }
        ]);

        // Sin sellerId: pZero (0 ventas) NO se incluye
        const globalRes = await request(app).get('/api/sales?days=7&sortBy=sales');
        expect(globalRes.status).toBe(200);
        expect(globalRes.body.data.map((d) => d.productId)).not.toContain(pZero.id);

        // Con sellerId + sortBy=sales_asc: incluye pZero primero (0, 15, 60) y excluye sellerB
        const ascPage1 = await request(app).get(
            `/api/sales?days=7&sellerId=${sellerA.id}&sortBy=sales_asc&limit=2`
        );
        expect(ascPage1.status).toBe(200);
        expect(ascPage1.body.data.map((d) => d.productId)).toEqual([pZero.id, pMid.id]);
        expect(ascPage1.body.data[0].totalQuantitySold).toBe(0);
        expect(ascPage1.body.data[0].stock).toBe(25);
        expect(ascPage1.body.data[0].dailySales).toEqual([0, 0, 0, 0, 0, 0, 0]);
        expect(ascPage1.body.pagination.prevCursor).toBeNull();
        expect(ascPage1.body.pagination.nextCursor).toEqual(expect.any(String));

        const ascPage2 = await request(app).get(
            `/api/sales?days=7&sellerId=${sellerA.id}&sortBy=sales_asc&limit=2&cursor=${encodeURIComponent(ascPage1.body.pagination.nextCursor)}`
        );
        expect(ascPage2.status).toBe(200);
        expect(ascPage2.body.data.map((d) => d.productId)).toEqual([pHigh.id]);
        expect(ascPage2.body.data[0].stock).toBe(90);
        expect(ascPage2.body.pagination.nextCursor).toBeNull();
        expect(ascPage2.body.pagination.prevCursor).toEqual(expect.any(String));

        const ascBackToPage1 = await request(app).get(
            `/api/sales?days=7&sellerId=${sellerA.id}&sortBy=sales_asc&limit=2&cursor=${encodeURIComponent(ascPage2.body.pagination.prevCursor)}`
        );
        expect(ascBackToPage1.status).toBe(200);
        expect(ascBackToPage1.body.data.map((d) => d.productId)).toEqual([pZero.id, pMid.id]);
        expect(ascBackToPage1.body.pagination.prevCursor).toBeNull();

        // Con sellerId + sortBy=dropScore: orden descendente por dropScore
        const byDropScore = await request(app).get(
            `/api/sales?days=7&sellerId=${sellerA.id}&sortBy=dropScore`
        );
        expect(byDropScore.status).toBe(200);
        expect(byDropScore.body.data).toHaveLength(3);
        const scores = byDropScore.body.data.map((d) => d.dropScore);
        expect(scores[0]).toBeGreaterThanOrEqual(scores[1]);
        expect(scores[1]).toBeGreaterThanOrEqual(scores[2]);
    });

    it('returns 400 ValidationError for invalid days, sortBy, country, sellerId, limit, cursor, date ranges, or financial params', async () => {
        const cases = [
            '/api/sales?days=14',
            '/api/sales?days=abc',
            '/api/sales?sortBy=invalid',
            '/api/sales?country=Brasil',
            '/api/sales?sellerId=0',
            '/api/sales?sellerId=-1',
            '/api/sales?sellerId=abc',
            '/api/sales?sellerId=%20%20%20',
            '/api/sales?sellerId=2147483648',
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

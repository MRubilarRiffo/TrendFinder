import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import { createRepositories } from '../../src/infra/repositories/createRepositories.js';
import { extractSearchTokens } from '../../src/infra/repositories/ProductSearchRepository.js';
import { setupPostgresTestDb, resetPostgresTestDb } from '../helpers/pgTestDb.js';

describe('Sequelize Repositories (Integration - PostgreSQL 19)', () => {
    let db;
    let repos;

    beforeAll(async () => {
        db = await setupPostgresTestDb();
        repos = createRepositories(db);
    });

    beforeEach(async () => {
        await resetPostgresTestDb(db);
    });

    afterAll(async () => {
        if (db?.sequelize) {
            await db.sequelize.close();
        }
    });

    it('SalesRepository executes aggregated date-range and UTC daily queries on PostgreSQL 19', async () => {
        const p = await db.Product.create({
            dropiId: 201,
            name: 'Reloj',
            country: 'Chile',
            sale_price: 20000,
            image: ' https://cdn.test/reloj1.jpg , https://cdn.test/reloj2.jpg ',
            url: 'https://dropi.cl/201'
        });
        await db.Stock.create({ ProductId: p.id, quantity: 30 });

        await db.ProductSale.bulkCreate([
            { ProductId: p.id, quantitySold: 3, saleDate: new Date('2026-06-05T10:00:00Z') },
            { ProductId: p.id, quantitySold: 2, saleDate: new Date('2026-06-09T10:00:00Z') }
        ]);

        const startDate = new Date('2026-06-03T00:00:00Z');
        const endDate = new Date('2026-06-10T23:59:59.999Z');
        const midDate = new Date('2026-06-07T00:00:00Z');

        const agg = await repos.salesRepository.aggregateSalesByDateRange({
            startDate,
            endDate,
            midDate,
            country: 'Chile'
        });
        expect(agg).toHaveLength(1);
        expect(Number(agg[0].totalQuantitySold)).toBe(5);
        expect(Number(agg[0].oldSales)).toBe(3);
        expect(Number(agg[0].recentSales)).toBe(2);
        expect(agg[0].Product.image).toBe('https://cdn.test/reloj1.jpg');
        expect(agg[0].Product.Stock.quantity).toBe(30);

        const daily = await repos.salesRepository.findDailySalesForPeriod({
            startDate,
            endDate,
            productIds: [p.id]
        });
        expect(daily).toHaveLength(2);
        expect(daily.map((d) => ({ day: d.saleDay, qty: Number(d.dailyQty) }))).toEqual([
            { day: '2026-06-05', qty: 3 },
            { day: '2026-06-09', qty: 2 }
        ]);
    });

    it('ProductPerformanceRepository, ProductCatalogueRepository, and ProductSearchRepository query accurately with variations', async () => {
        const p1 = await db.Product.create({
            dropiId: 301,
            name: 'Cepillo Térmico Pro',
            country: 'Colombia',
            sale_price: 25000
        });
        await db.Stock.create({ ProductId: p1.id, quantity: 15 });
        await db.ProductVariation.create({
            ProductId: p1.id,
            dropiVariationId: 3011,
            sku: 'CEP-1',
            sale_price: 25000,
            stock: 15,
            attributes: [{ name: 'Color', value: 'Negro' }]
        });
        await db.ProductSale.create({
            ProductId: p1.id,
            quantitySold: 4,
            saleDate: new Date('2026-06-08T12:00:00Z')
        });

        const p2 = await db.Product.create({
            dropiId: 302,
            name: 'Lámpara LED',
            country: 'Chile',
            sale_price: 12000
        });
        await db.Stock.create({ ProductId: p2.id, quantity: 40 });

        const perf = await repos.productPerformanceRepository.findProductPerformance(
            p1.id,
            new Date('2026-06-01T00:00:00Z'),
            new Date('2026-06-10T23:59:59Z'),
            'Colombia'
        );
        expect(perf).toHaveLength(1);
        expect(perf[0].ProductSales).toHaveLength(1);
        expect(perf[0].ProductVariations).toHaveLength(1);
        expect(perf[0].ProductVariations[0].sku).toBe('CEP-1');

        const latest = await repos.productCatalogueRepository.findLatestProducts({
            limit: 10,
            country: 'Chile'
        });
        expect(latest).toHaveLength(1);
        expect(latest[0].name).toBe('Lámpara LED');
        expect(latest[0].get('dropiId')).toBeUndefined();
        expect(latest[0].get('url')).toBeUndefined();

        expect(extractSearchTokens('50%_off\\test')).toEqual(['50', 'off', 'test']);

        const searchByName = await repos.productSearchRepository.searchProducts({
            searchTerm: 'cepillo pro',
            country: 'Colombia',
            limit: 10,
            page: 1,
            sortBy: 'price_asc'
        });
        expect(searchByName.totalMatches).toBe(1);
        expect(searchByName.products[0].id).toBe(p1.id);
        expect(searchByName.products[0].get('dropiId')).toBeUndefined();

        const searchByDropiId = await repos.productSearchRepository.searchProducts({
            searchTerm: '302',
            limit: 10,
            page: 1
        });
        expect(searchByDropiId.totalMatches).toBe(1);
        expect(searchByDropiId.products[0].id).toBe(p2.id);
    });

    it('projects only primary image (first comma-separated trimmed value or null) across read repositories', async () => {
        const pMulti = await db.Product.create({
            dropiId: 401,
            name: 'Producto Multi Imagen',
            country: 'Colombia',
            image: ' https://cdn.test/first.jpg , https://cdn.test/second.jpg ',
            sale_price: 15000,
            url: 'https://dropi.co/401'
        });
        await db.Stock.create({ ProductId: pMulti.id, quantity: 20 });
        await db.ProductSale.create({
            ProductId: pMulti.id,
            quantitySold: 3,
            saleDate: new Date('2026-06-08T12:00:00Z')
        });

        const pBlank = await db.Product.create({
            dropiId: 402,
            name: 'Producto Sin Imagen',
            country: 'Colombia',
            image: '   , https://cdn.test/ignored.jpg',
            sale_price: 10000
        });
        await db.Stock.create({ ProductId: pBlank.id, quantity: 5 });

        const latest = await repos.productCatalogueRepository.findLatestProducts({
            limit: 10,
            country: 'Colombia'
        });
        expect(latest.find((p) => p.id === pMulti.id).image).toBe('https://cdn.test/first.jpg');
        expect(latest.find((p) => p.id === pBlank.id).image).toBeNull();

        const searched = await repos.productSearchRepository.searchProducts({
            searchTerm: 'Producto',
            country: 'Colombia',
            limit: 10,
            page: 1
        });
        expect(searched.products.find((p) => p.id === pMulti.id).image).toBe('https://cdn.test/first.jpg');
        expect(searched.products.find((p) => p.id === pBlank.id).image).toBeNull();

        const perf = await repos.productPerformanceRepository.findProductPerformance(
            pMulti.id,
            new Date('2026-06-01T00:00:00Z'),
            new Date('2026-06-10T23:59:59Z'),
            'Colombia'
        );
        expect(perf[0].image).toBe('https://cdn.test/first.jpg');
        expect(perf[0].dropiId).toBe(401);

        const aggRes = await repos.salesRepository.aggregateSalesByDateRange({
            startDate: new Date('2026-06-01T00:00:00Z'),
            endDate: new Date('2026-06-10T23:59:59Z'),
            midDate: new Date('2026-06-05T12:00:00Z'),
            country: 'Colombia'
        });
        expect(aggRes[0].Product.image).toBe('https://cdn.test/first.jpg');
    });

    it('InventoryRepository & WorkerRunRepository persist products, variations, stocks, categories, and batched updates', async () => {
        const categories = await repos.inventoryRepository.ensureCategoriesByNames(['Tecnología', 'Audio']);
        expect(categories).toHaveLength(2);
        const catIds = categories.map((c) => c.id);

        const created = await repos.inventoryRepository.createProductsWithDetails([
            {
                dropiId: 901,
                name: 'Audífonos ANC',
                stock: 45,
                image: 'img.jpg',
                sale_price: 30000,
                url: 'https://dropi.cl/901',
                country: 'Chile',
                variations: [
                    {
                        dropiVariationId: 9011,
                        sku: 'ANC-BLK',
                        sale_price: 30000,
                        stock: 45,
                        attributes: [{ name: 'Color', value: 'Negro' }]
                    }
                ],
                matchedCategoryIds: [catIds[0]]
            }
        ]);
        expect(created).toHaveLength(1);

        const foundProducts = await repos.inventoryRepository.findProductsByDropiIds([901], 'Chile');
        expect(foundProducts).toHaveLength(1);

        const loaded = await repos.inventoryRepository.findExistingProductsForSync([foundProducts[0].id]);
        expect(loaded).toHaveLength(1);
        expect(loaded[0].Stock.quantity).toBe(45);
        expect(loaded[0].ProductVariations).toHaveLength(1);
        expect(loaded[0].Categories).toHaveLength(1);

        await repos.inventoryRepository.applyExistingProductUpdates({
            productUpdates: [
                {
                    id: loaded[0].id,
                    dropiId: 901,
                    country: 'Chile',
                    name: 'Audífonos ANC V2',
                    image: 'img2.jpg',
                    sale_price: 28000,
                    url: 'https://dropi.cl/901-v2'
                }
            ],
            stockUpdates: [{ id: loaded[0].Stock.id, ProductId: loaded[0].id, quantity: 40 }],
            variationReplacements: [
                {
                    productId: loaded[0].id,
                    variations: [
                        {
                            dropiVariationId: 9011,
                            sku: 'ANC-BLK',
                            sale_price: 28000,
                            stock: 40,
                            attributes: [{ name: 'Color', value: 'Negro' }]
                        }
                    ]
                }
            ],
            categoryReplacements: [{ productId: loaded[0].id, categoryIds: catIds }],
            salesToCreate: [
                { ProductId: loaded[0].id, quantitySold: 5, saleDate: new Date('2026-06-10T10:00:00Z') }
            ]
        });

        const reloaded = await repos.inventoryRepository.findExistingProductsForSync([loaded[0].id]);
        expect(reloaded[0].name).toBe('Audífonos ANC V2');
        expect(Number(reloaded[0].sale_price)).toBe(28000);
        expect(reloaded[0].Stock.quantity).toBe(40);
        expect(reloaded[0].Categories).toHaveLength(2);
        expect(await db.ProductSale.count({ where: { ProductId: loaded[0].id } })).toBe(1);

        const run1 = await repos.workerRunRepository.startRun('scraper');
        expect(run1.status).toBe('running');
        const finishedTime = new Date('2026-06-09T10:00:00Z');
        await repos.workerRunRepository.finishRun(run1.id, finishedTime);

        const run2 = await repos.workerRunRepository.startRun('scraper');
        await repos.workerRunRepository.failRun(run2.id, 'Network timeout', new Date('2026-06-10T10:00:00Z'));

        const lastFinished = await repos.workerRunRepository.getLastFinishedRun('scraper');
        expect(lastFinished.id).toBe(run1.id);
        expect(new Date(lastFinished.finishedAt).toISOString()).toBe('2026-06-09T10:00:00.000Z');
    });
});

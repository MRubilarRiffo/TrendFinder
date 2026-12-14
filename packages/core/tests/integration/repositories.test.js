import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import { createRepositories } from '../../src/infra/repositories/createRepositories.js';
import { extractSearchTokens } from '../../src/infra/repositories/sqlSearch.js';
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

    it('ProductPerformanceRepository, ProductCatalogueRepository, and ProductSearchRepository query accurately with variations and keyset cursor', async () => {
        const seller = await db.Seller.create({
            dropiId: 2563,
            country: 'Colombia',
            name: 'Proveedor Uno',
            storeName: 'uno.co',
            badge: 'PREMIUM',
            planName: 'SUPPLIER PREMIUM'
        });

        const p1 = await db.Product.create({
            dropiId: 301,
            name: 'Cepillo Térmico Pro',
            country: 'Colombia',
            sale_price: 25000,
            SellerId: seller.id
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

        const p3 = await db.Product.create({
            dropiId: 303,
            name: 'Cepillo Alisador Mini',
            country: 'Colombia',
            sale_price: 18000
        });
        await db.Stock.create({ ProductId: p3.id, quantity: 22 });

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
        expect(perf[0].Seller.id).toBe(seller.id);
        expect(perf[0].Seller.storeName).toBe('uno.co');

        const latest = await repos.productCatalogueRepository.findLatestProducts({
            limit: 10,
            country: 'Chile'
        });
        expect(latest).toHaveLength(1);
        expect(latest[0].name).toBe('Lámpara LED');
        expect(latest[0].get('dropiId')).toBeUndefined();
        expect(latest[0].get('url')).toBeUndefined();

        expect(extractSearchTokens('50%_off\\test')).toEqual(['50', 'off', 'test']);

        const searchPage1 = await repos.productSearchRepository.searchProducts({
            searchTerm: 'cepillo',
            country: 'Colombia',
            limit: 1,
            sortBy: 'price_asc'
        });
        expect(searchPage1.hasMore).toBe(true);
        expect(searchPage1.isPrev).toBe(false);
        expect(searchPage1.products).toHaveLength(1);
        expect(searchPage1.products[0].id).toBe(p3.id);
        expect(searchPage1.products[0].get('dropiId')).toBeUndefined();
        expect(searchPage1.totalMatches).toBeUndefined();

        const searchPage2 = await repos.productSearchRepository.searchProducts({
            searchTerm: 'cepillo',
            country: 'Colombia',
            limit: 1,
            cursor: {
                value: Number(searchPage1.products[0].sale_price),
                id: searchPage1.products[0].id,
                dir: 'next'
            },
            sortBy: 'price_asc'
        });
        expect(searchPage2.hasMore).toBe(false);
        expect(searchPage2.products.map((p) => p.id)).toEqual([p1.id]);

        const searchBack = await repos.productSearchRepository.searchProducts({
            searchTerm: 'cepillo',
            country: 'Colombia',
            limit: 1,
            cursor: {
                value: Number(searchPage2.products[0].sale_price),
                id: searchPage2.products[0].id,
                dir: 'prev'
            },
            sortBy: 'price_asc'
        });
        expect(searchBack.isPrev).toBe(true);
        expect(searchBack.hasMore).toBe(false);
        expect(searchBack.products.map((p) => p.id)).toEqual([p3.id]);

        const searchByNameAsc = await repos.productSearchRepository.searchProducts({
            searchTerm: 'cepillo',
            country: 'Colombia',
            limit: 1,
            sortBy: 'name_asc'
        });
        expect(searchByNameAsc.products[0].id).toBe(p3.id);

        const searchByNameNext = await repos.productSearchRepository.searchProducts({
            searchTerm: 'cepillo',
            country: 'Colombia',
            limit: 1,
            cursor: {
                value: searchByNameAsc.products[0].name,
                id: searchByNameAsc.products[0].id,
                dir: 'next'
            },
            sortBy: 'name_asc'
        });
        expect(searchByNameNext.products[0].id).toBe(p1.id);

        const searchByDropiId = await repos.productSearchRepository.searchProducts({
            searchTerm: '302',
            limit: 10
        });
        expect(searchByDropiId.products).toHaveLength(1);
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
            limit: 10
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

    it('InventoryRepository & WorkerRunRepository persist sellers, products, variations, stocks, categories, and batched updates', async () => {
        const sellerMap = await repos.inventoryRepository.ensureSellers([
            {
                dropiId: 2563,
                country: 'Chile',
                name: 'Jesus',
                storeName: 'glopi.cl',
                badge: 'PREMIUM',
                planName: 'SUPPLIER PREMIUM'
            }
        ]);
        const sellerId = sellerMap.get('Chile:2563').id;
        expect(sellerId).toBeGreaterThan(0);

        // Composite conflict update on (dropiId, country)
        const updatedSellerMap = await repos.inventoryRepository.ensureSellers([
            {
                dropiId: 2563,
                country: 'Chile',
                name: 'Jesus Actualizado',
                storeName: 'glopi.cl',
                badge: 'VERIFICADO',
                planName: 'SUPPLIER PREMIUM'
            }
        ]);
        expect(updatedSellerMap.get('Chile:2563').id).toBe(sellerId);
        expect(updatedSellerMap.get('Chile:2563').fingerprint).toBe(
            'Jesus Actualizado|glopi.cl|VERIFICADO|SUPPLIER PREMIUM'
        );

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
                sellerId,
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
        expect(created[0].SellerId).toBe(sellerId);

        const foundProducts = await repos.inventoryRepository.findProductsByDropiIds([901], 'Chile');
        expect(foundProducts).toHaveLength(1);

        const loaded = await repos.inventoryRepository.findExistingProductsForSync([foundProducts[0].id]);
        expect(loaded).toHaveLength(1);
        expect(loaded[0].SellerId).toBe(sellerId);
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
                    url: 'https://dropi.cl/901-v2',
                    SellerId: sellerId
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

    it('SellerRepository computes metrics without Stocks x ProductSales fan-out and paginates via SQL keyset cursor', async () => {
        const s1 = await db.Seller.create({
            dropiId: 1001,
            country: 'Chile',
            name: 'Andes Tech',
            storeName: 'andestech.cl',
            badge: 'PREMIUM',
            planName: 'SUPPLIER PREMIUM'
        });
        const s2 = await db.Seller.create({
            dropiId: 1002,
            country: 'Chile',
            name: 'Boreal Store',
            storeName: 'boreal.cl',
            badge: 'VERIFICADO'
        });
        const s3 = await db.Seller.create({
            dropiId: 1003,
            country: 'Colombia',
            name: 'Cafeteros Home',
            storeName: null,
            badge: null
        });

        const cat = await db.Category.create({ name: 'Tecnología' });

        // s1 has 2 products: pA (stock 50, 3 sales rows totaling 18 units) & pB (stock 25, 0 sales)
        // Fan-out bug would report totalStock = 50 * 3 + 25 = 175 instead of exact 75!
        const pA = await db.Product.create({
            dropiId: 8001,
            name: 'Mouse Gamer',
            country: 'Chile',
            sale_price: 15000,
            image: ' https://cdn.test/mouse1.jpg , https://cdn.test/mouse2.jpg ',
            SellerId: s1.id
        });
        await db.Stock.create({ ProductId: pA.id, quantity: 50 });
        await pA.addCategory(cat);
        await db.ProductSale.bulkCreate([
            { ProductId: pA.id, quantitySold: 5, saleDate: new Date('2026-06-05T10:00:00Z') },
            { ProductId: pA.id, quantitySold: 6, saleDate: new Date('2026-06-06T10:00:00Z') },
            { ProductId: pA.id, quantitySold: 7, saleDate: new Date('2026-06-07T10:00:00Z') }
        ]);

        const pB = await db.Product.create({
            dropiId: 8002,
            name: 'Teclado Mecánico',
            country: 'Chile',
            sale_price: 35000,
            SellerId: s1.id
        });
        await db.Stock.create({ ProductId: pB.id, quantity: 25 });

        const pC = await db.Product.create({
            dropiId: 8003,
            name: 'Luz Aro',
            country: 'Chile',
            sale_price: 10000,
            SellerId: s2.id
        });
        await db.Stock.create({ ProductId: pC.id, quantity: 100 });
        await db.ProductSale.create({
            ProductId: pC.id,
            quantitySold: 4,
            saleDate: new Date('2026-06-07T10:00:00Z')
        });

        const startDate = new Date('2026-06-01T00:00:00Z');
        const endDate = new Date('2026-06-10T23:59:59Z');

        const s1Details = await repos.sellerRepository.findSellerById({
            sellerId: s1.id,
            startDate,
            endDate
        });
        expect(s1Details).toEqual({
            id: s1.id,
            dropiId: 1001,
            country: 'Chile',
            name: 'Andes Tech',
            storeName: 'andestech.cl',
            badge: 'PREMIUM',
            planName: 'SUPPLIER PREMIUM',
            productCount: 2,
            totalStock: 75,
            totalUnitsSold: 18
        });
        expect(
            await repos.sellerRepository.findSellerById({ sellerId: 999999, startDate, endDate })
        ).toBeNull();

        // Keyset pagination over sales_desc
        const page1 = await repos.sellerRepository.findSellers({
            startDate,
            endDate,
            country: 'Chile',
            sortBy: 'sales_desc',
            limit: 1
        });
        expect(page1.hasMore).toBe(true);
        expect(page1.sellers.map((s) => s.id)).toEqual([s1.id]);

        const page2 = await repos.sellerRepository.findSellers({
            startDate,
            endDate,
            country: 'Chile',
            sortBy: 'sales_desc',
            cursor: { value: page1.sellers[0].totalUnitsSold, id: page1.sellers[0].id, dir: 'next' },
            limit: 1
        });
        expect(page2.hasMore).toBe(false);
        expect(page2.sellers.map((s) => s.id)).toEqual([s2.id]);

        // Prev direction restores original order
        const prevPage = await repos.sellerRepository.findSellers({
            startDate,
            endDate,
            country: 'Chile',
            sortBy: 'sales_desc',
            cursor: { value: page2.sellers[0].totalUnitsSold, id: page2.sellers[0].id, dir: 'prev' },
            limit: 1
        });
        expect(prevPage.isPrev).toBe(true);
        expect(prevPage.sellers.map((s) => s.id)).toEqual([s1.id]);

        // Filter by badge, searchTerm, and name_asc keyset cursor
        const bySearch = await repos.sellerRepository.findSellers({
            startDate,
            endDate,
            badge: 'premium',
            searchTerm: '1001',
            limit: 10
        });
        expect(bySearch.sellers.map((s) => s.id)).toEqual([s1.id]);

        const alphaPage1 = await repos.sellerRepository.findSellers({
            startDate,
            endDate,
            sortBy: 'name_asc',
            limit: 2
        });
        expect(alphaPage1.hasMore).toBe(true);
        expect(alphaPage1.sellers.map((s) => s.id)).toEqual([s1.id, s2.id]);

        const alphaPage2 = await repos.sellerRepository.findSellers({
            startDate,
            endDate,
            sortBy: 'name_asc',
            cursor: { value: alphaPage1.sellers[1].name, id: alphaPage1.sellers[1].id, dir: 'next' },
            limit: 2
        });
        expect(alphaPage2.hasMore).toBe(false);
        expect(alphaPage2.sellers.map((s) => s.id)).toEqual([s3.id]);

        // Seller products with Stock, Categories, primary image, and keyset cursor
        const prodPage1 = await repos.sellerRepository.findSellerProducts({
            sellerId: s1.id,
            sortBy: 'stock_desc',
            limit: 1
        });
        expect(prodPage1.hasMore).toBe(true);
        expect(prodPage1.products[0].id).toBe(pA.id);
        expect(prodPage1.products[0].image).toBe('https://cdn.test/mouse1.jpg');
        expect(prodPage1.products[0].Categories.map((c) => c.name)).toEqual(['Tecnología']);

        const prodPage2 = await repos.sellerRepository.findSellerProducts({
            sellerId: s1.id,
            sortBy: 'stock_desc',
            cursor: {
                value: prodPage1.products[0].Stock.quantity,
                id: prodPage1.products[0].id,
                dir: 'next'
            },
            limit: 1
        });
        expect(prodPage2.hasMore).toBe(false);
        expect(prodPage2.products[0].id).toBe(pB.id);
    });
});

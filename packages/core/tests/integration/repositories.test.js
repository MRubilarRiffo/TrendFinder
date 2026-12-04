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

    it('SalesSnapshotRepository replaces snapshots atomically and paginates with decoded cursors', async () => {
        const products = [];
        for (let i = 1; i <= 5; i++) {
            const p = await db.Product.create({
                dropiId: 100 + i,
                name: `Prod ${i}`,
                country: 'Chile',
                sale_price: 1000 * i
            });
            await db.Stock.create({ ProductId: p.id, quantity: 10 * i });
            products.push(p);
        }

        const snapshotsInput = products.map((p, idx) => ({
            ProductId: p.id,
            periodDays: 7,
            totalQuantitySold: (idx + 1) * 5,
            totalProfit: (idx + 1) * 10000,
            totalRevenue: (idx + 1) * 20000,
            performanceRate: 50,
            trendGrowth: 10 * (idx + 1),
            breakoutScore: 0,
            isBreakout: false,
            calculatedAt: new Date('2026-06-10T00:00:00Z'),
            dailySales: [1, 2, 3, 4, 5, 6, 7]
        }));

        await repos.salesSnapshotRepository.replaceSnapshotsForPeriod(7, snapshotsInput);
        await repos.salesSnapshotRepository.replaceSnapshotsForPeriod(7, snapshotsInput);
        expect(await db.SalesSnapshot.count({ where: { periodDays: 7 } })).toBe(5);

        const page1 = await repos.salesSnapshotRepository.findSalesPerformance({
            periodDays: 7,
            country: 'Chile',
            orderColumn: 'totalProfit',
            limit: 2,
            cursorData: null
        });
        expect(page1.snapshots.map((s) => s.Product.name)).toEqual(['Prod 5', 'Prod 4']);
        expect(page1.hasMore).toBe(true);
        expect(page1.isPrev).toBe(false);

        const last = page1.snapshots[1];
        const page2 = await repos.salesSnapshotRepository.findSalesPerformance({
            periodDays: 7,
            country: 'Chile',
            orderColumn: 'totalProfit',
            limit: 2,
            cursorData: { value: parseFloat(last.totalProfit), id: last.id, dir: 'next' }
        });
        expect(page2.snapshots.map((s) => s.Product.name)).toEqual(['Prod 3', 'Prod 2']);
        expect(page2.hasMore).toBe(true);

        const firstOnPage2 = page2.snapshots[0];
        const backToPage1 = await repos.salesSnapshotRepository.findSalesPerformance({
            periodDays: 7,
            country: 'Chile',
            orderColumn: 'totalProfit',
            limit: 2,
            cursorData: { value: parseFloat(firstOnPage2.totalProfit), id: firstOnPage2.id, dir: 'prev' }
        });
        expect(backToPage1.snapshots.map((s) => s.Product.name)).toEqual(['Prod 5', 'Prod 4']);
        expect(backToPage1.isPrev).toBe(true);
    });

    it('SalesRepository executes ANSI aggregation and UTC daily queries on PostgreSQL 19', async () => {
        const p = await db.Product.create({
            dropiId: 201,
            name: 'Reloj',
            country: 'Chile',
            sale_price: 20000,
            suggested_price: 35000
        });
        await db.Stock.create({ ProductId: p.id, quantity: 30 });

        await db.ProductSale.bulkCreate([
            { ProductId: p.id, quantitySold: 3, saleDate: new Date('2026-06-05T10:00:00Z') },
            { ProductId: p.id, quantitySold: 2, saleDate: new Date('2026-06-09T10:00:00Z') }
        ]);

        const startDate = new Date('2026-06-03T00:00:00Z');
        const endDate = new Date('2026-06-10T00:00:00Z');
        const midDate = new Date('2026-06-07T00:00:00Z');

        const agg = await repos.salesRepository.aggregateSalesForPeriod({ startDate, endDate, midDate });
        expect(agg).toHaveLength(1);
        expect(Number(agg[0].totalQuantitySold)).toBe(5);
        expect(Number(agg[0].totalProfit)).toBe(75000);
        expect(Number(agg[0].totalRevenue)).toBe(100000);
        expect(Number(agg[0].oldSales)).toBe(3);
        expect(Number(agg[0].recentSales)).toBe(2);

        const daily = await repos.salesRepository.findDailySalesForPeriod({ startDate, endDate });
        expect(daily).toHaveLength(2);
        expect(daily.map((d) => ({ day: d.saleDay, qty: Number(d.dailyQty) }))).toEqual([
            { day: '2026-06-05', qty: 3 },
            { day: '2026-06-09', qty: 2 }
        ]);

        const rangeRows = await repos.salesRepository.findSalesByDateRange({
            startDate,
            endDate,
            country: 'Chile'
        });
        expect(rangeRows).toHaveLength(2);
        expect(rangeRows[0].Product.Stock.quantity).toBe(30);
    });

    it('ProductPerformanceRepository, ProductCatalogueRepository, and ProductSearchRepository query accurately (case-insensitive)', async () => {
        const p1 = await db.Product.create({
            dropiId: 301,
            name: 'Cepillo Térmico Pro',
            country: 'Colombia',
            sale_price: 25000
        });
        await db.Stock.create({ ProductId: p1.id, quantity: 15 });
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
            suggested_price: 30000,
            url: 'https://dropi.co/401'
        });
        await db.Stock.create({ ProductId: pMulti.id, quantity: 20 });
        await db.ProductSale.create({
            ProductId: pMulti.id,
            quantitySold: 3,
            saleDate: new Date('2026-06-08T12:00:00Z')
        });
        await db.SalesSnapshot.create({
            ProductId: pMulti.id,
            periodDays: 7,
            totalQuantitySold: 3,
            totalProfit: 45000,
            totalRevenue: 45000,
            performanceRate: 100,
            trendGrowth: 100,
            breakoutScore: 0,
            isBreakout: false,
            calculatedAt: new Date('2026-06-10T00:00:00Z'),
            dailySales: [0, 0, 0, 0, 0, 3, 0]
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

        const snapRes = await repos.salesSnapshotRepository.findSalesPerformance({
            periodDays: 7,
            country: 'Colombia',
            limit: 10
        });
        expect(snapRes.snapshots[0].Product.image).toBe('https://cdn.test/first.jpg');
        expect(snapRes.snapshots[0].Product.get('dropiId')).toBeUndefined();

        const rangeRes = await repos.salesRepository.findSalesByDateRange({
            startDate: new Date('2026-06-01T00:00:00Z'),
            endDate: new Date('2026-06-10T23:59:59Z'),
            country: 'Colombia'
        });
        expect(rangeRes[0].Product.image).toBe('https://cdn.test/first.jpg');
        expect(rangeRes[0].Product.get('dropiId')).toBeUndefined();
    });

    it('InventoryRepository & WorkerRunRepository persist products, stocks, categories, and worker runs', async () => {
        const cat = await db.Category.create({ name: 'Tecnología' });
        const created = await repos.inventoryRepository.createProductsWithStockAndCategories([
            {
                dropiId: 901,
                name: 'Audífonos ANC',
                stock: 45,
                image: 'img.jpg',
                sale_price: 30000,
                suggested_price: 55000,
                url: 'https://dropi.cl/901',
                country: 'Chile',
                matchedCategoryIds: [cat.id]
            }
        ]);
        expect(created).toHaveLength(1);

        const foundProducts = await repos.inventoryRepository.findProductsByDropiIds([901], 'Chile');
        expect(foundProducts).toHaveLength(1);

        const stocks = await repos.inventoryRepository.findStocksByProductIds([foundProducts[0].id]);
        expect(stocks[0].quantity).toBe(45);

        await repos.inventoryRepository.updateStockQuantity(stocks[0], 40);
        const updatedStocks = await repos.inventoryRepository.findStocksByProductIds([foundProducts[0].id]);
        expect(updatedStocks[0].quantity).toBe(40);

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

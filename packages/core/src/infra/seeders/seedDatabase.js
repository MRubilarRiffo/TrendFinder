import {
    calculateTrendGrowth,
    calculateBreakoutMetrics,
    calculatePerformanceRate,
    winsorizeDailySales
} from '../../domain/math/salesCalculations.js';
import { SNAPSHOT_PERIODS } from '../../domain/useCases/buildSalesSnapshots.js';

const COUNTRIES = [
    { name: 'Colombia', minPrice: 18000, maxPrice: 85000, marginRatio: 1.95, domain: 'dropi.co' },
    { name: 'Chile', minPrice: 6500, maxPrice: 32000, marginRatio: 1.9, domain: 'dropi.cl' },
    { name: 'México', minPrice: 160, maxPrice: 780, marginRatio: 1.95, domain: 'dropi.mx' },
    { name: 'Panamá', minPrice: 12, maxPrice: 65, marginRatio: 1.9, domain: 'dropi.pa' },
    { name: 'Ecuador', minPrice: 14, maxPrice: 70, marginRatio: 1.9, domain: 'dropi.ec' },
    { name: 'Perú', minPrice: 45, maxPrice: 210, marginRatio: 1.9, domain: 'dropi.pe' },
    { name: 'España', minPrice: 15, maxPrice: 75, marginRatio: 1.85, domain: 'dropi.es' }
];

const DEFAULT_CATEGORIES = [
    'Tecnología',
    'Hogar y Cocina',
    'Salud y Belleza',
    'Deportes y Fitness',
    'Mascotas',
    'Automotriz',
    'Moda y Accesorios',
    'Iluminación',
    'Bebés y Juguetes',
    'Herramientas'
];

const PRODUCT_ADJECTIVES = [
    'Pro',
    'Ultra',
    'Smart',
    'Compact',
    'Plus',
    'Turbo',
    'Ergo',
    'Eco',
    'Max',
    'Lite'
];

const PRODUCT_NOUNS = [
    'Masajeador Cervical',
    'Lámpara Solar LED',
    'Cepillo Alisador',
    'Aspiradora Portátil',
    'Audífonos ANC',
    'Dispensador Automático',
    'Corrector Postural',
    'Reloj Deportivo',
    'Proyector Galaxia',
    'Mini Licuadora USB',
    'Organizador Modular',
    'Cámara WiFi 360',
    'Humidificador Ultrasónico',
    'Kit Banda Elástica',
    'Cortadora Precisión',
    'Cargador MagSafe'
];

/**
 * PRNG determinista rápido (Mulberry32) para generar lotes masivos en milisegundos.
 */
const createPrng = (seed = 42) => {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
};

const chunkInsert = async (rows, batchSize, insertFn) => {
    for (let i = 0; i < rows.length; i += batchSize) {
        const chunk = rows.slice(i, i + batchSize);
        await insertFn(chunk);
    }
};

const resetTables = async (db, transaction) => {
    await db.sequelize.query(
        'TRUNCATE TABLE "SalesSnapshots", "ProductSales", "ProductCategory", "Stocks", "Products", "Categories", "WorkerRuns" RESTART IDENTITY CASCADE',
        { transaction }
    );
};

const validateSeedOptions = ({ productCount, days, batchSize }) => {
    if (!Number.isInteger(productCount) || productCount <= 0) {
        throw new Error('productCount must be a positive integer.');
    }
    if (!Number.isInteger(days) || days < 1) {
        throw new Error('days must be a positive integer.');
    }
    if (!Number.isInteger(batchSize) || batchSize < 1) {
        throw new Error('batchSize must be a positive integer.');
    }
};

const generateDailyQuantities = (profile, days, rand) => {
    const quantities = new Array(days).fill(0);
    const half = Math.floor(days / 2);

    for (let d = 0; d < days; d++) {
        let qty = 0;
        if (profile === 'breakout') {
            qty = d >= half ? Math.floor(2 + rand() * 8) : 0;
        } else if (profile === 'winner') {
            qty = Math.floor(5 + rand() * 14);
        } else if (profile === 'declining') {
            qty = d < half ? Math.floor(6 + rand() * 10) : Math.floor(rand() * 2);
        } else {
            qty = rand() < 0.35 ? Math.floor(1 + rand() * 3) : 0;
        }

        // Valor atípico ocasional para ejercitar la winsorización de Tukey en snapshots
        if (profile === 'winner' && d === Math.floor(days / 3) && rand() < 0.15) {
            qty += 45;
        }

        quantities[d] = qty;
    }

    return quantities;
};

const buildSnapshotsForProduct = ({ productId, salePrice, suggestedPrice, dailyQuantities, endDate }) => {
    const unitProfit = Math.max(0, suggestedPrice - salePrice);
    const totalDays = dailyQuantities.length;

    return SNAPSHOT_PERIODS.map((period) => {
        const sliceStart = Math.max(0, totalDays - period);
        const rawSlice = dailyQuantities.slice(sliceStart);
        const paddedSlice =
            rawSlice.length < period
                ? [...new Array(period - rawSlice.length).fill(0), ...rawSlice]
                : rawSlice;

        const half = Math.floor(period / 2);
        let oldSales = 0;
        let recentSales = 0;

        if (period === 1) {
            recentSales = paddedSlice[0];
        } else {
            const splitIndex = paddedSlice.length - Math.max(1, half);
            for (let i = 0; i < paddedSlice.length; i++) {
                if (i >= splitIndex) {
                    recentSales += paddedSlice[i];
                } else {
                    oldSales += paddedSlice[i];
                }
            }
        }

        const totalQuantitySold = oldSales + recentSales;
        const totalRevenue = Number((totalQuantitySold * salePrice).toFixed(2));
        const totalProfit = Number((totalQuantitySold * unitProfit).toFixed(2));
        const performanceRate = calculatePerformanceRate(totalProfit, totalRevenue);
        const trendGrowth = calculateTrendGrowth(recentSales, oldSales);
        const { isBreakout, breakoutScore } = calculateBreakoutMetrics(recentSales, oldSales, half);

        return {
            ProductId: productId,
            periodDays: period,
            totalQuantitySold,
            totalProfit,
            totalRevenue,
            performanceRate,
            trendGrowth,
            breakoutScore,
            isBreakout,
            calculatedAt: endDate,
            dailySales: winsorizeDailySales(paddedSlice)
        };
    });
};

const buildProductPayloads = (productCount, rand) => {
    const productPayloads = new Array(productCount);
    const profiles = new Array(productCount);

    for (let i = 0; i < productCount; i++) {
        const countryConfig = COUNTRIES[i % COUNTRIES.length];
        const noun = PRODUCT_NOUNS[i % PRODUCT_NOUNS.length];
        const adj = PRODUCT_ADJECTIVES[Math.floor(i / PRODUCT_NOUNS.length) % PRODUCT_ADJECTIVES.length];
        const rawPrice = countryConfig.minPrice + rand() * (countryConfig.maxPrice - countryConfig.minPrice);
        const salePrice = Number(rawPrice.toFixed(2));
        const suggestedPrice = Number((salePrice * (countryConfig.marginRatio + rand() * 0.4)).toFixed(2));
        const dropiId = 100000 + i + 1;

        const roll = rand();
        profiles[i] =
            roll < 0.12 ? 'breakout' : roll < 0.35 ? 'winner' : roll < 0.55 ? 'declining' : 'steady';

        productPayloads[i] = {
            dropiId,
            name: `${noun} ${adj} #${i + 1}`,
            image: `https://cdn.${countryConfig.domain}/products/${dropiId}.jpg`,
            sale_price: salePrice,
            suggested_price: suggestedPrice,
            url: `https://${countryConfig.domain}/product/${dropiId}`,
            country: countryConfig.name
        };
    }

    return { productPayloads, profiles };
};

const buildDerivedRows = ({
    createdProducts,
    productPayloads,
    profiles,
    categoryIds,
    days,
    dayDates,
    now,
    endDate,
    rand
}) => {
    const stockRows = new Array(createdProducts.length);
    const productCategoryRows = [];
    const saleRows = [];
    const snapshotRows = [];

    for (let i = 0; i < createdProducts.length; i++) {
        const product = createdProducts[i];
        const salePrice = Number(productPayloads[i].sale_price);
        const suggestedPrice = Number(productPayloads[i].suggested_price);

        stockRows[i] = {
            ProductId: product.id,
            quantity: Math.floor(5 + rand() * 240)
        };

        const primaryCategoryId = categoryIds[i % categoryIds.length];
        productCategoryRows.push({
            ProductId: product.id,
            CategoryId: primaryCategoryId,
            createdAt: now,
            updatedAt: now
        });

        if (i % 3 === 0 && categoryIds.length > 1) {
            const secondaryCategoryId = categoryIds[(i + 1) % categoryIds.length];
            productCategoryRows.push({
                ProductId: product.id,
                CategoryId: secondaryCategoryId,
                createdAt: now,
                updatedAt: now
            });
        }

        const dailyQuantities = generateDailyQuantities(profiles[i], days, rand);
        for (let d = 0; d < days; d++) {
            const qty = dailyQuantities[d];
            if (qty > 0) {
                saleRows.push({
                    ProductId: product.id,
                    quantitySold: qty,
                    saleDate: dayDates[d]
                });
            }
        }

        snapshotRows.push(
            ...buildSnapshotsForProduct({
                productId: product.id,
                salePrice,
                suggestedPrice,
                dailyQuantities,
                endDate
            })
        );
    }

    return { stockRows, productCategoryRows, saleRows, snapshotRows };
};

const insertDerivedTables = async ({
    db,
    transaction,
    batchSize,
    bulkOptions,
    stockRows,
    productCategoryRows,
    saleRows,
    snapshotRows
}) => {
    await chunkInsert(stockRows, batchSize, (chunk) =>
        db.Stock.bulkCreate(chunk, { ...bulkOptions, transaction })
    );

    const queryInterface = db.sequelize.getQueryInterface();
    await chunkInsert(productCategoryRows, batchSize, (chunk) =>
        queryInterface.bulkInsert('ProductCategory', chunk, { transaction, logging: false })
    );

    await chunkInsert(saleRows, batchSize, (chunk) =>
        db.ProductSale.bulkCreate(chunk, { ...bulkOptions, transaction })
    );

    await chunkInsert(snapshotRows, batchSize, (chunk) =>
        db.SalesSnapshot.bulkCreate(chunk, { ...bulkOptions, transaction })
    );
};

/**
 * Puebla la base de datos con datos sintéticos realistas en una sola transacción,
 * usando inserciones por lotes y snapshots precalculados en memoria para máximo rendimiento.
 * @param {object} db Contexto de base de datos devuelto por createDatabase.
 * @param {object} [options] Parámetros de generación.
 * @param {number} [options.productCount=2000] Cantidad de productos a generar.
 * @param {number} [options.days=30] Días de historial de ventas por producto.
 * @param {number} [options.batchSize=5000] Tamaño de lote para bulkCreate/bulkInsert.
 * @param {boolean} [options.reset=false] Si trunca las tablas antes de poblar.
 * @param {number} [options.seed=42] Semilla determinista para el PRNG.
 * @returns {Promise<{ categories: number, products: number, stocks: number, productCategories: number, productSales: number, salesSnapshots: number, workerRuns: number, durationMs: number }>}
 */
export const seedDatabase = async (
    db,
    { productCount = 2000, days = 30, batchSize = 5000, reset = false, seed = 42 } = {}
) => {
    validateSeedOptions({ productCount, days, batchSize });

    const startedMs = performance.now();
    const rand = createPrng(seed);
    const now = new Date();
    const endDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0));

    const dayDates = Array.from({ length: days }, (_, idx) => {
        const d = new Date(endDate);
        d.setUTCDate(endDate.getUTCDate() - (days - idx));
        d.setUTCHours(14, 0, 0, 0);
        return d;
    });

    const bulkOptions = { validate: false, hooks: false, logging: false, returning: false };

    return db.sequelize.transaction(async (transaction) => {
        if (reset) {
            await resetTables(db, transaction);
        }

        const createdCategories = await db.Category.bulkCreate(
            DEFAULT_CATEGORIES.map((name) => ({ name })),
            { transaction, validate: false, hooks: false, logging: false, returning: true }
        );
        const categoryIds = createdCategories.map((c) => c.id);

        const { productPayloads, profiles } = buildProductPayloads(productCount, rand);
        const createdProducts = [];
        await chunkInsert(productPayloads, batchSize, async (chunk) => {
            const inserted = await db.Product.bulkCreate(chunk, {
                transaction,
                validate: false,
                hooks: false,
                logging: false,
                returning: true
            });
            createdProducts.push(...inserted);
        });

        const { stockRows, productCategoryRows, saleRows, snapshotRows } = buildDerivedRows({
            createdProducts,
            productPayloads,
            profiles,
            categoryIds,
            days,
            dayDates,
            now,
            endDate,
            rand
        });

        await insertDerivedTables({
            db,
            transaction,
            batchSize,
            bulkOptions,
            stockRows,
            productCategoryRows,
            saleRows,
            snapshotRows
        });

        const workerRunRows = [
            {
                workerName: 'scraper',
                status: 'finished',
                startedAt: new Date(now.getTime() - 3600000),
                finishedAt: new Date(now.getTime() - 3540000),
                errorMessage: null
            },
            {
                workerName: 'snapshots',
                status: 'finished',
                startedAt: endDate,
                finishedAt: new Date(endDate.getTime() + 15000),
                errorMessage: null
            }
        ];
        await db.WorkerRun.bulkCreate(workerRunRows, { ...bulkOptions, transaction });

        return {
            categories: createdCategories.length,
            products: createdProducts.length,
            stocks: stockRows.length,
            productCategories: productCategoryRows.length,
            productSales: saleRows.length,
            salesSnapshots: snapshotRows.length,
            workerRuns: workerRunRows.length,
            durationMs: Math.round(performance.now() - startedMs)
        };
    });
};

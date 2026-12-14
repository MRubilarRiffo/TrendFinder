const COUNTRIES = [
    { name: 'Colombia', minPrice: 18000, maxPrice: 85000, domain: 'dropi.co' },
    { name: 'Chile', minPrice: 6500, maxPrice: 32000, domain: 'dropi.cl' },
    { name: 'México', minPrice: 160, maxPrice: 780, domain: 'dropi.mx' },
    { name: 'Panamá', minPrice: 12, maxPrice: 65, domain: 'dropi.pa' },
    { name: 'Ecuador', minPrice: 14, maxPrice: 70, domain: 'dropi.ec' },
    { name: 'Perú', minPrice: 45, maxPrice: 210, domain: 'dropi.pe' },
    { name: 'España', minPrice: 15, maxPrice: 75, domain: 'dropi.es' }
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
    'Herramientas',
    'Otros'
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

const VARIATION_COLORS = ['Negro', 'Blanco', 'Azul', 'Gris', 'Verde'];

const SELLER_NAMES = [
    'Comercializadora Andes',
    'Importadora Pacífico',
    'Bodega Central',
    'Distribuidora Norte',
    'Almacén Global',
    'TechSupply',
    'Grupo Innovación',
    'Mercado Mayorista',
    'Casa Hogar',
    'Logística Express'
];

const SELLER_STORE_SLUGS = [
    'andes-store',
    'pacifico-direct',
    'central-hub',
    'norte-express',
    'global-shop',
    'techsupply',
    'innovahome',
    'mayorista-pro',
    'casahogar',
    'drop-express'
];

const SELLER_BADGES = ['PREMIUM', 'VERIFICADO', null];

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
        'TRUNCATE TABLE "ProductSales", "ProductVariations", "ProductCategory", "Stocks", "Products", "Sellers", "Categories", "WorkerRuns" RESTART IDENTITY CASCADE',
        { transaction }
    );
};

const buildSellerPayloads = (productCount, rand) => {
    const sellersPerCountry = Math.max(3, Math.min(20, Math.ceil(productCount / (COUNTRIES.length * 10))));
    const sellerPayloads = [];

    for (let c = 0; c < COUNTRIES.length; c++) {
        const countryConfig = COUNTRIES[c];
        const tld = countryConfig.domain.split('.')[1];
        for (let s = 0; s < sellersPerCountry; s++) {
            const globalIndex = c * sellersPerCountry + s;
            const badge = SELLER_BADGES[globalIndex % SELLER_BADGES.length];
            const hasStoreName = rand() >= 0.3;
            const storeSlug = SELLER_STORE_SLUGS[globalIndex % SELLER_STORE_SLUGS.length];
            const baseName = SELLER_NAMES[globalIndex % SELLER_NAMES.length];

            sellerPayloads.push({
                dropiId: 2000 + globalIndex + 1,
                country: countryConfig.name,
                name: `${baseName} ${s + 1}`,
                storeName: hasStoreName ? `${storeSlug}-${s + 1}.${tld}` : null,
                badge,
                planName:
                    badge === 'PREMIUM' ? 'SUPPLIER PREMIUM' : badge === 'VERIFICADO' ? 'SUPPLIER PRO' : null
            });
        }
    }

    return sellerPayloads;
};

const groupSellersByCountry = (createdSellers) => {
    const map = new Map();
    for (const seller of createdSellers) {
        if (!map.has(seller.country)) {
            map.set(seller.country, []);
        }
        map.get(seller.country).push(seller);
    }
    return map;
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

        if (profile === 'winner' && d === Math.floor(days / 3) && rand() < 0.15) {
            qty += 45;
        }

        quantities[d] = qty;
    }

    return quantities;
};

const buildVariationsTemplate = ({ dropiId, basePrice, isVariable, rand }) => {
    if (!isVariable) {
        return [
            {
                dropiVariationId: null,
                sku: `SKU-${dropiId}`,
                sale_price: basePrice,
                stock: Math.floor(10 + rand() * 200),
                attributes: []
            }
        ];
    }

    const variationCount = 2 + Math.floor(rand() * 2);
    const variations = [];
    for (let v = 0; v < variationCount; v++) {
        const factor = 1 + v * 0.08;
        variations.push({
            dropiVariationId: dropiId * 10 + (v + 1),
            sku: `SKU-${dropiId}-V${v + 1}`,
            sale_price: Number((basePrice * factor).toFixed(2)),
            stock: Math.floor(5 + rand() * 80),
            attributes: [{ name: 'Color', value: VARIATION_COLORS[v % VARIATION_COLORS.length] }]
        });
    }
    return variations;
};

const buildProductPayloads = (productCount, sellersByCountry, rand) => {
    const productPayloads = new Array(productCount);
    const variationTemplates = new Array(productCount);
    const profiles = new Array(productCount);

    for (let i = 0; i < productCount; i++) {
        const countryConfig = COUNTRIES[i % COUNTRIES.length];
        const countrySellers = sellersByCountry.get(countryConfig.name) || [];
        const assignedSeller =
            countrySellers.length > 0
                ? countrySellers[Math.floor(i / COUNTRIES.length) % countrySellers.length]
                : null;
        const noun = PRODUCT_NOUNS[i % PRODUCT_NOUNS.length];
        const adj = PRODUCT_ADJECTIVES[Math.floor(i / PRODUCT_NOUNS.length) % PRODUCT_ADJECTIVES.length];
        const rawPrice = countryConfig.minPrice + rand() * (countryConfig.maxPrice - countryConfig.minPrice);
        const basePrice = Number(rawPrice.toFixed(2));
        const dropiId = 100000 + i + 1;
        const isVariable = i % 3 === 0;

        const variations = buildVariationsTemplate({ dropiId, basePrice, isVariable, rand });
        const canonicalPrice = Math.min(...variations.map((v) => v.sale_price));

        const roll = rand();
        profiles[i] =
            roll < 0.12 ? 'breakout' : roll < 0.35 ? 'winner' : roll < 0.55 ? 'declining' : 'steady';

        variationTemplates[i] = variations;
        productPayloads[i] = {
            dropiId,
            name: `${noun} ${adj} #${i + 1}`,
            image: `https://cdn.${countryConfig.domain}/products/${dropiId}.jpg`,
            sale_price: canonicalPrice,
            url: `https://${countryConfig.domain}/product/${dropiId}`,
            country: countryConfig.name,
            SellerId: assignedSeller ? assignedSeller.id : null
        };
    }

    return { productPayloads, variationTemplates, profiles };
};

const buildDerivedRows = ({
    createdProducts,
    variationTemplates,
    profiles,
    categoryIds,
    days,
    dayDates,
    now,
    rand
}) => {
    const stockRows = new Array(createdProducts.length);
    const variationRows = [];
    const productCategoryRows = [];
    const saleRows = [];

    for (let i = 0; i < createdProducts.length; i++) {
        const product = createdProducts[i];
        const variations = variationTemplates[i];
        let totalStock = 0;

        for (const variation of variations) {
            totalStock += variation.stock;
            variationRows.push({
                ProductId: product.id,
                dropiVariationId: variation.dropiVariationId,
                sku: variation.sku,
                sale_price: variation.sale_price,
                stock: variation.stock,
                attributes: variation.attributes
            });
        }

        stockRows[i] = {
            ProductId: product.id,
            quantity: totalStock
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
    }

    return { stockRows, variationRows, productCategoryRows, saleRows };
};

const insertDerivedTables = async ({
    db,
    transaction,
    batchSize,
    bulkOptions,
    stockRows,
    variationRows,
    productCategoryRows,
    saleRows
}) => {
    await chunkInsert(stockRows, batchSize, (chunk) =>
        db.Stock.bulkCreate(chunk, { ...bulkOptions, transaction })
    );

    await chunkInsert(variationRows, batchSize, (chunk) =>
        db.ProductVariation.bulkCreate(chunk, { ...bulkOptions, transaction })
    );

    const queryInterface = db.sequelize.getQueryInterface();
    await chunkInsert(productCategoryRows, batchSize, (chunk) =>
        queryInterface.bulkInsert('ProductCategory', chunk, { transaction, logging: false })
    );

    await chunkInsert(saleRows, batchSize, (chunk) =>
        db.ProductSale.bulkCreate(chunk, { ...bulkOptions, transaction })
    );
};

/**
 * Puebla la base de datos con datos sintéticos realistas en una sola transacción:
 * categorías reales de Dropi + 'Otros', productos, variaciones obligatorias, stocks, ventas y WorkerRuns.
 *
 * @param {object} db Contexto de base de datos devuelto por createDatabase.
 * @param {object} [options] Parámetros de generación.
 * @param {number} [options.productCount=2000] Cantidad de productos a generar.
 * @param {number} [options.days=30] Días de historial de ventas por producto.
 * @param {number} [options.batchSize=5000] Tamaño de lote para bulkCreate/bulkInsert.
 * @param {boolean} [options.reset=false] Si trunca las tablas antes de poblar.
 * @param {number} [options.seed=42] Semilla determinista para el PRNG.
 * @returns {Promise<{ categories: number, sellers: number, products: number, productVariations: number, stocks: number, productCategories: number, productSales: number, workerRuns: number, durationMs: number }>}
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
        d.setUTCDate(endDate.getUTCDate() - (days - 1 - idx));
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

        const sellerPayloads = buildSellerPayloads(productCount, rand);
        const createdSellers = [];
        await chunkInsert(sellerPayloads, batchSize, async (chunk) => {
            const inserted = await db.Seller.bulkCreate(chunk, {
                transaction,
                validate: false,
                hooks: false,
                logging: false,
                returning: true
            });
            createdSellers.push(...inserted);
        });
        const sellersByCountry = groupSellersByCountry(createdSellers);

        const { productPayloads, variationTemplates, profiles } = buildProductPayloads(
            productCount,
            sellersByCountry,
            rand
        );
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

        const { stockRows, variationRows, productCategoryRows, saleRows } = buildDerivedRows({
            createdProducts,
            variationTemplates,
            profiles,
            categoryIds,
            days,
            dayDates,
            now,
            rand
        });

        await insertDerivedTables({
            db,
            transaction,
            batchSize,
            bulkOptions,
            stockRows,
            variationRows,
            productCategoryRows,
            saleRows
        });

        const workerRunRows = [
            {
                workerName: 'scraper',
                status: 'finished',
                startedAt: new Date(now.getTime() - 3600000),
                finishedAt: new Date(now.getTime() - 3540000),
                errorMessage: null
            }
        ];
        await db.WorkerRun.bulkCreate(workerRunRows, { ...bulkOptions, transaction });

        return {
            categories: createdCategories.length,
            sellers: createdSellers.length,
            products: createdProducts.length,
            productVariations: variationRows.length,
            stocks: stockRows.length,
            productCategories: productCategoryRows.length,
            productSales: saleRows.length,
            workerRuns: workerRunRows.length,
            durationMs: Math.round(performance.now() - startedMs)
        };
    });
};

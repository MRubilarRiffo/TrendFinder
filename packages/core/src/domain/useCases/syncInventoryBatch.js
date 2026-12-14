import {
    DEFAULT_DROPI_IMG_URL,
    extractDropiProductData,
    validateDropiProduct
} from './shared/dropiNormalization.js';
import { MS_PER_DAY } from './shared/utcDate.js';
import { assertDependencyMethod } from './shared/validators.js';

const MS_PER_HOUR = 1000 * 3600;
const HOURS_PER_DAY = 24;
const MAX_SINGLE_CHECK_ORGANIC_SALES = 75;
const MAX_HOURLY_ORGANIC_SALES = 30;
const MAX_DAILY_OFFLINE_SALES = 250;
const OFFLINE_THRESHOLD_HOURS = 25;
const DEPLETION_MIN_PREVIOUS_STOCK = 30;
const DEPLETION_MAX_NEW_STOCK = 2;

const resolveLastCheckTimestamp = (lastFinishedRun, stockUpdatedAt, now) => {
    if (lastFinishedRun?.finishedAt) {
        const parsed = new Date(lastFinishedRun.finishedAt);
        if (!Number.isNaN(parsed.getTime())) return parsed;
    }
    if (stockUpdatedAt) {
        const parsed = new Date(stockUpdatedAt);
        if (!Number.isNaN(parsed.getTime())) return parsed;
    }
    return now;
};

const buildOfflineRedistributedSales = ({ productId, soldAmount, lastCheck, hoursOffline }) => {
    const daysOffline = Math.max(1, Math.floor(hoursOffline / HOURS_PER_DAY));
    const dailyQty = Math.min(Math.floor(soldAmount / daysOffline), MAX_DAILY_OFFLINE_SALES);
    const remainder = Math.min(soldAmount % daysOffline, MAX_DAILY_OFFLINE_SALES);

    const sales = [];
    for (let i = 0; i < daysOffline; i++) {
        const retroactiveDate = new Date(lastCheck.getTime() + (i + 1) * MS_PER_DAY);
        const qtyForDay = dailyQty + (i === daysOffline - 1 ? remainder : 0);
        if (qtyForDay > 0) {
            sales.push({
                ProductId: productId,
                quantitySold: qtyForDay,
                saleDate: retroactiveDate
            });
        }
    }
    return sales;
};

const evaluateStockDecrease = ({ productId, stockInfo, safeStock, lastFinishedRun, now }) => {
    const soldAmount = stockInfo.quantity - safeStock;
    const isDepletionAdjustment =
        safeStock <= DEPLETION_MAX_NEW_STOCK && stockInfo.quantity >= DEPLETION_MIN_PREVIOUS_STOCK;

    if (isDepletionAdjustment) {
        return { sales: [], zeroingSkippedCount: 1 };
    }

    const lastCheck = resolveLastCheckTimestamp(lastFinishedRun, stockInfo.updatedAt, now);
    const hoursOffline = Math.max(0, (now.getTime() - lastCheck.getTime()) / MS_PER_HOUR);

    if (hoursOffline > OFFLINE_THRESHOLD_HOURS) {
        const sales = buildOfflineRedistributedSales({
            productId,
            soldAmount,
            lastCheck,
            hoursOffline
        });
        return { sales, redistributedCount: 1 };
    }

    const maxAllowedSales = Math.max(
        MAX_SINGLE_CHECK_ORGANIC_SALES,
        Math.ceil(Math.max(1, hoursOffline)) * MAX_HOURLY_ORGANIC_SALES
    );

    if (soldAmount > maxAllowedSales) {
        return { sales: [], batchWithdrawalSkippedCount: 1 };
    }

    return {
        sales: [{ ProductId: productId, quantitySold: soldAmount, saleDate: now }]
    };
};

const serializeVariationList = (variations = []) =>
    variations
        .map((v) => ({
            dropiVariationId: v.dropiVariationId ?? null,
            sku: v.sku ?? null,
            sale_price: Number(parseFloat(v.sale_price) || 0).toFixed(2),
            stock: Number(v.stock) || 0,
            attributes: Array.isArray(v.attributes) ? v.attributes : []
        }))
        .sort((a, b) => {
            const idDiff = (a.dropiVariationId ?? -1) - (b.dropiVariationId ?? -1);
            if (idDiff !== 0) return idDiff;
            return String(a.sku ?? '').localeCompare(String(b.sku ?? ''));
        });

const haveVariationsChanged = (existingVariations, nextVariations) => {
    if (!Array.isArray(existingVariations) || existingVariations.length !== nextVariations.length) {
        return true;
    }
    return (
        JSON.stringify(serializeVariationList(existingVariations)) !==
        JSON.stringify(serializeVariationList(nextVariations))
    );
};

const normalizeCategoryNameSet = (names = []) =>
    Array.from(
        new Set(
            names
                .filter((name) => typeof name === 'string' && name.trim().length > 0)
                .map((name) => name.trim().toLowerCase())
        )
    ).sort();

const haveCategoryNamesChanged = (existingCategories, nextCategoryNames) => {
    const existingNames = normalizeCategoryNameSet(
        (Array.isArray(existingCategories) ? existingCategories : []).map((c) => c?.name)
    );
    const nextNames = normalizeCategoryNameSet(nextCategoryNames);

    if (existingNames.length !== nextNames.length) return true;
    return existingNames.some((name, idx) => name !== nextNames[idx]);
};

const hasProductMetadataChanged = (existingProduct, extracted, nextSellerId = null) => {
    const currentPrice = Number(parseFloat(existingProduct.sale_price) || 0);
    const nextPrice = Number(extracted.sale_price || 0);
    const currentSellerId = existingProduct.SellerId ?? null;
    const sellerChanged = nextSellerId !== null && currentSellerId !== nextSellerId;

    return (
        existingProduct.name !== extracted.name ||
        (existingProduct.image ?? '') !== extracted.image ||
        (existingProduct.url ?? '') !== extracted.url ||
        currentPrice !== nextPrice ||
        sellerChanged
    );
};

const prepareBatchEntries = (items, context, { isExisting }) => {
    const prepared = [];
    let skippedInvalidCount = 0;

    for (const item of items) {
        const rawProduct = isExisting ? item?.rawProduct : item;
        const dbId = isExisting ? item?.id : null;

        if (!rawProduct || typeof rawProduct !== 'object') {
            skippedInvalidCount += 1;
            continue;
        }

        const extracted = extractDropiProductData(rawProduct, context);
        const idToValidate = isExisting ? dbId : extracted.dropiId;

        try {
            validateDropiProduct(idToValidate, extracted.name, extracted.stock);
        } catch {
            skippedInvalidCount += 1;
            continue;
        }

        prepared.push(isExisting ? { id: dbId, ...extracted } : extracted);
    }

    return { prepared, skippedInvalidCount };
};

const ensureUncachedCategories = async (neededNames, categoryIdCache, inventoryRepository) => {
    const missingNames = [];
    const seenLower = new Set();

    for (const name of neededNames) {
        const lower = name.toLowerCase();
        if (!categoryIdCache.has(lower) && !seenLower.has(lower)) {
            seenLower.add(lower);
            missingNames.push(name);
        }
    }

    if (missingNames.length === 0) return;

    assertDependencyMethod(inventoryRepository, 'ensureCategoriesByNames', 'inventoryRepository');
    const categories = await inventoryRepository.ensureCategoriesByNames(missingNames);
    for (const cat of categories) {
        categoryIdCache.set(cat.name.toLowerCase(), cat.id);
    }
};

const resolveCategoryIds = (categoryNames, categoryIdCache) => {
    const ids = [];
    const seen = new Set();
    for (const name of categoryNames) {
        const catId = categoryIdCache.get(name.toLowerCase());
        if (catId !== undefined && !seen.has(catId)) {
            seen.add(catId);
            ids.push(catId);
        }
    }
    return ids;
};

const resolveCachedSellerId = (seller, sellerIdCache) => {
    if (!seller) return null;
    const key = `${seller.country}:${seller.dropiId}`;
    const cached = sellerIdCache.get(key);
    if (cached === undefined || cached === null) return null;
    return typeof cached === 'object' ? (cached.id ?? null) : cached;
};

const ensureUncachedSellers = async (entries, sellerIdCache, inventoryRepository) => {
    const missingByKey = new Map();

    for (const item of entries) {
        const seller = item?.seller;
        if (!seller) continue;

        const key = `${seller.country}:${seller.dropiId}`;
        const cached = sellerIdCache.get(key);
        const cachedFingerprint = cached && typeof cached === 'object' ? cached.fingerprint : null;

        if (!cached || cachedFingerprint !== seller.fingerprint) {
            missingByKey.set(key, seller);
        }
    }

    if (missingByKey.size === 0) return;

    assertDependencyMethod(inventoryRepository, 'ensureSellers', 'inventoryRepository');
    const ensuredMap = await inventoryRepository.ensureSellers(Array.from(missingByKey.values()));
    if (ensuredMap instanceof Map) {
        for (const [key, entry] of ensuredMap.entries()) {
            sellerIdCache.set(key, entry);
        }
    }
};

const diffExistingProducts = ({ preparedExisting, existingById, sellerIdCache, lastFinishedRun, now }) => {
    const productUpdates = [];
    const stockUpdates = [];
    const variationReplacements = [];
    const pendingCategoryChanges = [];
    const salesToCreate = [];

    const summary = {
        updatedCount: 0,
        salesCreatedCount: 0,
        zeroingSkippedCount: 0,
        batchWithdrawalSkippedCount: 0,
        redistributedCount: 0
    };

    for (const item of preparedExisting) {
        const current = existingById.get(item.id);
        if (!current) continue;

        let changed = false;

        const stockInfo = current.Stock;
        if (stockInfo && stockInfo.quantity !== item.stock) {
            if (stockInfo.quantity > item.stock) {
                const delta = evaluateStockDecrease({
                    productId: item.id,
                    stockInfo,
                    safeStock: item.stock,
                    lastFinishedRun,
                    now
                });
                salesToCreate.push(...delta.sales);
                summary.salesCreatedCount += delta.sales.length;
                summary.zeroingSkippedCount += delta.zeroingSkippedCount || 0;
                summary.batchWithdrawalSkippedCount += delta.batchWithdrawalSkippedCount || 0;
                summary.redistributedCount += delta.redistributedCount || 0;
            }
            stockUpdates.push({ id: stockInfo.id, ProductId: item.id, quantity: item.stock });
            changed = true;
        }

        const nextSellerId = resolveCachedSellerId(item.seller, sellerIdCache);
        if (hasProductMetadataChanged(current, item, nextSellerId)) {
            productUpdates.push({
                id: item.id,
                dropiId: current.dropiId,
                country: current.country,
                name: item.name,
                image: item.image,
                sale_price: item.sale_price,
                url: item.url,
                SellerId: nextSellerId ?? current.SellerId ?? null
            });
            changed = true;
        }

        if (haveVariationsChanged(current.ProductVariations, item.variations)) {
            variationReplacements.push({ productId: item.id, variations: item.variations });
            changed = true;
        }

        if (haveCategoryNamesChanged(current.Categories, item.categories)) {
            pendingCategoryChanges.push({ productId: item.id, categoryNames: item.categories });
            changed = true;
        }

        if (changed) {
            summary.updatedCount += 1;
        }
    }

    return {
        productUpdates,
        stockUpdates,
        variationReplacements,
        pendingCategoryChanges,
        salesToCreate,
        summary
    };
};

/**
 * Sincroniza lotes de productos Dropi existentes y nuevos en operaciones por lotes (cero N+1),
 * omitiendo escrituras y consultas de categorías cuando los productos no presentan cambios.
 *
 * @param {object} [params={}] - Lote de productos existentes/nuevos y contexto del worker.
 * @param {Array<{ id: number, rawProduct: object }>} [params.existingProducts=[]] - Productos ya registrados con payload completo de Dropi.
 * @param {Array<object>} [params.nonexistentProducts=[]] - Productos nuevos crudos de Dropi.
 * @param {string} [params.dropiDetailsBaseUrl=''] - URL base para construir el enlace del producto.
 * @param {string|null} [params.country=null] - País del lote.
 * @param {string} [params.workerName='scraper'] - Nombre del worker para consultar WorkerRuns.
 * @param {string} [params.imgBaseUrl=DEFAULT_DROPI_IMG_URL] - Prefijo del CDN de imágenes.
 * @param {object|null} [params.lastFinishedRun] - Última ejecución exitosa pre-cargada para evitar consultar WorkerRuns en cada lote.
 * @param {Map<string, number>} [params.categoryIdCache] - Caché por ejecución (`nombre.toLowerCase() -> id`) para evitar consultas repetidas a Categories.
 * @param {Map<string, { id: number, fingerprint: string }>} [params.sellerIdCache] - Caché por ejecución (`country:dropiId -> { id, fingerprint }`) para evitar upserts repetidos a Sellers.
 * @param {Date} [params.now=new Date()] - Marca de tiempo de referencia.
 * @param {object} deps - Repositorios inyectados (`inventoryRepository`, `workerRunRepository`).
 * @returns {Promise<object>} Contadores resumen de sincronización.
 */
export const syncInventoryBatch = async (
    {
        existingProducts = [],
        nonexistentProducts = [],
        dropiDetailsBaseUrl = '',
        country = null,
        workerName = 'scraper',
        imgBaseUrl = DEFAULT_DROPI_IMG_URL,
        lastFinishedRun = undefined,
        categoryIdCache = new Map(),
        sellerIdCache = new Map(),
        now = new Date()
    } = {},
    { inventoryRepository, workerRunRepository } = {}
) => {
    const summary = {
        updatedCount: 0,
        salesCreatedCount: 0,
        zeroingSkippedCount: 0,
        batchWithdrawalSkippedCount: 0,
        redistributedCount: 0,
        createdProductsCount: 0,
        skippedInvalidCount: 0
    };

    const context = { dropiDetailsBaseUrl, country, imgBaseUrl };

    const existingPrep = prepareBatchEntries(existingProducts, context, { isExisting: true });
    const newPrep = prepareBatchEntries(nonexistentProducts, context, { isExisting: false });
    summary.skippedInvalidCount = existingPrep.skippedInvalidCount + newPrep.skippedInvalidCount;

    if (existingPrep.prepared.length === 0 && newPrep.prepared.length === 0) {
        return summary;
    }

    // Resolver vendedores antes de diffExistingProducts para comparar SellerId directamente
    await ensureUncachedSellers(
        [...existingPrep.prepared, ...newPrep.prepared],
        sellerIdCache,
        inventoryRepository
    );

    let existingDiff = null;
    if (existingPrep.prepared.length > 0) {
        assertDependencyMethod(inventoryRepository, 'findExistingProductsForSync', 'inventoryRepository');
        assertDependencyMethod(inventoryRepository, 'applyExistingProductUpdates', 'inventoryRepository');

        let resolvedLastRun = lastFinishedRun;
        if (resolvedLastRun === undefined) {
            assertDependencyMethod(workerRunRepository, 'getLastFinishedRun', 'workerRunRepository');
            resolvedLastRun = await workerRunRepository.getLastFinishedRun(workerName);
        }

        const existingIds = existingPrep.prepared.map((item) => item.id);
        const existingRows = await inventoryRepository.findExistingProductsForSync(existingIds);
        const existingById = new Map(existingRows.map((row) => [row.id, row]));

        existingDiff = diffExistingProducts({
            preparedExisting: existingPrep.prepared,
            existingById,
            sellerIdCache,
            lastFinishedRun: resolvedLastRun,
            now
        });
    }

    // Solo consultar/asegurar categorías para productos nuevos o existentes cuyas categorías cambiaron
    const neededCategoryNames = [];
    if (existingDiff) {
        for (const change of existingDiff.pendingCategoryChanges) {
            neededCategoryNames.push(...change.categoryNames);
        }
    }
    for (const item of newPrep.prepared) {
        neededCategoryNames.push(...item.categories);
    }

    if (neededCategoryNames.length > 0) {
        await ensureUncachedCategories(neededCategoryNames, categoryIdCache, inventoryRepository);
    }

    if (existingDiff) {
        const categoryReplacements = existingDiff.pendingCategoryChanges.map(
            ({ productId, categoryNames }) => ({
                productId,
                categoryIds: resolveCategoryIds(categoryNames, categoryIdCache)
            })
        );

        const hasMutations =
            existingDiff.productUpdates.length > 0 ||
            existingDiff.stockUpdates.length > 0 ||
            existingDiff.variationReplacements.length > 0 ||
            categoryReplacements.length > 0 ||
            existingDiff.salesToCreate.length > 0;

        if (hasMutations) {
            await inventoryRepository.applyExistingProductUpdates({
                productUpdates: existingDiff.productUpdates,
                stockUpdates: existingDiff.stockUpdates,
                variationReplacements: existingDiff.variationReplacements,
                categoryReplacements,
                salesToCreate: existingDiff.salesToCreate
            });
        }

        Object.assign(summary, existingDiff.summary);
    }

    if (newPrep.prepared.length > 0) {
        assertDependencyMethod(inventoryRepository, 'createProductsWithDetails', 'inventoryRepository');

        const preparedWithCategoryIds = newPrep.prepared.map((item) => ({
            ...item,
            sellerId: resolveCachedSellerId(item.seller, sellerIdCache),
            matchedCategoryIds: resolveCategoryIds(item.categories, categoryIdCache)
        }));

        const created = await inventoryRepository.createProductsWithDetails(preparedWithCategoryIds);
        summary.createdProductsCount = Array.isArray(created) ? created.length : newPrep.prepared.length;
    }

    return summary;
};

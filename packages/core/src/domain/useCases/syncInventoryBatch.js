import {
    DEFAULT_DROPI_IMG_URL,
    buildGalleryImageList,
    compareCategories,
    extractDropiTotalStock,
    slugifyProductName,
    validateDropiProduct,
    validateStockUpdate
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

const redistributeOfflineSales = async ({
    productId,
    soldAmount,
    lastCheck,
    hoursOffline,
    salesRepository
}) => {
    const daysOffline = Math.max(1, Math.floor(hoursOffline / HOURS_PER_DAY));
    const dailyQty = Math.min(Math.floor(soldAmount / daysOffline), MAX_DAILY_OFFLINE_SALES);
    const remainder = Math.min(soldAmount % daysOffline, MAX_DAILY_OFFLINE_SALES);

    let created = 0;
    for (let i = 0; i < daysOffline; i++) {
        const retroactiveDate = new Date(lastCheck.getTime() + (i + 1) * MS_PER_DAY);
        const qtyForDay = dailyQty + (i === daysOffline - 1 ? remainder : 0);
        if (qtyForDay > 0) {
            await salesRepository.createSale({
                ProductId: productId,
                quantitySold: qtyForDay,
                saleDate: retroactiveDate
            });
            created += 1;
        }
    }
    return created;
};

const recordStockDecrease = async ({
    productId,
    stockInfo,
    safeStock,
    lastFinishedRun,
    now,
    salesRepository
}) => {
    const soldAmount = stockInfo.quantity - safeStock;
    const isDepletionAdjustment =
        safeStock <= DEPLETION_MAX_NEW_STOCK && stockInfo.quantity >= DEPLETION_MIN_PREVIOUS_STOCK;

    if (isDepletionAdjustment) {
        return { zeroingSkippedCount: 1 };
    }

    const lastCheck = resolveLastCheckTimestamp(lastFinishedRun, stockInfo.updatedAt, now);
    const hoursOffline = Math.max(0, (now.getTime() - lastCheck.getTime()) / MS_PER_HOUR);

    if (hoursOffline > OFFLINE_THRESHOLD_HOURS) {
        const created = await redistributeOfflineSales({
            productId,
            soldAmount,
            lastCheck,
            hoursOffline,
            salesRepository
        });
        return { salesCreatedCount: created, redistributedCount: 1 };
    }

    const maxAllowedSales = Math.max(
        MAX_SINGLE_CHECK_ORGANIC_SALES,
        Math.ceil(Math.max(1, hoursOffline)) * MAX_HOURLY_ORGANIC_SALES
    );

    if (soldAmount > maxAllowedSales) {
        return { batchWithdrawalSkippedCount: 1 };
    }

    await salesRepository.createSale({
        ProductId: productId,
        quantitySold: soldAmount,
        saleDate: now
    });
    return { salesCreatedCount: 1 };
};

const processExistingProducts = async (
    existingProductsWithStock,
    { inventoryRepository, salesRepository, workerRunRepository, now, workerName }
) => {
    const summary = {
        updatedCount: 0,
        salesCreatedCount: 0,
        zeroingSkippedCount: 0,
        batchWithdrawalSkippedCount: 0,
        redistributedCount: 0,
        skippedInvalidCount: 0
    };

    const productIds = existingProductsWithStock.map((p) => p.id);
    const existingStocks = await inventoryRepository.findStocksByProductIds(productIds);
    const stocksByProductId = new Map(existingStocks.map((item) => [item.ProductId, item]));
    const lastFinishedRun = await workerRunRepository.getLastFinishedRun(workerName);

    for (const { id, stock } of existingProductsWithStock) {
        const parsed = stock !== null && stock !== undefined ? parseInt(stock, 10) : 0;
        const safeStock = Number.isNaN(parsed) ? 0 : parsed;

        try {
            validateStockUpdate(id, safeStock);
        } catch {
            summary.skippedInvalidCount += 1;
            continue;
        }

        const stockInfo = stocksByProductId.get(id);
        if (!stockInfo || stockInfo.quantity === safeStock) continue;

        if (stockInfo.quantity > safeStock) {
            const delta = await recordStockDecrease({
                productId: id,
                stockInfo,
                safeStock,
                lastFinishedRun,
                now,
                salesRepository
            });
            summary.salesCreatedCount += delta.salesCreatedCount || 0;
            summary.zeroingSkippedCount += delta.zeroingSkippedCount || 0;
            summary.batchWithdrawalSkippedCount += delta.batchWithdrawalSkippedCount || 0;
            summary.redistributedCount += delta.redistributedCount || 0;
        }

        await inventoryRepository.updateStockQuantity(stockInfo, safeStock);
        summary.updatedCount += 1;
    }

    return summary;
};

const matchProductCategories = (rawCategories, categoriesArray, fallbackCategory) => {
    if (!Array.isArray(rawCategories) || rawCategories.length === 0) {
        return [];
    }

    const matchedIds = [];
    const seenIds = new Set();

    for (const category of rawCategories) {
        const match =
            categoriesArray.find(({ name }) => compareCategories(name, category.name)) || fallbackCategory;
        if (match && !seenIds.has(match.id)) {
            seenIds.add(match.id);
            matchedIds.push(match.id);
        }
    }

    return matchedIds;
};

const prepareNewProducts = (
    nonexistentProducts,
    categoriesArray,
    { dropiDetailsBaseUrl, country, imgBaseUrl }
) => {
    const fallbackCategory = categoriesArray.find(({ name }) => name === 'Otros' || name === 'Otro');

    const prepared = [];
    let skippedInvalidCount = 0;

    for (const raw of nonexistentProducts) {
        const totalStock = extractDropiTotalStock(raw);
        const safeSalePrice =
            raw.sale_price !== null && raw.sale_price !== undefined ? parseFloat(raw.sale_price) : 0;
        const safeSuggestedPrice =
            raw.suggested_price !== null && raw.suggested_price !== undefined
                ? parseFloat(raw.suggested_price)
                : 0;

        try {
            validateDropiProduct(raw.id, raw.name, totalStock);
        } catch {
            skippedInvalidCount += 1;
            continue;
        }

        const matchedCategoryIds = matchProductCategories(raw.categories, categoriesArray, fallbackCategory);

        prepared.push({
            dropiId: raw.id,
            name: raw.name,
            stock: totalStock,
            image: buildGalleryImageList(raw.gallery, imgBaseUrl),
            sale_price: Number.isNaN(safeSalePrice) ? 0 : safeSalePrice,
            suggested_price: Number.isNaN(safeSuggestedPrice) ? 0 : safeSuggestedPrice,
            url: `${dropiDetailsBaseUrl}${raw.id}/${slugifyProductName(raw.name)}`,
            country,
            matchedCategoryIds
        });
    }

    return { prepared, skippedInvalidCount };
};

/**
 * Sincroniza lotes de productos Dropi existentes y nuevos aplicando reglas antianomalías
 * (ceros de inventario, límite de velocidad orgánica y redistribución retroactiva vía WorkerRun).
 *
 * @param {object} [params={}] - Lote de productos existentes/nuevos y contexto del worker.
 * @param {object} deps - Repositorios inyectados.
 * @returns {Promise<object>} Contadores resumen de sincronización.
 */
export const syncInventoryBatch = async (
    {
        existingProductsWithStock = [],
        nonexistentProducts = [],
        dropiDetailsBaseUrl = '',
        country = null,
        workerName = 'scraper',
        imgBaseUrl = DEFAULT_DROPI_IMG_URL,
        now = new Date()
    } = {},
    { inventoryRepository, salesRepository, workerRunRepository } = {}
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

    if (existingProductsWithStock.length > 0) {
        assertDependencyMethod(inventoryRepository, 'findStocksByProductIds', 'inventoryRepository');
        assertDependencyMethod(inventoryRepository, 'updateStockQuantity', 'inventoryRepository');
        assertDependencyMethod(salesRepository, 'createSale', 'salesRepository');
        assertDependencyMethod(workerRunRepository, 'getLastFinishedRun', 'workerRunRepository');

        const existingSummary = await processExistingProducts(existingProductsWithStock, {
            inventoryRepository,
            salesRepository,
            workerRunRepository,
            now,
            workerName
        });
        Object.assign(summary, existingSummary);
    }

    if (nonexistentProducts.length > 0) {
        assertDependencyMethod(inventoryRepository, 'findAllCategories', 'inventoryRepository');
        assertDependencyMethod(
            inventoryRepository,
            'createProductsWithStockAndCategories',
            'inventoryRepository'
        );

        const categoriesArray = await inventoryRepository.findAllCategories();
        const { prepared, skippedInvalidCount } = prepareNewProducts(nonexistentProducts, categoriesArray, {
            dropiDetailsBaseUrl,
            country,
            imgBaseUrl
        });
        summary.skippedInvalidCount += skippedInvalidCount;

        if (prepared.length > 0) {
            const created = await inventoryRepository.createProductsWithStockAndCategories(prepared);
            summary.createdProductsCount = Array.isArray(created) ? created.length : prepared.length;
        }
    }

    return summary;
};

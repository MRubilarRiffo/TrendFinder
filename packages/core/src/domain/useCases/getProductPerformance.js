import { NotFoundError } from '../errors/NotFoundError.js';
import {
    calculateTrendGrowth,
    calculateBreakoutMetrics,
    calculateDropScore
} from '../math/salesCalculations.js';
import { calculateSuggestedPrices, parseFinancialParams } from '../math/financialCalculations.js';
import { buildProductStatusFlags, mapProductVariation } from './shared/productMapper.js';
import {
    MS_PER_DAY,
    buildUtcDateKeys,
    toUtcDateKey,
    toUtcEndOfDay,
    toUtcStartOfDay
} from './shared/utcDate.js';
import {
    assertDependencyMethod,
    parseIsoDateUtc,
    validateDateRange,
    validatePositiveInteger
} from './shared/validators.js';

const DEFAULT_EVALUATION_OFFSET_DAYS = 29;
const round2 = (value) => Math.round(value * 100) / 100;

/**
 * Resuelve la ventana de evaluación UTC para la analítica de desempeño de un producto.
 *
 * @param {string} [startDate] - Fecha de inicio opcional (YYYY-MM-DD).
 * @param {string} [endDate] - Fecha de fin opcional (YYYY-MM-DD).
 * @param {Date} [referenceNow=new Date()] - Fecha de referencia cuando no se especifica rango.
 * @returns {{ start: Date, end: Date, daysEvaluated: number, midDateLimit: Date }} Ventana UTC normalizada.
 */
export const resolveEvaluationPeriod = (startDate, endDate, referenceNow = new Date()) => {
    validateDateRange(startDate, endDate);

    const end = endDate
        ? toUtcEndOfDay(parseIsoDateUtc(endDate, 'endDate').date)
        : toUtcEndOfDay(referenceNow);

    let start = toUtcStartOfDay(end);
    start.setUTCDate(start.getUTCDate() - DEFAULT_EVALUATION_OFFSET_DAYS);

    if (startDate) {
        start = parseIsoDateUtc(startDate, 'startDate').date;
    }

    const timeDiff = end.getTime() - start.getTime();
    const daysEvaluated = Math.max(1, Math.round(timeDiff / MS_PER_DAY));
    const midDateLimit = new Date(start.getTime() + timeDiff / 2);

    return { start, end, daysEvaluated, midDateLimit };
};

const aggregateProductSales = (productSales, midDateLimit) => {
    let totalQuantitySold = 0;
    let recentSalesCount = 0;
    let oldSalesCount = 0;
    const salesHistoryMap = {};

    if (!Array.isArray(productSales) || productSales.length === 0) {
        return { totalQuantitySold, recentSalesCount, oldSalesCount, salesHistoryMap };
    }

    const sortedSales = [...productSales].sort((a, b) => new Date(a.saleDate) - new Date(b.saleDate));

    for (const sale of sortedSales) {
        const saleDate = new Date(sale.saleDate);
        const qty = sale.quantitySold;

        totalQuantitySold += qty;

        if (saleDate >= midDateLimit) {
            recentSalesCount += qty;
        } else {
            oldSalesCount += qty;
        }

        const dateKey = toUtcDateKey(saleDate);
        salesHistoryMap[dateKey] = (salesHistoryMap[dateKey] || 0) + qty;
    }

    return { totalQuantitySold, recentSalesCount, oldSalesCount, salesHistoryMap };
};

const buildSalesHistory = (start, end, salesHistoryMap) => {
    let maxDailySales = 0;
    const salesHistory = buildUtcDateKeys(start, end).map((date) => {
        const quantity = salesHistoryMap[date] || 0;
        if (quantity > maxDailySales) maxDailySales = quantity;
        return { date, quantity };
    });

    return { salesHistory, maxDailySales };
};

/**
 * Calcula métricas integrales de desempeño, variaciones e historial diario real para un producto.
 *
 * @param {object} [params={}] - Identificador del producto, rango de fechas, país y parámetros financieros.
 * @param {object} deps - Repositorios inyectados.
 * @returns {Promise<object>} Detalle de producto (con variations), periodo, métricas, finanzas e historial diario.
 */
export const getProductPerformance = async (
    {
        productId,
        startDate = undefined,
        endDate = undefined,
        country = null,
        now = new Date(),
        financialParams = {}
    } = {},
    { productPerformanceRepository } = {}
) => {
    const validId = validatePositiveInteger(productId, 'productId');
    const validatedFinancialParams = parseFinancialParams(financialParams);
    const { start, end, daysEvaluated, midDateLimit } = resolveEvaluationPeriod(startDate, endDate, now);

    assertDependencyMethod(
        productPerformanceRepository,
        'findProductPerformance',
        'productPerformanceRepository'
    );

    const products = await productPerformanceRepository.findProductPerformance(validId, start, end, country);

    if (!products || products.length === 0) {
        throw new NotFoundError('Producto no encontrado o sin datos');
    }

    const product = products[0];
    const price = parseFloat(product.sale_price) || 0;
    const effectiveCountry = product.country || country;
    const financial = calculateSuggestedPrices(price, validatedFinancialParams);

    const { totalQuantitySold, recentSalesCount, oldSalesCount, salesHistoryMap } = aggregateProductSales(
        product.ProductSales,
        midDateLimit
    );

    const totalRevenue = round2(totalQuantitySold * financial.cod.suggestedPrice);
    const { salesHistory, maxDailySales } = buildSalesHistory(start, end, salesHistoryMap);

    const trendGrowth = calculateTrendGrowth(recentSalesCount, oldSalesCount);
    const { isBreakout } = calculateBreakoutMetrics(
        recentSalesCount,
        oldSalesCount,
        Math.floor(daysEvaluated / 2)
    );

    const currentStock = product.Stock ? product.Stock.quantity : 0;
    const dropScore = calculateDropScore({
        salePrice: price,
        suggestedPriceCod: financial.cod.suggestedPrice,
        trendGrowth,
        totalQuantitySold,
        periodDays: daysEvaluated,
        isBreakout
    });
    const statusFlags = buildProductStatusFlags({
        trendGrowth,
        salePrice: price,
        country: effectiveCountry,
        stock: currentStock
    });
    const variations = Array.isArray(product.ProductVariations)
        ? product.ProductVariations.map(mapProductVariation)
        : [];

    const seller = product.Seller
        ? {
              id: product.Seller.id,
              dropiId: product.Seller.dropiId,
              name: product.Seller.name,
              storeName: product.Seller.storeName ?? null,
              badge: product.Seller.badge ?? null,
              planName: product.Seller.planName ?? null
          }
        : null;

    return {
        product: {
            id: product.id,
            dropiId: product.dropiId,
            name: product.name,
            country: product.country,
            image: product.image,
            url: product.url,
            stock: currentStock,
            rawPrice: price,
            variations,
            seller
        },
        period: {
            startDate: toUtcDateKey(start),
            endDate: toUtcDateKey(end),
            daysEvaluated
        },
        metrics: {
            dropScore,
            ...statusFlags,
            trendGrowthPercentage: Math.round(trendGrowth),
            isBreakout,
            totalQuantitySold,
            totalRevenue,
            maxDailySales
        },
        financialBreakdown: financial,
        salesHistory
    };
};

import { NotFoundError } from '../errors/NotFoundError.js';
import {
    calculateSalesAverage,
    calculateTrendGrowth,
    calculateBreakoutMetrics,
    calculateDropScore,
    winsorizeDailySales
} from '../math/salesCalculations.js';
import { calculateSuggestedPrices } from '../math/financialCalculations.js';
import { buildProductStatusFlags } from './shared/productMapper.js';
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
    const midDateLimit = new Date(start.getTime() + (timeDiff / 2));

    return { start, end, daysEvaluated, midDateLimit };
};

const aggregateProductSales = (productSales, price, midDateLimit) => {
    let totalQuantitySold = 0;
    let totalRevenue = 0;
    let recentSalesCount = 0;
    let oldSalesCount = 0;
    const salesHistoryMap = {};

    if (!Array.isArray(productSales) || productSales.length === 0) {
        return { totalQuantitySold, totalRevenue, recentSalesCount, oldSalesCount, salesHistoryMap };
    }

    const sortedSales = [...productSales].sort(
        (a, b) => new Date(a.saleDate) - new Date(b.saleDate)
    );

    for (const sale of sortedSales) {
        const saleDate = new Date(sale.saleDate);
        const qty = sale.quantitySold;

        totalQuantitySold += qty;
        totalRevenue += qty * price;

        if (saleDate >= midDateLimit) {
            recentSalesCount += qty;
        } else {
            oldSalesCount += qty;
        }

        const dateKey = toUtcDateKey(saleDate);
        salesHistoryMap[dateKey] = (salesHistoryMap[dateKey] || 0) + qty;
    }

    return { totalQuantitySold, totalRevenue, recentSalesCount, oldSalesCount, salesHistoryMap };
};

const buildWinsorizedSalesHistory = (start, end, salesHistoryMap) => {
    const dateKeys = buildUtcDateKeys(start, end);
    const rawQuantities = dateKeys.map((dateKey) => salesHistoryMap[dateKey] || 0);
    const cleanQuantities = winsorizeDailySales(rawQuantities);

    const salesHistory = dateKeys.map((date, idx) => ({
        date,
        quantity: cleanQuantities[idx]
    }));
    const maxDailySales = cleanQuantities.length > 0 ? Math.max(...cleanQuantities) : 0;

    return { salesHistory, maxDailySales };
};

/**
 * Calcula métricas integrales de desempeño e historial diario winsorizado para un producto.
 *
 * @param {object} [params={}] - Identificador del producto, rango de fechas y país opcional.
 * @param {object} deps - Repositorios inyectados.
 * @returns {Promise<object>} Detalle de producto, periodo, métricas, finanzas e historial diario.
 */
export const getProductPerformance = async (
    { productId, startDate = undefined, endDate = undefined, country = null, now = new Date() } = {},
    { productPerformanceRepository } = {}
) => {
    const validId = validatePositiveInteger(productId, 'productId');
    assertDependencyMethod(productPerformanceRepository, 'findProductPerformance', 'productPerformanceRepository');

    const { start, end, daysEvaluated, midDateLimit } = resolveEvaluationPeriod(startDate, endDate, now);
    const products = await productPerformanceRepository.findProductPerformance(validId, start, end, country);

    if (!products || products.length === 0) {
        throw new NotFoundError('Producto no encontrado o sin datos');
    }

    const product = products[0];
    const price = parseFloat(product.sale_price) || 0;
    const effectiveCountry = product.country || country;
    const financial = calculateSuggestedPrices(price, { country: effectiveCountry });

    const {
        totalQuantitySold,
        totalRevenue,
        recentSalesCount,
        oldSalesCount,
        salesHistoryMap
    } = aggregateProductSales(product.ProductSales, price, midDateLimit);

    const { salesHistory, maxDailySales } = buildWinsorizedSalesHistory(start, end, salesHistoryMap);

    const salesAverage = calculateSalesAverage({
        totalQuantitySold,
        daysEvaluated,
        productSales: product.ProductSales,
        start,
        end,
        createdAt: product.createdAt
    });

    const trendGrowth = calculateTrendGrowth(recentSalesCount, oldSalesCount);
    const { isBreakout, breakoutScore } = calculateBreakoutMetrics(
        recentSalesCount,
        oldSalesCount,
        Math.floor(daysEvaluated / 2)
    );

    const totalProfitCod = totalQuantitySold * financial.cod.weightedProfit;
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

    return {
        product: {
            id: product.id,
            dropiId: product.dropiId,
            name: product.name,
            country: product.country,
            image: product.image,
            url: product.url,
            stock: currentStock,
            rawPrice: price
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
            breakoutScore,
            totalQuantitySold,
            totalRevenue,
            totalProfit: totalProfitCod,
            salesAverage,
            maxDailySales
        },
        financialBreakdown: financial,
        salesHistory
    };
};

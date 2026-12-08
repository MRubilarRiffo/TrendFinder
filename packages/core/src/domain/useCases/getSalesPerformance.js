import { ValidationError } from '../errors/ValidationError.js';
import { parseFinancialParams } from '../math/financialCalculations.js';
import {
    calculateBreakoutMetrics,
    calculateTrendGrowth,
    winsorizeDailySales
} from '../math/salesCalculations.js';
import { buildSalesPerformanceRow } from './shared/productMapper.js';
import { MS_PER_DAY, buildUtcDateKeys, toUtcEndOfDay, toUtcStartOfDay } from './shared/utcDate.js';
import {
    assertDependencyMethod,
    clampLimit,
    parseIsoDateUtc,
    validateDateRange,
    validateDecodedCursor
} from './shared/validators.js';

export const VALID_SALES_PERIODS = [1, 7, 15, 30];

export const SALES_SORT_OPTIONS = {
    profit: 'totalProfit',
    sales: 'totalQuantitySold',
    revenue: 'totalRevenue',
    performance: 'performanceRate',
    trend: 'trendGrowth',
    breakout: 'breakoutScore'
};

const resolveSalesWindow = ({ days, startDate, endDate, now }) => {
    const hasCustomStart = startDate !== undefined && startDate !== null && startDate !== '';
    const hasCustomEnd = endDate !== undefined && endDate !== null && endDate !== '';

    if (hasCustomStart || hasCustomEnd) {
        if (!hasCustomStart || !hasCustomEnd) {
            throw new ValidationError('Both startDate and endDate are required for custom date ranges');
        }
        validateDateRange(startDate, endDate);

        const start = parseIsoDateUtc(startDate, 'startDate').date;
        const end = toUtcEndOfDay(parseIsoDateUtc(endDate, 'endDate').date);
        const timeDiff = end.getTime() - start.getTime();
        const periodDays = Math.max(1, Math.round(timeDiff / MS_PER_DAY));
        const midDate = new Date(start.getTime() + timeDiff / 2);

        return { start, end, midDate, periodDays, startDate, endDate };
    }

    const periodDays = Number(days);
    if (!Number.isInteger(periodDays) || !VALID_SALES_PERIODS.includes(periodDays)) {
        throw new ValidationError(`Invalid period. Allowed values: ${VALID_SALES_PERIODS.join(', ')}`);
    }

    const end = toUtcEndOfDay(now);
    const start = toUtcStartOfDay(end);
    start.setUTCDate(start.getUTCDate() - (periodDays - 1));
    const timeDiff = end.getTime() - start.getTime();
    const midDate = new Date(start.getTime() + timeDiff / 2);

    return { start, end, midDate, periodDays, startDate: null, endDate: null };
};

const paginatePerformanceRows = (rows, { orderColumn, limit, cursorData }) => {
    const isPrev = cursorData?.dir === 'prev';

    let filtered = rows;
    if (cursorData) {
        const { value, id } = cursorData;
        filtered = rows.filter((row) => {
            const metricVal = Number(row.metrics[orderColumn]) || 0;
            if (isPrev) {
                return metricVal > value || (metricVal === value && row.id < id);
            }
            return metricVal < value || (metricVal === value && row.id > id);
        });
    }

    filtered.sort((a, b) => {
        const diff = (Number(b.metrics[orderColumn]) || 0) - (Number(a.metrics[orderColumn]) || 0);
        if (diff !== 0) return isPrev ? -diff : diff;
        return isPrev ? b.id - a.id : a.id - b.id;
    });

    const hasMore = filtered.length > limit;
    const paged = hasMore ? filtered.slice(0, limit) : filtered;
    if (isPrev) paged.reverse();

    return { rows: paged, hasMore, isPrev };
};

const buildSparklineMap = (dailyRows) => {
    const sparklineMap = new Map();
    for (const row of dailyRows) {
        const productId = Number(row.ProductId);
        if (!sparklineMap.has(productId)) {
            sparklineMap.set(productId, {});
        }
        sparklineMap.get(productId)[row.saleDay] = parseInt(row.dailyQty, 10) || 0;
    }
    return sparklineMap;
};

/**
 * Obtiene métricas de desempeño de ventas directamente desde ProductSales (única fuente de verdad)
 * para periodos estándar [1, 7, 15, 30] o rangos personalizados (startDate, endDate),
 * con agregación en PostgreSQL y finanzas calculadas desde Product.sale_price + financialParams.
 *
 * @param {object} [params={}] - Filtros de periodo, ordenamiento, cursor decodificado y parámetros financieros.
 * @param {object} deps - Repositorios inyectados (`salesRepository`).
 * @returns {Promise<object>} Respuesta de dominio paginada sin cursores Base64.
 */
export const getSalesPerformance = async (
    {
        days = 7,
        startDate = undefined,
        endDate = undefined,
        country = null,
        sortBy = 'profit',
        limit = 10,
        cursor = null,
        financialParams = {},
        now = new Date()
    } = {},
    { salesRepository } = {}
) => {
    const orderColumn = SALES_SORT_OPTIONS[sortBy];
    if (!orderColumn) {
        throw new ValidationError(
            `Invalid sortBy criterion. Allowed values: ${Object.keys(SALES_SORT_OPTIONS).join(', ')}`
        );
    }

    const limitInt = clampLimit(limit, 10, 50);
    const cursorData = validateDecodedCursor(cursor);
    const validatedFinancialParams = parseFinancialParams(financialParams);

    const window = resolveSalesWindow({ days, startDate, endDate, now });

    assertDependencyMethod(salesRepository, 'aggregateSalesByDateRange', 'salesRepository');
    assertDependencyMethod(salesRepository, 'findDailySalesForPeriod', 'salesRepository');

    const aggregatedRows = await salesRepository.aggregateSalesByDateRange({
        startDate: window.start,
        endDate: window.end,
        midDate: window.midDate,
        country
    });

    const halfPeriod = Math.floor(window.periodDays / 2);
    const candidateRows = [];

    for (const entry of aggregatedRows) {
        const product = entry.Product;
        if (!product) continue;

        const totalQuantitySold = parseInt(entry.totalQuantitySold, 10) || 0;
        if (totalQuantitySold <= 0) continue;

        const recentSales = parseInt(entry.recentSales, 10) || 0;
        const oldSales = parseInt(entry.oldSales, 10) || 0;
        const trendGrowth = calculateTrendGrowth(recentSales, oldSales);
        const { isBreakout, breakoutScore } = calculateBreakoutMetrics(recentSales, oldSales, halfPeriod);

        candidateRows.push(
            buildSalesPerformanceRow({
                cursorId: product.id,
                product,
                totalQuantitySold,
                trendGrowth,
                breakoutScore,
                isBreakout,
                dailySales: [],
                calculatedAt: window.end,
                periodDays: window.periodDays,
                financialParams: validatedFinancialParams
            })
        );
    }

    const {
        rows: pagedRows,
        hasMore,
        isPrev
    } = paginatePerformanceRows(candidateRows, {
        orderColumn,
        limit: limitInt,
        cursorData
    });

    if (pagedRows.length > 0) {
        const pageProductIds = pagedRows.map((row) => row.product.id);
        const dailyData = await salesRepository.findDailySalesForPeriod({
            startDate: window.start,
            endDate: window.end,
            productIds: pageProductIds
        });

        const sparklineMap = buildSparklineMap(dailyData);
        const dateKeys = buildUtcDateKeys(window.start, window.end);

        for (const row of pagedRows) {
            const productDailyMap = sparklineMap.get(row.product.id) || {};
            const rawDailySales = dateKeys.map((day) => productDailyMap[day] || 0);
            row.metrics.dailySales = winsorizeDailySales(rawDailySales);
        }
    }

    return {
        source: 'product_sale',
        periodDays: window.periodDays,
        startDate: window.startDate,
        endDate: window.endDate,
        orderColumn,
        hasMore,
        isPrev,
        rows: pagedRows
    };
};

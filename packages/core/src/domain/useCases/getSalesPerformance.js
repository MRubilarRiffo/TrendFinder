import { ValidationError } from '../errors/ValidationError.js';
import { parseFinancialParams } from '../math/financialCalculations.js';
import { calculateBreakoutMetrics, calculateTrendGrowth } from '../math/salesCalculations.js';
import { VALID_SALES_PERIODS, resolveSalesWindow } from './shared/dateWindow.js';
import { buildSalesPerformanceRow } from './shared/productMapper.js';
import { buildUtcDateKeys } from './shared/utcDate.js';
import {
    assertDependencyMethod,
    clampLimit,
    validateDecodedCursor,
    validatePositiveInteger
} from './shared/validators.js';

export { VALID_SALES_PERIODS };

export const SALES_SORT_CONFIG = {
    profit: { column: 'totalProfit', dir: 'desc' },
    sales: { column: 'totalQuantitySold', dir: 'desc' },
    sales_asc: { column: 'totalQuantitySold', dir: 'asc' },
    revenue: { column: 'totalRevenue', dir: 'desc' },
    performance: { column: 'performanceRate', dir: 'desc' },
    trend: { column: 'trendGrowth', dir: 'desc' },
    breakout: { column: 'breakoutScore', dir: 'desc' },
    dropScore: { column: 'dropScore', dir: 'desc' }
};

export const SALES_SORT_OPTIONS = Object.fromEntries(
    Object.entries(SALES_SORT_CONFIG).map(([key, config]) => [key, config.column])
);

const paginatePerformanceRows = (rows, { orderColumn, orderDir = 'desc', limit, cursorData }) => {
    const isPrev = cursorData?.dir === 'prev';
    const isAsc = orderDir === 'asc';

    let filtered = rows;
    if (cursorData) {
        const { value, id } = cursorData;
        filtered = rows.filter((row) => {
            const metricVal = Number(row.metrics[orderColumn]) || 0;
            if (isAsc) {
                return isPrev
                    ? metricVal < value || (metricVal === value && row.id < id)
                    : metricVal > value || (metricVal === value && row.id > id);
            }
            return isPrev
                ? metricVal > value || (metricVal === value && row.id < id)
                : metricVal < value || (metricVal === value && row.id > id);
        });
    }

    const sorted = [...filtered].sort((a, b) => {
        const valA = Number(a.metrics[orderColumn]) || 0;
        const valB = Number(b.metrics[orderColumn]) || 0;
        const diff = isAsc ? valA - valB : valB - valA;
        if (diff !== 0) return isPrev ? -diff : diff;
        return isPrev ? b.id - a.id : a.id - b.id;
    });

    const hasMore = sorted.length > limit;
    const paged = hasMore ? sorted.slice(0, limit) : sorted;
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
        sellerId = null,
        sortBy = 'profit',
        limit = 10,
        cursor = null,
        financialParams = {},
        now = new Date()
    } = {},
    { salesRepository } = {}
) => {
    const sortConfig = SALES_SORT_CONFIG[sortBy];
    if (!sortConfig) {
        throw new ValidationError(
            `Invalid sortBy criterion. Allowed values: ${Object.keys(SALES_SORT_OPTIONS).join(', ')}`
        );
    }
    const { column: orderColumn, dir: orderDir } = sortConfig;

    const validSellerId =
        sellerId !== null && sellerId !== undefined ? validatePositiveInteger(sellerId, 'sellerId') : null;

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
        country,
        sellerId: validSellerId
    });

    const halfPeriod = Math.floor(window.periodDays / 2);
    const candidateRows = [];

    for (const entry of aggregatedRows) {
        const product = entry.Product;
        if (!product) continue;

        const totalQuantitySold = parseInt(entry.totalQuantitySold, 10) || 0;
        if (!validSellerId && totalQuantitySold <= 0) continue;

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
        orderDir,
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
            row.metrics.dailySales = dateKeys.map((day) => productDailyMap[day] || 0);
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

import { ValidationError } from '../errors/ValidationError.js';
import { parseFinancialParams } from '../math/financialCalculations.js';
import {
    calculateBreakoutMetrics,
    calculatePerformanceRate,
    calculateTrendGrowth,
    winsorizeDailySales
} from '../math/salesCalculations.js';
import { buildSalesPerformanceRow } from './shared/productMapper.js';
import { MS_PER_DAY, buildUtcDateKeys, toUtcDateKey, toUtcEndOfDay } from './shared/utcDate.js';
import {
    assertDependencyMethod,
    clampLimit,
    parseIsoDateUtc,
    validateDateRange,
    validateDecodedCursor
} from './shared/validators.js';

export const VALID_SALES_PERIODS = [1, 7, 30];

export const SALES_SORT_OPTIONS = {
    profit: 'totalProfit',
    sales: 'totalQuantitySold',
    revenue: 'totalRevenue',
    performance: 'performanceRate',
    trend: 'trendGrowth',
    breakout: 'breakoutScore'
};

const aggregateCustomRangeSales = ({ salesRows, start, end, financialParams }) => {
    const timeDiff = end.getTime() - start.getTime();
    const daysEvaluated = Math.max(1, Math.round(timeDiff / MS_PER_DAY));
    const midDateLimit = new Date(start.getTime() + timeDiff / 2);
    const dateKeys = buildUtcDateKeys(start, end);

    const grouped = new Map();

    for (const row of salesRows) {
        const product = row.Product;
        if (!product) continue;

        const productId = row.ProductId ?? product.id;
        if (!grouped.has(productId)) {
            grouped.set(productId, {
                product,
                totalQuantitySold: 0,
                recentSales: 0,
                oldSales: 0,
                dailyMap: {}
            });
        }

        const bucket = grouped.get(productId);
        const qty = parseInt(row.quantitySold, 10) || 0;
        const saleDate = new Date(row.saleDate);

        bucket.totalQuantitySold += qty;
        if (saleDate.getTime() >= midDateLimit.getTime()) {
            bucket.recentSales += qty;
        } else {
            bucket.oldSales += qty;
        }

        const dayKey = toUtcDateKey(saleDate);
        bucket.dailyMap[dayKey] = (bucket.dailyMap[dayKey] || 0) + qty;
    }

    const rows = [];

    for (const [, entry] of grouped) {
        const { product, totalQuantitySold, recentSales, oldSales, dailyMap } = entry;
        const salePrice = parseFloat(product.sale_price) || 0;
        const suggestedPrice = parseFloat(product.suggested_price) || 0;
        const unitMargin = Math.max(0, suggestedPrice - salePrice);

        const totalRevenue = totalQuantitySold * salePrice;
        const totalProfit = totalQuantitySold * unitMargin;
        const performanceRate = calculatePerformanceRate(totalProfit, totalRevenue);

        const trendGrowth = calculateTrendGrowth(recentSales, oldSales);
        const { isBreakout, breakoutScore } = calculateBreakoutMetrics(
            recentSales,
            oldSales,
            Math.floor(daysEvaluated / 2)
        );

        const rawDailySales = dateKeys.map((day) => dailyMap[day] || 0);
        const dailySales = winsorizeDailySales(rawDailySales);

        rows.push(
            buildSalesPerformanceRow({
                cursorId: product.id,
                product,
                totalQuantitySold,
                totalRevenue,
                totalProfit,
                performanceRate,
                trendGrowth,
                breakoutScore,
                isBreakout,
                dailySales,
                calculatedAt: end,
                periodDays: daysEvaluated,
                financialParams
            })
        );
    }

    return { rows, daysEvaluated };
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

const getCustomRangeSalesPerformance = async (
    { startDate, endDate, country, orderColumn, limitInt, cursorData, financialParams },
    salesRepository
) => {
    validateDateRange(startDate, endDate);
    assertDependencyMethod(salesRepository, 'findSalesByDateRange', 'salesRepository');

    const start = parseIsoDateUtc(startDate, 'startDate').date;
    const end = toUtcEndOfDay(parseIsoDateUtc(endDate, 'endDate').date);

    const salesRows = await salesRepository.findSalesByDateRange({
        startDate: start,
        endDate: end,
        country
    });

    const { rows: aggregatedRows, daysEvaluated } = aggregateCustomRangeSales({
        salesRows,
        start,
        end,
        financialParams
    });

    const { rows, hasMore, isPrev } = paginatePerformanceRows(aggregatedRows, {
        orderColumn,
        limit: limitInt,
        cursorData
    });

    return {
        source: 'product_sale',
        periodDays: daysEvaluated,
        startDate,
        endDate,
        orderColumn,
        hasMore,
        isPrev,
        rows
    };
};

const getSnapshotSalesPerformance = async (
    { days, country, orderColumn, limitInt, cursorData, financialParams },
    salesSnapshotRepository
) => {
    const periodDays = Number(days);
    if (!Number.isInteger(periodDays) || !VALID_SALES_PERIODS.includes(periodDays)) {
        throw new ValidationError(`Invalid period. Allowed values: ${VALID_SALES_PERIODS.join(', ')}`);
    }

    assertDependencyMethod(salesSnapshotRepository, 'findSalesPerformance', 'salesSnapshotRepository');

    const { snapshots, hasMore, isPrev } = await salesSnapshotRepository.findSalesPerformance({
        periodDays,
        country,
        orderColumn,
        limit: limitInt,
        cursorData
    });

    const rows = snapshots.map((snapshot) =>
        buildSalesPerformanceRow({
            cursorId: snapshot.id,
            product: snapshot.Product,
            totalQuantitySold: snapshot.totalQuantitySold,
            totalRevenue: snapshot.totalRevenue,
            totalProfit: snapshot.totalProfit,
            performanceRate: snapshot.performanceRate,
            trendGrowth: snapshot.trendGrowth,
            breakoutScore: snapshot.breakoutScore,
            isBreakout: snapshot.isBreakout,
            dailySales: snapshot.dailySales,
            calculatedAt: snapshot.calculatedAt,
            periodDays,
            financialParams
        })
    );

    return {
        source: 'snapshot',
        periodDays,
        startDate: null,
        endDate: null,
        orderColumn,
        hasMore,
        isPrev,
        rows
    };
};

/**
 * Obtiene métricas de desempeño de ventas separadas estrictamente por fuente de datos:
 * - Periodos estándar [1, 7, 30] leen únicamente desde SalesSnapshotRepository.
 * - Rangos personalizados (startDate, endDate) leen únicamente desde SalesRepository (ProductSale).
 *
 * @param {object} [params={}] - Filtros de periodo, ordenamiento, cursor decodificado y parámetros financieros.
 * @param {object} deps - Repositorios inyectados.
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
        financialParams = {}
    } = {},
    { salesSnapshotRepository, salesRepository } = {}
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

    const hasCustomStart = startDate !== undefined && startDate !== null && startDate !== '';
    const hasCustomEnd = endDate !== undefined && endDate !== null && endDate !== '';

    if (hasCustomStart || hasCustomEnd) {
        if (!hasCustomStart || !hasCustomEnd) {
            throw new ValidationError('Both startDate and endDate are required for custom date ranges');
        }
        return getCustomRangeSalesPerformance(
            {
                startDate,
                endDate,
                country,
                orderColumn,
                limitInt,
                cursorData,
                financialParams: validatedFinancialParams
            },
            salesRepository
        );
    }

    return getSnapshotSalesPerformance(
        {
            days,
            country,
            orderColumn,
            limitInt,
            cursorData,
            financialParams: validatedFinancialParams
        },
        salesSnapshotRepository
    );
};

import {
    calculateBreakoutMetrics,
    calculatePerformanceRate,
    calculateTrendGrowth,
    winsorizeDailySales
} from '../math/salesCalculations.js';
import { buildUtcDateKeys, toUtcStartOfDay } from './shared/utcDate.js';
import { assertDependencyMethod } from './shared/validators.js';

export const SNAPSHOT_PERIODS = [1, 7, 30];

const buildSparklineMap = (dailyData) => {
    const sparklineMap = new Map();
    for (const row of dailyData) {
        if (!sparklineMap.has(row.ProductId)) {
            sparklineMap.set(row.ProductId, {});
        }
        sparklineMap.get(row.ProductId)[row.saleDay] = parseInt(row.dailyQty, 10) || 0;
    }
    return sparklineMap;
};

const mapAggregatedRowToSnapshot = (row, { period, dateKeys, sparklineMap, endDate }) => {
    const totalProfit = parseFloat(row.totalProfit) || 0;
    const totalRevenue = parseFloat(row.totalRevenue) || 0;
    const recentSales = parseInt(row.recentSales, 10) || 0;
    const oldSales = parseInt(row.oldSales, 10) || 0;

    const productDailyMap = sparklineMap.get(row.ProductId) || {};
    const dailySales = dateKeys.map((dateKey) => productDailyMap[dateKey] || 0);

    const trendGrowth = calculateTrendGrowth(recentSales, oldSales);
    const { isBreakout, breakoutScore } = calculateBreakoutMetrics(
        recentSales,
        oldSales,
        Math.floor(period / 2)
    );

    return {
        ProductId: row.ProductId,
        periodDays: period,
        totalQuantitySold: parseInt(row.totalQuantitySold, 10) || 0,
        totalProfit,
        totalRevenue,
        performanceRate: calculatePerformanceRate(totalProfit, totalRevenue),
        trendGrowth,
        breakoutScore,
        isBreakout,
        calculatedAt: endDate,
        dailySales: winsorizeDailySales(dailySales)
    };
};

/**
 * Calcula snapshots de ventas a medianoche UTC cerrada para ventanas de 1, 7 y 30 días
 * con winsorización de Tukey sobre las series diarias, persistiendo mediante repositorios.
 *
 * @param {object} [params={}] - Fecha de referencia y periodos a construir.
 * @param {Date} [params.now=new Date()] - Marca de tiempo actual.
 * @param {number[]} [params.periods=SNAPSHOT_PERIODS] - Ventanas en días a procesar.
 * @param {object} deps - Repositorios inyectados.
 * @returns {Promise<{ calculatedAt: Date, periods: Record<number, number> }>} Resumen de snapshots generados.
 */
export const buildSalesSnapshots = async (
    { now = new Date(), periods = SNAPSHOT_PERIODS } = {},
    { salesRepository, salesSnapshotRepository } = {}
) => {
    assertDependencyMethod(salesRepository, 'aggregateSalesForPeriod', 'salesRepository');
    assertDependencyMethod(salesRepository, 'findDailySalesForPeriod', 'salesRepository');
    assertDependencyMethod(salesSnapshotRepository, 'replaceSnapshotsForPeriod', 'salesSnapshotRepository');

    const endDate = toUtcStartOfDay(now);
    const periodCounts = {};

    for (const period of periods) {
        const startDate = new Date(endDate);
        startDate.setUTCDate(endDate.getUTCDate() - period);

        const midDate = new Date(endDate);
        midDate.setUTCDate(endDate.getUTCDate() - Math.floor(period / 2));

        const [aggregatedData, dailyData] = await Promise.all([
            salesRepository.aggregateSalesForPeriod({ startDate, endDate, midDate }),
            salesRepository.findDailySalesForPeriod({ startDate, endDate })
        ]);

        const sparklineMap = buildSparklineMap(dailyData);
        const dateKeys = buildUtcDateKeys(startDate, endDate);
        const snapshots = aggregatedData.map((row) =>
            mapAggregatedRowToSnapshot(row, { period, dateKeys, sparklineMap, endDate })
        );

        await salesSnapshotRepository.replaceSnapshotsForPeriod(period, snapshots);
        periodCounts[period] = snapshots.length;
    }

    return {
        calculatedAt: endDate,
        periods: periodCounts
    };
};

export const MS_PER_DAY = 1000 * 3600 * 24;

const MAX_TREND_PERCENTAGE = 99999.99;
const MIN_TREND_PERCENTAGE = -99999.99;
const MIN_BREAKOUT_SALES = 2;

const DROPSCORE_WEIGHTS = Object.freeze({
    performance: 0.35,
    volume: 0.35,
    growth: 0.30
});
const MIN_MARGIN_THRESHOLD = 0.2;
const MARGIN_RANGE = 0.6;
const TARGET_DAILY_SALES = 15;
const TARGET_GROWTH_PERCENT = 150;
const DEFAULT_DROPSCORE_PERIOD_DAYS = 7;
const BREAKOUT_BONUS_POINTS = 15;

const MIN_WINSORIZE_SERIES_LENGTH = 4;
const DEFAULT_MIN_OUTLIER_THRESHOLD = 30;
const DEFAULT_IQR_MULTIPLIER = 3;
const MIN_UPPER_FENCE = 15;

const resolveFirstActivityDate = (productSales, createdAt) => {
    if (Array.isArray(productSales) && productSales.length > 0) {
        const timestamps = productSales.map((sale) => new Date(sale.saleDate || sale.createdAt).getTime());
        return new Date(Math.min(...timestamps));
    }
    return createdAt ? new Date(createdAt) : null;
};

const resolveEffectiveDays = ({ daysEvaluated, productSales, start, end, createdAt }) => {
    const fallbackDays = daysEvaluated || 1;
    const referenceDate = resolveFirstActivityDate(productSales, createdAt);
    if (!referenceDate || !start || !end || referenceDate <= start) {
        return fallbackDays;
    }
    const effectiveTimeDiff = end.getTime() - referenceDate.getTime();
    return Math.max(1, Math.ceil(effectiveTimeDiff / MS_PER_DAY));
};

/**
 * Calcula el promedio diario de ventas acotado a la vida activa del producto
 * cuando su primera venta o creación ocurrió después del inicio del periodo.
 *
 * @param {object} params - Parámetros del periodo y ventas del producto.
 * @param {number} params.totalQuantitySold - Total de unidades vendidas.
 * @param {number} params.daysEvaluated - Días nominales de evaluación.
 * @param {Array} [params.productSales=[]] - Registros de ventas del producto.
 * @param {Date} [params.start] - Inicio del periodo evaluado.
 * @param {Date} [params.end] - Fin del periodo evaluado.
 * @param {Date|string|null} [params.createdAt=null] - Fecha de creación del producto.
 * @returns {number} Promedio diario redondeado a 2 decimales.
 */
export const calculateSalesAverage = ({
    totalQuantitySold,
    daysEvaluated,
    productSales = [],
    start,
    end,
    createdAt = null
}) => {
    if (!totalQuantitySold || totalQuantitySold <= 0) return 0;

    const actualDaysEvaluated = resolveEffectiveDays({
        daysEvaluated,
        productSales,
        start,
        end,
        createdAt
    });
    return parseFloat((totalQuantitySold / actualDaysEvaluated).toFixed(2));
};

/**
 * Calcula la tasa de rendimiento porcentual sobre los ingresos totales.
 *
 * @param {number} totalProfit - Utilidad acumulada en el periodo.
 * @param {number} totalRevenue - Ingreso acumulado en el periodo.
 * @returns {number} Porcentaje de rendimiento redondeado a 2 decimales, o 0 si no hay ingresos.
 */
export const calculatePerformanceRate = (totalProfit, totalRevenue) => {
    const profit = parseFloat(totalProfit) || 0;
    const revenue = parseFloat(totalRevenue) || 0;
    if (revenue <= 0) return 0;
    return parseFloat(((profit / revenue) * 100).toFixed(2));
};

/**
 * Calcula el crecimiento porcentual de tendencia comparando ventas recientes contra previas,
 * aplicando suavizado logarítmico cuando el producto parte desde cero ventas previas.
 *
 * @param {number} recentSales - Unidades vendidas en la segunda mitad del periodo.
 * @param {number} oldSales - Unidades vendidas en la primera mitad del periodo.
 * @returns {number} Crecimiento porcentual acotado a [-99999.99, 99999.99].
 */
export const calculateTrendGrowth = (recentSales, oldSales) => {
    if (!recentSales && !oldSales) return 0;

    let trendGrowth = 0;

    if (oldSales > 0) {
        trendGrowth = ((recentSales - oldSales) / oldSales) * 100;
    } else if (recentSales > 0) {
        trendGrowth = 100 * (1 + Math.log10(recentSales));
    }

    const cappedGrowth = Math.min(Math.max(trendGrowth, MIN_TREND_PERCENTAGE), MAX_TREND_PERCENTAGE);
    return parseFloat(cappedGrowth.toFixed(2));
};

/**
 * Detecta productos en despegue (breakout) desde cero ventas previas y calcula su puntaje ponderado.
 *
 * @param {number} recentSales - Ventas recientes.
 * @param {number} oldSales - Ventas previas.
 * @param {number} [daysInactive=0] - Días previos de inactividad.
 * @returns {{ isBreakout: boolean, breakoutScore: number }} Métricas de despegue.
 */
export const calculateBreakoutMetrics = (recentSales, oldSales, daysInactive = 0) => {
    const isBreakout = oldSales === 0 && recentSales >= MIN_BREAKOUT_SALES;

    let breakoutScore = 0;
    if (isBreakout) {
        const inactivityFactor = 1 + Math.log10(Math.max(1, daysInactive));
        breakoutScore = parseFloat((recentSales * inactivityFactor).toFixed(2));
    }

    return { isBreakout, breakoutScore };
};

/**
 * Calcula el índice de viabilidad DropScore estrictamente acotado a [0, 100].
 *
 * @param {object} params - Métricas de entrada para el DropScore.
 * @param {number} params.salePrice - Precio de costo en Dropi.
 * @param {number} params.suggestedPriceCod - Precio de venta sugerido COD.
 * @param {number} params.trendGrowth - Crecimiento porcentual de tendencia.
 * @param {number} params.totalQuantitySold - Total de unidades vendidas.
 * @param {number} params.periodDays - Días del periodo evaluado.
 * @param {boolean} params.isBreakout - Indica si aplica bono de despegue.
 * @returns {number} Entero entre 0 y 100.
 */
export const calculateDropScore = ({
    salePrice,
    suggestedPriceCod,
    trendGrowth,
    totalQuantitySold,
    periodDays,
    isBreakout
}) => {
    const marginCod = suggestedPriceCod > 0 ? (suggestedPriceCod - salePrice) / suggestedPriceCod : 0;
    const pPerf = Math.min(100, Math.max(0, ((marginCod - MIN_MARGIN_THRESHOLD) / MARGIN_RANGE) * 100));

    const trendGrowthVal = parseFloat(trendGrowth) || 0;
    const pGrowth = trendGrowthVal <= 0 ? 0 : Math.min(100, (trendGrowthVal / TARGET_GROWTH_PERCENT) * 100);

    const period = parseInt(periodDays, 10) || DEFAULT_DROPSCORE_PERIOD_DAYS;
    const dailyAverageSales = (parseInt(totalQuantitySold, 10) || 0) / period;
    const pVol = Math.min(100, (dailyAverageSales / TARGET_DAILY_SALES) * 100);

    let computedScore =
        (pPerf * DROPSCORE_WEIGHTS.performance) +
        (pVol * DROPSCORE_WEIGHTS.volume) +
        (pGrowth * DROPSCORE_WEIGHTS.growth);

    if (Boolean(isBreakout)) {
        computedScore += BREAKOUT_BONUS_POINTS;
    }

    return Math.min(100, Math.max(0, Math.round(computedScore)));
};

/**
 * Aplica winsorización por valla superior de Tukey para acotar picos estadísticos aislados
 * sin distorsionar productos ganadores de alto volumen sostenido.
 *
 * @param {number[]} [dailySales=[]] - Serie diaria de unidades vendidas.
 * @param {object} [options={}] - Opciones de umbral mínimo y multiplicador IQR.
 * @returns {number[]} Serie diaria suavizada.
 */
export const winsorizeDailySales = (dailySales = [], options = {}) => {
    if (!Array.isArray(dailySales) || dailySales.length < MIN_WINSORIZE_SERIES_LENGTH) {
        return Array.isArray(dailySales) ? [...dailySales] : [];
    }

    const {
        minOutlierThreshold = DEFAULT_MIN_OUTLIER_THRESHOLD,
        iqrMultiplier = DEFAULT_IQR_MULTIPLIER
    } = options;

    const values = dailySales.map((v) => Math.max(0, parseInt(v, 10) || 0));
    const sorted = [...values].sort((a, b) => a - b);

    const q1 = sorted[Math.floor(sorted.length * 0.25)];
    const q3 = sorted[Math.floor(sorted.length * 0.75)];
    const iqr = q3 - q1;

    const upperFence = Math.max(MIN_UPPER_FENCE, q3 + (iqrMultiplier * Math.max(1, iqr)));

    return values.map((val) => {
        if (val > minOutlierThreshold && val > upperFence) {
            return upperFence;
        }
        return val;
    });
};

import { MS_PER_DAY } from '../../math/salesCalculations.js';

export { MS_PER_DAY };

/**
 * Formatea una fecha a su clave de calendario UTC (YYYY-MM-DD).
 */
export const toUtcDateKey = (date) => {
    const parsed = date instanceof Date ? date : new Date(date);
    return parsed.toISOString().slice(0, 10);
};

/**
 * Normaliza una fecha al inicio exacto del día en UTC (00:00:00.000Z).
 */
export const toUtcStartOfDay = (date) => {
    const parsed = date instanceof Date ? date : new Date(date);
    return new Date(Date.UTC(
        parsed.getUTCFullYear(),
        parsed.getUTCMonth(),
        parsed.getUTCDate(),
        0, 0, 0, 0
    ));
};

/**
 * Normaliza una fecha al fin exacto del día en UTC (23:59:59.999Z).
 */
export const toUtcEndOfDay = (date) => {
    const parsed = date instanceof Date ? date : new Date(date);
    return new Date(Date.UTC(
        parsed.getUTCFullYear(),
        parsed.getUTCMonth(),
        parsed.getUTCDate(),
        23, 59, 59, 999
    ));
};

/**
 * Genera la secuencia continua de claves diarias UTC (YYYY-MM-DD) entre dos fechas.
 *
 * @param {Date|string} startDate - Inicio del rango.
 * @param {Date|string} endDate - Límite superior del rango.
 * @param {object} [options={}] - Opciones de inclusión del límite superior.
 * @param {boolean} [options.inclusive=false] - Si true, incluye días cuya medianoche sea <= endDate.
 * @returns {string[]} Lista ordenada de fechas YYYY-MM-DD.
 */
export const buildUtcDateKeys = (startDate, endDate, { inclusive = false } = {}) => {
    const keys = [];
    const cursor = toUtcStartOfDay(startDate);
    const endTime = endDate instanceof Date ? endDate.getTime() : new Date(endDate).getTime();

    while (inclusive ? cursor.getTime() <= endTime : cursor.getTime() < endTime) {
        keys.push(toUtcDateKey(cursor));
        cursor.setUTCDate(cursor.getUTCDate() + 1);
    }

    return keys;
};

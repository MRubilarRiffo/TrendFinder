import { ValidationError } from '../../errors/ValidationError.js';
import { MS_PER_DAY, toUtcEndOfDay, toUtcStartOfDay } from './utcDate.js';
import { parseIsoDateUtc, validateDateRange } from './validators.js';

export const VALID_SALES_PERIODS = [1, 7, 15, 30];

/**
 * Resuelve la ventana temporal UTC para consultas agregadas de ventas y vendedores,
 * admitiendo periodos estándar [1, 7, 15, 30] o rangos personalizados (startDate, endDate).
 *
 * @param {object} [params={}] - Parámetros de ventana temporal.
 * @param {number|string} [params.days=7] - Cantidad de días del periodo estándar.
 * @param {string} [params.startDate] - Fecha inicial UTC (YYYY-MM-DD) para rango personalizado.
 * @param {string} [params.endDate] - Fecha final UTC (YYYY-MM-DD) para rango personalizado.
 * @param {Date} [params.now=new Date()] - Fecha de referencia para periodos relativos.
 * @returns {{ start: Date, end: Date, midDate: Date, periodDays: number, startDate: string|null, endDate: string|null }}
 */
export const resolveSalesWindow = ({
    days = 7,
    startDate = undefined,
    endDate = undefined,
    now = new Date()
} = {}) => {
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

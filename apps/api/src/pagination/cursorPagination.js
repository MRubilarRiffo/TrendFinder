import { ValidationError } from '@trendfinder/core/domain/errors/ValidationError.js';

/**
 * Codifica el payload de posición de un cursor en un token HTTP Base64.
 *
 * @param {{ value: number, id: number, dir: 'next'|'prev' }} payload - Datos de posición del cursor.
 * @returns {string} Token Base64 opaco para parámetros de consulta HTTP.
 */
export const encodeCursor = ({ value, id, dir }) => {
    return Buffer.from(JSON.stringify({ value, id, dir })).toString('base64');
};

const isValidCursorPayload = (parsed) => {
    if (
        typeof parsed !== 'object' ||
        parsed === null ||
        Array.isArray(parsed) ||
        parsed.value === undefined ||
        parsed.id === undefined ||
        parsed.dir === undefined
    ) {
        return false;
    }

    const value = Number(parsed.value);
    const id = Number(parsed.id);
    const { dir } = parsed;

    return Number.isFinite(value) && Number.isInteger(id) && id > 0 && (dir === 'prev' || dir === 'next');
};

/**
 * Decodifica y valida estrictamente un token de cursor Base64 recibido por consulta HTTP.
 *
 * @param {string|null|undefined} cursor - Token Base64 recibido en query params.
 * @returns {{ value: number, id: number, dir: 'next'|'prev' }|null} Payload validado o null si se omite.
 */
export const decodeCursor = (cursor) => {
    if (!cursor) return null;
    if (typeof cursor !== 'string') {
        throw new ValidationError('Cursor inválido.');
    }

    try {
        const decodedJson = Buffer.from(cursor, 'base64').toString('utf-8');
        const parsed = JSON.parse(decodedJson);

        if (!isValidCursorPayload(parsed)) {
            throw new ValidationError('Cursor inválido.');
        }

        return {
            value: Number(parsed.value),
            id: Number(parsed.id),
            dir: parsed.dir
        };
    } catch (error) {
        if (error instanceof ValidationError) throw error;
        throw new ValidationError('Cursor inválido.');
    }
};

const extractCursorMetricValue = (item, orderColumn) => {
    const raw =
        item?.metrics && orderColumn in item.metrics ? item.metrics[orderColumn] : item?.[orderColumn];
    return parseFloat(raw) || 0;
};

/**
 * Construye los tokens Base64 prevCursor y nextCursor exclusivamente en la capa HTTP.
 *
 * @param {object} [options] - Parámetros de la página actual.
 * @param {Array<object>} [options.results=[]] - Filas devueltas por el caso de uso.
 * @param {string} [options.orderColumn='totalProfit'] - Columna métrica usada para ordenar.
 * @param {boolean} [options.hasMore=false] - Indica si existen más resultados en la dirección consultada.
 * @param {boolean} [options.isPrev=false] - Indica si la consulta actual retrocedió con cursor previo.
 * @param {string|null} [options.currentCursor=null] - Cursor recibido en la petición actual.
 * @returns {{ prevCursor: string|null, nextCursor: string|null }} Cursores de navegación HTTP.
 */
export const buildPaginationCursors = ({
    results = [],
    orderColumn = 'totalProfit',
    hasMore = false,
    isPrev = false,
    currentCursor = null
} = {}) => {
    if (results.length === 0) {
        return { prevCursor: null, nextCursor: null };
    }

    const firstItem = results[0];
    const lastItem = results[results.length - 1];

    const shouldIncludePrev = Boolean(currentCursor) && !(isPrev && !hasMore);
    const prevCursor = shouldIncludePrev
        ? encodeCursor({
              value: extractCursorMetricValue(firstItem, orderColumn),
              id: firstItem.id,
              dir: 'prev'
          })
        : null;

    const hasNext = isPrev || hasMore;
    const nextCursor = hasNext
        ? encodeCursor({
              value: extractCursorMetricValue(lastItem, orderColumn),
              id: lastItem.id,
              dir: 'next'
          })
        : null;

    return { prevCursor, nextCursor };
};

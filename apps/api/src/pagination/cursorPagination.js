import { ValidationError } from '@trendfinder/core/domain/errors/ValidationError.js';

const MAX_CURSOR_STRING_LENGTH = 255;

/**
 * Codifica el payload de posición de un cursor en un token HTTP Base64.
 *
 * @param {{ value: number|string, id: number, dir: 'next'|'prev' }} payload - Datos de posición del cursor.
 * @returns {string} Token Base64 opaco para parámetros de consulta HTTP.
 */
export const encodeCursor = ({ value, id, dir }) => {
    return Buffer.from(JSON.stringify({ value, id, dir })).toString('base64');
};

const parseValidCursorPayload = (parsed, { allowStringValue = false } = {}) => {
    if (
        typeof parsed !== 'object' ||
        parsed === null ||
        Array.isArray(parsed) ||
        parsed.value === undefined ||
        parsed.value === null ||
        parsed.value === '' ||
        typeof parsed.value === 'boolean' ||
        parsed.id === undefined ||
        parsed.id === null ||
        parsed.id === '' ||
        typeof parsed.id === 'boolean' ||
        parsed.dir === undefined
    ) {
        return null;
    }

    const id = Number(parsed.id);
    const { dir } = parsed;

    if (!Number.isInteger(id) || id <= 0 || (dir !== 'prev' && dir !== 'next')) {
        return null;
    }

    if (allowStringValue && typeof parsed.value === 'string') {
        if (parsed.value.length === 0 || parsed.value.length > MAX_CURSOR_STRING_LENGTH) {
            return null;
        }
        return { value: parsed.value, id, dir };
    }

    const value = Number(parsed.value);
    if (!Number.isFinite(value)) {
        return null;
    }

    return { value, id, dir };
};

/**
 * Decodifica y valida estrictamente un token de cursor Base64 recibido por consulta HTTP.
 *
 * @param {string|null|undefined} cursor - Token Base64 recibido en query params.
 * @param {object} [options={}] - Opciones de validación.
 * @param {boolean} [options.allowStringValue=false] - Permite valores string acotados (1..255 caracteres) para ordenamientos alfabéticos.
 * @returns {{ value: number|string, id: number, dir: 'next'|'prev' }|null} Payload validado o null si se omite.
 */
export const decodeCursor = (cursor, { allowStringValue = false } = {}) => {
    if (!cursor) return null;
    if (typeof cursor !== 'string') {
        throw new ValidationError('Cursor inválido.');
    }

    try {
        const decodedJson = Buffer.from(cursor, 'base64').toString('utf-8');
        const parsed = JSON.parse(decodedJson);
        const validated = parseValidCursorPayload(parsed, { allowStringValue });

        if (!validated) {
            throw new ValidationError('Cursor inválido.');
        }

        return validated;
    } catch (error) {
        if (error instanceof ValidationError) throw error;
        throw new ValidationError('Cursor inválido.');
    }
};

const extractCursorMetricValue = (item, orderColumn, allowStringValue = false) => {
    const raw =
        item?.metrics && orderColumn in item.metrics ? item.metrics[orderColumn] : item?.[orderColumn];

    if (allowStringValue && typeof raw === 'string') {
        return raw.slice(0, MAX_CURSOR_STRING_LENGTH);
    }
    if (typeof raw === 'number') {
        return Number.isFinite(raw) ? raw : 0;
    }
    if (typeof raw === 'string' && raw.trim() !== '') {
        const parsed = Number(raw);
        if (Number.isFinite(parsed)) {
            return parsed;
        }
        return raw.slice(0, MAX_CURSOR_STRING_LENGTH);
    }

    return 0;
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
 * @param {boolean} [options.allowStringValue] - Indica si la columna de ordenamiento es alfabética.
 * @returns {{ prevCursor: string|null, nextCursor: string|null }} Cursores de navegación HTTP.
 */
export const buildPaginationCursors = ({
    results = [],
    orderColumn = 'totalProfit',
    hasMore = false,
    isPrev = false,
    currentCursor = null,
    allowStringValue = orderColumn === 'name'
} = {}) => {
    if (results.length === 0) {
        return { prevCursor: null, nextCursor: null };
    }

    const firstItem = results[0];
    const lastItem = results[results.length - 1];

    const shouldIncludePrev = Boolean(currentCursor) && !(isPrev && !hasMore);
    const prevCursor = shouldIncludePrev
        ? encodeCursor({
              value: extractCursorMetricValue(firstItem, orderColumn, allowStringValue),
              id: firstItem.id,
              dir: 'prev'
          })
        : null;

    const hasNext = isPrev || hasMore;
    const nextCursor = hasNext
        ? encodeCursor({
              value: extractCursorMetricValue(lastItem, orderColumn, allowStringValue),
              id: lastItem.id,
              dir: 'next'
          })
        : null;

    return { prevCursor, nextCursor };
};

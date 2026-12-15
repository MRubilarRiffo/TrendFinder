import { DomainError } from '../../errors/DomainError.js';
import { ValidationError } from '../../errors/ValidationError.js';

/**
 * Verifica que un puerto inyectado exponga el método requerido antes de ejecutar el caso de uso.
 *
 * @param {object} repo - Repositorio o puerto inyectado.
 * @param {string} methodName - Nombre del método esperado.
 * @param {string} repoName - Nombre descriptivo del repositorio para el mensaje de error.
 */
export const assertDependencyMethod = (repo, methodName, repoName) => {
    if (!repo || typeof repo[methodName] !== 'function') {
        throw new DomainError(`Missing required dependency: ${repoName}.${methodName}`, 500);
    }
};

export const MAX_PG_INT = 2147483647;

/**
 * Valida que un identificador sea un entero positivo estricto dentro del rango int4 de PostgreSQL (1..2147483647),
 * rechazando espacios, decimales, notación científica, signos o valores fuera de rango.
 *
 * @param {number|string} value - Valor a validar.
 * @param {string} [fieldName='id'] - Nombre del campo para el mensaje de error.
 * @returns {number} Entero positivo validado.
 */
export const validatePositiveInteger = (value, fieldName = 'id') => {
    let num;
    if (typeof value === 'number') {
        num = value;
    } else if (typeof value === 'string' && /^\d+$/.test(value)) {
        num = Number(value);
    } else {
        throw new ValidationError(`${fieldName} must be a positive integer between 1 and ${MAX_PG_INT}`);
    }

    if (!Number.isInteger(num) || num <= 0 || num > MAX_PG_INT) {
        throw new ValidationError(`${fieldName} must be a positive integer between 1 and ${MAX_PG_INT}`);
    }
    return num;
};

/**
 * Parsea y valida una fecha calendario estricta en formato YYYY-MM-DD (UTC).
 *
 * @param {string} dateStr - Cadena de fecha ISO corta.
 * @param {string} [fieldName='date'] - Nombre del campo en mensajes de validación.
 * @returns {{ year: number, month: number, day: number, date: Date }} Componentes y fecha UTC.
 */
export const parseIsoDateUtc = (dateStr, fieldName = 'date') => {
    if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
        throw new ValidationError(`${fieldName} must follow YYYY-MM-DD format`);
    }
    const [year, month, day] = dateStr.split('-').map((part) => parseInt(part, 10));
    const parsed = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));

    if (
        Number.isNaN(parsed.getTime()) ||
        parsed.getUTCFullYear() !== year ||
        parsed.getUTCMonth() !== month - 1 ||
        parsed.getUTCDate() !== day
    ) {
        throw new ValidationError(`${fieldName} is not a valid calendar date`);
    }

    return { year, month, day, date: parsed };
};

export const validateDateRange = (startDate, endDate) => {
    if (startDate !== undefined && startDate !== null) {
        parseIsoDateUtc(startDate, 'startDate');
    }
    if (endDate !== undefined && endDate !== null) {
        parseIsoDateUtc(endDate, 'endDate');
    }
    if (startDate && endDate && startDate > endDate) {
        throw new ValidationError('startDate cannot be after endDate');
    }
};

const MAX_CURSOR_STRING_LENGTH = 255;

/**
 * Valida la estructura de un cursor ya decodificado por la capa de transporte.
 *
 * @param {object|null|undefined} cursor - Cursor decodificado `{ value, id, dir }`.
 * @param {object} [options={}] - Opciones de validación.
 * @param {boolean} [options.allowStringValue=false] - Permite valores string acotados (1..255 caracteres) para ordenamientos alfabéticos.
 * @returns {{ value: number|string, id: number, dir: 'next'|'prev' }|null} Cursor normalizado o null.
 */
export const validateDecodedCursor = (cursor, { allowStringValue = false } = {}) => {
    if (cursor === null || cursor === undefined) return null;

    if (typeof cursor !== 'object' || Array.isArray(cursor)) {
        throw new ValidationError('Invalid decoded cursor: expected { value, id, dir } object');
    }

    if (
        cursor.value === null ||
        cursor.value === undefined ||
        cursor.value === '' ||
        typeof cursor.value === 'boolean'
    ) {
        throw new ValidationError(
            'Invalid decoded cursor: expected finite value, positive integer id, and dir "next"|"prev"'
        );
    }

    const id = Number(cursor.id);
    const { dir } = cursor;
    if (!Number.isInteger(id) || id <= 0 || (dir !== 'next' && dir !== 'prev')) {
        throw new ValidationError(
            'Invalid decoded cursor: expected finite value, positive integer id, and dir "next"|"prev"'
        );
    }

    if (allowStringValue && typeof cursor.value === 'string') {
        if (cursor.value.length === 0 || cursor.value.length > MAX_CURSOR_STRING_LENGTH) {
            throw new ValidationError(
                'Invalid decoded cursor: string value must be between 1 and 255 characters'
            );
        }
        return { value: cursor.value, id, dir };
    }

    const value = Number(cursor.value);
    if (!Number.isFinite(value)) {
        throw new ValidationError(
            'Invalid decoded cursor: expected finite value, positive integer id, and dir "next"|"prev"'
        );
    }

    return { value, id, dir };
};

/**
 * Acota el parámetro de límite de página dentro del rango permitido.
 *
 * @param {number|string} limit - Límite solicitado.
 * @param {number} [fallback=10] - Límite por defecto cuando el valor es inválido o <= 0.
 * @param {number} [max=50] - Límite máximo permitido.
 * @returns {number} Límite entero acotado.
 */
export const clampLimit = (limit, fallback = 10, max = 50) => {
    const parsed = parseInt(limit, 10);
    if (Number.isNaN(parsed) || parsed <= 0) return fallback;
    return Math.min(parsed, max);
};

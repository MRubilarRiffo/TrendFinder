import { ValidationError } from '@trendfinder/core/domain/errors/ValidationError.js';
import {
    FINANCIAL_PARAM_KEYS,
    parseFinancialParams
} from '@trendfinder/core/domain/math/financialCalculations.js';
import { parseIsoDateUtc } from '@trendfinder/core/domain/useCases/shared/validators.js';
import { VALID_SALES_PERIODS } from '@trendfinder/core/domain/useCases/shared/dateWindow.js';

export const CANONICAL_COUNTRIES = {
    COLOMBIA: 'Colombia',
    CHILE: 'Chile',
    MÉXICO: 'México',
    MEXICO: 'México',
    PANAMÁ: 'Panamá',
    PANAMA: 'Panamá',
    ECUADOR: 'Ecuador',
    PERÚ: 'Perú',
    PERU: 'Perú',
    ESPAÑA: 'España',
    ESPANA: 'España'
};

export const SUPPORTED_COUNTRIES_LABEL = 'Colombia, Chile, México, Panamá, Ecuador, Perú, España';

/**
 * Normaliza un nombre de país a su forma canónica o devuelve null si no es compatible.
 */
export const normalizeCountry = (country) => {
    if (!country || typeof country !== 'string') return null;
    const clean = country.trim().toUpperCase();
    return CANONICAL_COUNTRIES[clean] || null;
};

/**
 * Valida un parámetro opcional de país y devuelve null cuando se omite.
 */
export const validateCountry = (country) => {
    if (country === undefined || country === null || country === '') return null;
    const normalized = normalizeCountry(country);
    if (!normalized) {
        throw new ValidationError(`País no válido. Países soportados: ${SUPPORTED_COUNTRIES_LABEL}`);
    }
    return normalized;
};

export const MAX_PG_INT = 2147483647;

/**
 * Parsea y valida un entero positivo estricto (> 0 y <= max), rechazando decimales, signos o caracteres extra.
 *
 * @param {string|number} value - Valor recibido por HTTP.
 * @param {string} [fieldName='id'] - Nombre del parámetro para mensajes de error.
 * @param {{ max?: number }} [options] - Cota máxima permitida (por defecto int4 de PostgreSQL).
 * @returns {number} Entero positivo validado.
 */
export const validatePositiveInt = (value, fieldName = 'id', { max = MAX_PG_INT } = {}) => {
    if (value === null || value === undefined) {
        throw new ValidationError(`El parámetro "${fieldName}" debe ser un número entero positivo.`);
    }
    const trimmedValue = String(value).trim();
    if (!/^[1-9]\d*$/.test(trimmedValue)) {
        throw new ValidationError(`El parámetro "${fieldName}" debe ser un número entero positivo.`);
    }
    const parsedNumber = Number(trimmedValue);
    if (!Number.isSafeInteger(parsedNumber) || parsedNumber <= 0) {
        throw new ValidationError(`El parámetro "${fieldName}" debe ser un número entero positivo.`);
    }
    if (parsedNumber > max) {
        throw new ValidationError(`El parámetro "${fieldName}" no puede exceder ${max}.`);
    }
    return parsedNumber;
};

/**
 * Parsea y valida un entero positivo opcional, devolviendo null únicamente cuando se omite (undefined, null o '').
 *
 * @param {string|number|null|undefined} value - Valor recibido por HTTP.
 * @param {string} [fieldName='id'] - Nombre del parámetro para mensajes de error.
 * @param {{ max?: number }} [options] - Cota máxima permitida (por defecto int4 de PostgreSQL).
 * @returns {number|null} Entero positivo validado o null si fue omitido.
 */
export const validateOptionalPositiveInt = (value, fieldName = 'id', { max = MAX_PG_INT } = {}) => {
    if (value === undefined || value === null || value === '') {
        return null;
    }
    return validatePositiveInt(value, fieldName, { max });
};

/**
 * Valida un parámetro opcional de límite y lo acota entre 1 y max.
 *
 * @param {string|number|null|undefined} limit - Límite solicitado en query params.
 * @param {{ fallback?: number, max?: number }} [options] - Valores por defecto y cota máxima.
 * @returns {number} Límite entero validado y acotado.
 */
export const validateLimit = (limit, { fallback = 10, max = 50 } = {}) => {
    if (limit === undefined || limit === null || limit === '') {
        return fallback;
    }
    const parsed = validatePositiveInt(limit, 'limit');
    return Math.min(parsed, max);
};

const parseStrictIsoDate = (value, fieldName) => {
    try {
        const { date } = parseIsoDateUtc(value, fieldName);
        return date;
    } catch {
        throw new ValidationError(`${fieldName} debe tener el formato YYYY-MM-DD y ser una fecha válida.`);
    }
};

/**
 * Valida rangos de fechas ISO YYYY-MM-DD opcionales o requeridos sin desbordamiento de calendario.
 *
 * @param {string|undefined} startDate - Fecha inicial en formato YYYY-MM-DD.
 * @param {string|undefined} endDate - Fecha final en formato YYYY-MM-DD.
 * @param {{ requireBoth?: boolean }} [options] - Exige ambas fechas cuando se especifica rango personalizado.
 */
export const validateDateRange = (startDate, endDate, { requireBoth = false } = {}) => {
    const hasStart = startDate !== undefined && startDate !== null && startDate !== '';
    const hasEnd = endDate !== undefined && endDate !== null && endDate !== '';

    if (requireBoth && hasStart !== hasEnd) {
        throw new ValidationError('Se requieren tanto startDate como endDate para un rango personalizado.');
    }

    if (hasStart) {
        parseStrictIsoDate(startDate, 'startDate');
    }
    if (hasEnd) {
        parseStrictIsoDate(endDate, 'endDate');
    }
    if (hasStart && hasEnd && startDate > endDate) {
        throw new ValidationError('La fecha startDate no puede ser posterior a endDate.');
    }
};

/**
 * Valida y recorta el término de búsqueda de productos (2-100 caracteres, mínimo 2 no comodines).
 */
export const validateSearchTerm = (query) => {
    if (!query || typeof query !== 'string' || query.trim().length === 0) {
        throw new ValidationError('El parámetro de búsqueda "q" es requerido.');
    }

    const trimmed = query.trim();
    const usefulLength = trimmed.replace(/[%_\\]/g, '').trim().length;

    if (trimmed.length < 2 || usefulLength < 2) {
        throw new ValidationError('El parámetro de búsqueda "q" debe tener al menos 2 caracteres.');
    }
    if (trimmed.length > 100) {
        throw new ValidationError('El parámetro de búsqueda "q" no puede exceder 100 caracteres.');
    }

    return trimmed;
};

/**
 * Valida un término de búsqueda opcional y devuelve null cuando se omite.
 *
 * @param {string|null|undefined} query - Texto de búsqueda opcional.
 * @returns {string|null} Término validado y recortado o null si se omite.
 */
export const validateOptionalSearchTerm = (query) => {
    if (query === undefined || query === null || query === '') {
        return null;
    }
    return validateSearchTerm(query);
};

const BADGE_PATTERN = /^[\p{L}\p{N}\s_-]{1,50}$/u;

/**
 * Valida una insignia de vendedor opcional y devuelve null cuando se omite.
 *
 * @param {string|null|undefined} badge - Nombre de insignia opcional.
 * @returns {string|null} Insignia normalizada o null si se omite.
 */
export const validateOptionalBadge = (badge) => {
    if (badge === undefined || badge === null || badge === '') {
        return null;
    }
    if (typeof badge !== 'string') {
        throw new ValidationError('El parámetro "badge" debe ser una cadena de texto válida.');
    }

    const trimmed = badge.trim();
    if (!BADGE_PATTERN.test(trimmed)) {
        throw new ValidationError(
            'El parámetro "badge" debe tener entre 1 y 50 caracteres alfanuméricos válidos.'
        );
    }

    return trimmed;
};

/**
 * Parsea y valida la ventana temporal por días predefinidos o rango de fechas personalizado.
 *
 * @param {object} [params={}] - Parámetros de consulta temporal y límites permitidos.
 * @returns {{ days: number|undefined, startDate: string|undefined, endDate: string|undefined }} Ventana validada.
 */
export const parsePeriodQuery = ({
    days,
    startDate,
    endDate,
    allowedDays = VALID_SALES_PERIODS,
    defaultDays = 7
} = {}) => {
    const hasStart = startDate !== undefined && startDate !== '';
    const hasEnd = endDate !== undefined && endDate !== '';

    if (hasStart || hasEnd) {
        validateDateRange(startDate, endDate, { requireBoth: true });
        return {
            days: undefined,
            startDate,
            endDate
        };
    }

    const targetDays = days === undefined || days === null ? defaultDays : days;
    const periodDays = validatePositiveInt(targetDays, 'days');
    if (!allowedDays.includes(periodDays)) {
        throw new ValidationError(`Periodo inválido. Valores permitidos: ${allowedDays.join(', ')}`);
    }

    return {
        days: periodDays,
        startDate: undefined,
        endDate: undefined
    };
};

/**
 * Valida un criterio sortBy contra una lista blanca y devuelve defaultKey cuando se omite.
 *
 * @param {string|null|undefined} sortBy - Clave de ordenamiento solicitada.
 * @param {string[]} allowedKeys - Claves permitidas.
 * @param {string} defaultKey - Clave por defecto cuando sortBy se omite.
 * @returns {string} Clave de ordenamiento validada.
 */
export const validateSortKey = (sortBy, allowedKeys, defaultKey) => {
    if (sortBy === undefined || sortBy === null || sortBy === '') {
        return defaultKey;
    }
    if (!allowedKeys.includes(sortBy)) {
        throw new ValidationError(
            `Criterio de ordenamiento inválido. Valores permitidos: ${allowedKeys.join(', ')}`
        );
    }
    return sortBy;
};

/**
 * Extrae únicamente las 9 claves financieras canónicas de la query HTTP y delega
 * la validación estricta de límites al dominio (lanza ValidationError ante valores inválidos).
 *
 * @param {object} [query={}] - Objeto req.query recibido por HTTP.
 * @returns {object} Parámetros financieros normalizados y validados para Prepago y COD.
 */
export const validateFinancialParams = (query = {}) => {
    const source = query && typeof query === 'object' ? query : {};
    const extracted = {};

    for (const key of FINANCIAL_PARAM_KEYS) {
        if (Object.hasOwn(source, key)) {
            extracted[key] = source[key];
        }
    }

    return parseFinancialParams(extracted);
};

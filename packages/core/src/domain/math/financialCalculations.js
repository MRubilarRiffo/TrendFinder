import { ValidationError } from '../errors/ValidationError.js';

/**
 * Claves canónicas de los parámetros financieros configurables para Prepago y COD.
 */
export const FINANCIAL_PARAM_KEYS = Object.freeze([
    'shippingCostPrepaid',
    'cpaPrepaid',
    'desiredProfitPrepaid',
    'commissionPctPrepaid',
    'shippingCostCod',
    'cpaCod',
    'desiredProfitCod',
    'deliveryRatePctCod',
    'failedShippingCostCod'
]);

/**
 * Parámetros financieros por defecto para los modelos de precio Prepago y Pago Contra Entrega (COD).
 */
export const DEFAULT_FINANCIAL_PARAMS = Object.freeze({
    shippingCostPrepaid: 5000,
    cpaPrepaid: 8000,
    desiredProfitPrepaid: 8000,
    commissionPctPrepaid: 0.06,

    shippingCostCod: 8000,
    cpaCod: 4000,
    desiredProfitCod: 8000,
    deliveryRatePctCod: 0.7,
    failedShippingCostCod: 8000
});

const HIGH_TICKET_THRESHOLDS = {
    COLOMBIA: 100000,
    CHILE: 20000,
    MÉXICO: 800,
    PERÚ: 150,
    PANAMÁ: 40,
    ECUADOR: 40,
    ESPAÑA: 40
};

const DEFAULT_HIGH_TICKET_THRESHOLD = 15000;

const round2 = (value) => Math.round(value * 100) / 100;

const parseStrictNumericParam = (rawValue, key) => {
    if (rawValue === undefined || rawValue === null || rawValue === '') {
        return DEFAULT_FINANCIAL_PARAMS[key];
    }

    if (typeof rawValue !== 'number' && typeof rawValue !== 'string') {
        throw new ValidationError(`${key} must be a valid finite non-negative number`);
    }

    if (typeof rawValue === 'string' && rawValue.trim() === '') {
        throw new ValidationError(`${key} must be a valid finite non-negative number`);
    }

    const parsed = typeof rawValue === 'number' ? rawValue : Number(rawValue.trim());
    if (!Number.isFinite(parsed)) {
        throw new ValidationError(`${key} must be a valid finite number`);
    }

    if (parsed < 0) {
        throw new ValidationError(`${key} must be greater than or equal to 0`);
    }

    return parsed;
};

/**
 * Normaliza y valida estrictamente los parámetros financieros de entrada aplicando valores por defecto
 * solo cuando un parámetro es omitido, undefined, null o cadena vacía.
 *
 * @param {object} [rawParams={}] - Parámetros financieros opcionales de entrada.
 * @returns {object} Configuración financiera normalizada para Prepago y COD.
 */
export const parseFinancialParams = (rawParams = {}) => {
    const source = rawParams === null || rawParams === undefined ? {} : rawParams;

    if (typeof source !== 'object' || Array.isArray(source)) {
        throw new ValidationError('Financial parameters must be an object');
    }

    const parsed = {};
    for (const key of FINANCIAL_PARAM_KEYS) {
        parsed[key] = parseStrictNumericParam(source[key], key);
    }

    if (parsed.commissionPctPrepaid >= 1) {
        throw new ValidationError('commissionPctPrepaid must be less than 1');
    }

    if (parsed.deliveryRatePctCod <= 0 || parsed.deliveryRatePctCod > 1) {
        throw new ValidationError('deliveryRatePctCod must be greater than 0 and at most 1');
    }

    return parsed;
};

/**
 * Calcula el precio sugerido, comisión y utilidad neta bajo el modelo Prepago.
 *
 * @param {number} costPrice - Costo base del producto.
 * @param {object} params - Parámetros financieros normalizados.
 * @returns {{ suggestedPrice: number, commissionAmount: number, netProfit: number }} Desglose Prepago.
 */
export const calculatePrepaidPricing = (costPrice, params) => {
    const { shippingCostPrepaid, cpaPrepaid, desiredProfitPrepaid, commissionPctPrepaid } = params;

    const subtotalPrepaid = costPrice + shippingCostPrepaid + cpaPrepaid + desiredProfitPrepaid;
    const suggestedPricePrepaid = subtotalPrepaid / (1 - commissionPctPrepaid);
    const commissionAmount = suggestedPricePrepaid * commissionPctPrepaid;
    const netProfitPrepaid =
        suggestedPricePrepaid - costPrice - shippingCostPrepaid - cpaPrepaid - commissionAmount;

    return {
        suggestedPrice: round2(suggestedPricePrepaid),
        commissionAmount: round2(commissionAmount),
        netProfit: round2(netProfitPrepaid)
    };
};

/**
 * Calcula el precio sugerido y utilidades esperadas bajo el modelo Pago Contra Entrega (COD).
 *
 * @param {number} costPrice - Costo base del producto.
 * @param {object} params - Parámetros financieros normalizados.
 * @returns {{ suggestedPrice: number, deliveredProfit: number, weightedProfit: number }} Desglose COD.
 */
export const calculateCodPricing = (costPrice, params) => {
    const { shippingCostCod, cpaCod, desiredProfitCod, deliveryRatePctCod, failedShippingCostCod } = params;

    const failRatePct = 1 - deliveryRatePctCod;
    const lossPerFailed = failedShippingCostCod + cpaCod;
    const weightedLoss = lossPerFailed * failRatePct;

    const requiredDeliveredProfitCod = (desiredProfitCod + weightedLoss) / deliveryRatePctCod;

    const suggestedPriceCod = costPrice + shippingCostCod + cpaCod + requiredDeliveredProfitCod;
    const deliveredProfitCod = suggestedPriceCod - costPrice - shippingCostCod - cpaCod;
    const weightedProfitCod = deliveredProfitCod * deliveryRatePctCod - weightedLoss;

    return {
        suggestedPrice: round2(suggestedPriceCod),
        deliveredProfit: round2(deliveredProfitCod),
        weightedProfit: round2(weightedProfitCod)
    };
};

/**
 * Calcula los precios sugeridos y utilidades netas garantizadas para los modelos Prepago y COD.
 *
 * @param {number|string} rawCostPrice - Costo del producto en proveedor.
 * @param {object} [rawParameters={}] - Sobrescrituras de parámetros financieros.
 * @returns {{ costPrice: number, prepaid: object, cod: object, params: object }} Desglose financiero completo.
 */
export const calculateSuggestedPrices = (rawCostPrice, rawParameters = {}) => {
    const costPrice = parseFloat(rawCostPrice) || 0;
    const params = parseFinancialParams(rawParameters);

    return {
        costPrice,
        prepaid: calculatePrepaidPricing(costPrice, params),
        cod: calculateCodPricing(costPrice, params),
        params
    };
};

/**
 * Retorna el umbral en moneda local para clasificar un producto como high-ticket.
 */
export const getHighTicketThreshold = (country) => {
    const key = (country || '').toUpperCase();
    return HIGH_TICKET_THRESHOLDS[key] ?? DEFAULT_HIGH_TICKET_THRESHOLD;
};

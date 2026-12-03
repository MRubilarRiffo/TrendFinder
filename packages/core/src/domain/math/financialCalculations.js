/**
 * Parámetros financieros por defecto para los modelos de precio Prepago y Pago Contra Entrega (COD).
 */
export const DEFAULT_FINANCIAL_PARAMS = {
    shippingCostPrepaid: 5000,
    cpaPrepaid: 8000,
    desiredProfitPrepaid: 8000,
    commissionPctPrepaid: 0.06,

    shippingCostCod: 8000,
    cpaCod: 4000,
    desiredProfitCod: 8000,
    deliveryRatePctCod: 0.70,
    failedShippingCostCod: 8000
};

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

const pickNumericParam = (value, fallback) => {
    if (value !== undefined && !Number.isNaN(parseFloat(value))) {
        return parseFloat(value);
    }
    return fallback;
};

const round2 = (value) => Math.round(value * 100) / 100;

/**
 * Normaliza y valida los parámetros financieros de entrada aplicando valores por defecto.
 *
 * @param {object} [query={}] - Parámetros financieros opcionales de entrada.
 * @returns {object} Configuración financiera normalizada para Prepago y COD.
 */
export const parseFinancialParams = (query = {}) => {
    const genericCpa = pickNumericParam(query.cpa, null);
    const genericProfit = pickNumericParam(query.desiredProfit, null);

    return {
        shippingCostPrepaid: pickNumericParam(
            query.shippingCostPrepaid,
            DEFAULT_FINANCIAL_PARAMS.shippingCostPrepaid
        ),
        cpaPrepaid: pickNumericParam(
            query.cpaPrepaid,
            genericCpa !== null ? genericCpa : DEFAULT_FINANCIAL_PARAMS.cpaPrepaid
        ),
        desiredProfitPrepaid: pickNumericParam(
            query.desiredProfitPrepaid,
            genericProfit !== null ? genericProfit : DEFAULT_FINANCIAL_PARAMS.desiredProfitPrepaid
        ),
        commissionPctPrepaid: pickNumericParam(
            query.commissionPctPrepaid,
            pickNumericParam(query.commissionPct, DEFAULT_FINANCIAL_PARAMS.commissionPctPrepaid)
        ),

        shippingCostCod: pickNumericParam(
            query.shippingCostCod,
            DEFAULT_FINANCIAL_PARAMS.shippingCostCod
        ),
        cpaCod: pickNumericParam(
            query.cpaCod,
            genericCpa !== null ? genericCpa : DEFAULT_FINANCIAL_PARAMS.cpaCod
        ),
        desiredProfitCod: pickNumericParam(
            query.desiredProfitCod,
            genericProfit !== null ? genericProfit : DEFAULT_FINANCIAL_PARAMS.desiredProfitCod
        ),
        deliveryRatePctCod: pickNumericParam(
            query.deliveryRatePctCod,
            pickNumericParam(query.deliveryRatePct, DEFAULT_FINANCIAL_PARAMS.deliveryRatePctCod)
        ),
        failedShippingCostCod: pickNumericParam(
            query.failedShippingCostCod,
            pickNumericParam(query.failedShippingCost, DEFAULT_FINANCIAL_PARAMS.failedShippingCostCod)
        )
    };
};

/**
 * Calcula el precio sugerido, comisión y utilidad neta bajo el modelo Prepago.
 *
 * @param {number} costPrice - Costo base del producto.
 * @param {object} params - Parámetros financieros normalizados.
 * @returns {{ suggestedPrice: number, commissionAmount: number, netProfit: number }} Desglose Prepago.
 */
export const calculatePrepaidPricing = (costPrice, params) => {
    const {
        shippingCostPrepaid,
        cpaPrepaid,
        desiredProfitPrepaid,
        commissionPctPrepaid
    } = params;

    const subtotalPrepaid = costPrice + shippingCostPrepaid + cpaPrepaid + desiredProfitPrepaid;
    const commissionDenominator = 1 - commissionPctPrepaid;
    const suggestedPricePrepaid = commissionDenominator > 0
        ? subtotalPrepaid / commissionDenominator
        : subtotalPrepaid;
    const commissionAmount = suggestedPricePrepaid * commissionPctPrepaid;
    const netProfitPrepaid = suggestedPricePrepaid - costPrice - shippingCostPrepaid - cpaPrepaid - commissionAmount;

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
    const {
        shippingCostCod,
        cpaCod,
        desiredProfitCod,
        deliveryRatePctCod,
        failedShippingCostCod
    } = params;

    const failRatePct = 1 - deliveryRatePctCod;
    const lossPerFailed = failedShippingCostCod + cpaCod;
    const weightedLoss = lossPerFailed * failRatePct;

    const requiredDeliveredProfitCod = deliveryRatePctCod > 0
        ? (desiredProfitCod + weightedLoss) / deliveryRatePctCod
        : desiredProfitCod;

    const suggestedPriceCod = costPrice + shippingCostCod + cpaCod + requiredDeliveredProfitCod;
    const deliveredProfitCod = suggestedPriceCod - costPrice - shippingCostCod - cpaCod;
    const weightedProfitCod = (deliveredProfitCod * deliveryRatePctCod) - weightedLoss;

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

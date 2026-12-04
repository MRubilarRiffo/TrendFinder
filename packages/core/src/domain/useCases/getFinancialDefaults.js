import { DEFAULT_FINANCIAL_PARAMS } from '../math/financialCalculations.js';

/**
 * Retorna los parámetros financieros canónicos por defecto para los modelos Prepago y COD.
 *
 * @returns {object} Copia superficial de los parámetros financieros por defecto.
 */
export const getFinancialDefaults = () => ({ ...DEFAULT_FINANCIAL_PARAMS });

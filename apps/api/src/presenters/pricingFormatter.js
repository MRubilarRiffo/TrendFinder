import { formatPrice } from '@trendfinder/core/domain/math/formatPrice.js';

/**
 * Formatea los precios sugeridos y utilidades unitarias COD y Prepago en moneda local.
 *
 * @param {object} financialBreakdown - Desglose financiero calculado por el dominio.
 * @param {string|null} country - País del producto para formato de moneda.
 * @returns {{ suggestedPriceCod: string, unitProfitCod: string, suggestedPricePrepaid: string, unitProfitPrepaid: string }}
 */
export const formatSuggestedPricing = (financialBreakdown, country) => ({
    suggestedPriceCod: formatPrice(financialBreakdown.cod.suggestedPrice, country),
    unitProfitCod: formatPrice(financialBreakdown.cod.weightedProfit, country),
    suggestedPricePrepaid: formatPrice(financialBreakdown.prepaid.suggestedPrice, country),
    unitProfitPrepaid: formatPrice(financialBreakdown.prepaid.netProfit, country)
});

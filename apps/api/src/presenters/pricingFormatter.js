import { formatPrice } from '@trendfinder/core/domain/math/formatPrice.js';

/**
 * Formatea los campos compartidos de identidad, stock y precios COD/Prepago de un producto.
 *
 * @param {object} product - Entidad de producto del dominio.
 * @param {object} financialBreakdown - Desglose financiero COD y prepago calculado por el dominio.
 * @returns {object} Campos base formateados para respuestas HTTP.
 */
export const formatProductPricing = (product, financialBreakdown) => {
    const { country, rawPrice } = product;

    return {
        productId: product.id,
        dropiId: product.dropiId,
        name: product.name,
        country,
        image: product.image,
        url: product.url,
        stock: product.stock,
        price: formatPrice(rawPrice, country),
        rawPrice,

        suggestedPriceCod: formatPrice(financialBreakdown.cod.suggestedPrice, country),
        unitProfitCod: formatPrice(financialBreakdown.cod.weightedProfit, country),
        suggestedPricePrepaid: formatPrice(financialBreakdown.prepaid.suggestedPrice, country),
        unitProfitPrepaid: formatPrice(financialBreakdown.prepaid.netProfit, country),

        suggestedPrice: formatPrice(financialBreakdown.cod.suggestedPrice, country),
        unitProfit: formatPrice(financialBreakdown.cod.weightedProfit, country)
    };
};

/**
 * Formatea los valores numéricos sin formato de precios COD/Prepago para endpoints analíticos.
 */
export const formatRawPricing = (financialBreakdown) => ({
    rawSuggestedPriceCod: financialBreakdown.cod.suggestedPrice,
    rawUnitProfitCod: financialBreakdown.cod.weightedProfit,
    rawSuggestedPricePrepaid: financialBreakdown.prepaid.suggestedPrice,
    rawUnitProfitPrepaid: financialBreakdown.prepaid.netProfit
});

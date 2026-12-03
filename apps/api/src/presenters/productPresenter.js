import { formatPrice } from '@trendfinder/core/domain/math/formatPrice.js';
import { formatProductPricing, formatRawPricing } from './pricingFormatter.js';

const formatCatalogueProductItem = (product) => ({
    ...formatProductPricing(product, product.financialBreakdown),
    addedAt: product.addedAt
});

/**
 * Formatea el listado de productos recientes para GET /api/products/latest.
 */
export const formatLatestProductsResponse = (catalogue) => catalogue.map(formatCatalogueProductItem);

/**
 * Formatea los productos coincidentes para GET /api/products/search.
 */
export const formatSearchProductsResponse = (products) => products.map(formatCatalogueProductItem);

/**
 * Formatea las métricas detalladas de rendimiento para GET /api/products/stats/:id.
 *
 * @param {object} performanceData - Datos de rendimiento devueltos por getProductPerformance.
 * @returns {object} Objeto de estadísticas del producto formateado para HTTP.
 */
export const formatProductStatsResponse = (performanceData) => {
    const { product, metrics, financialBreakdown, salesHistory } = performanceData;

    return {
        ...formatProductPricing(product, financialBreakdown),
        ...formatRawPricing(financialBreakdown),

        dropScore: metrics.dropScore,
        isDeclining: metrics.isDeclining,
        isHighTicket: metrics.isHighTicket,
        hasLowStock: metrics.hasLowStock,

        financialBreakdown,

        salesInfo: {
            totalQuantitySold: metrics.totalQuantitySold,
            totalRevenue: formatPrice(metrics.totalRevenue, product.country),
            totalProfit: formatPrice(metrics.totalProfit, product.country),
            salesAverage: metrics.salesAverage,
            maxDailySales: metrics.maxDailySales,
            trendGrowthPercentage: metrics.trendGrowthPercentage,
            isBreakout: metrics.isBreakout,
            breakoutScore: metrics.breakoutScore
        },
        salesHistory
    };
};

import { formatPrice } from '@trendfinder/core/domain/math/formatPrice.js';
import { formatSuggestedPricing } from './pricingFormatter.js';

const formatSalesPerformanceItem = ({ product, metrics, financialBreakdown }) => ({
    productId: product.id,
    name: product.name,
    country: product.country,
    image: product.image,
    url: product.url,
    stock: product.stock,
    price: formatPrice(product.rawPrice, product.country),
    ...formatSuggestedPricing(financialBreakdown, product.country),

    isDeclining: metrics.isDeclining,
    isHighTicket: metrics.isHighTicket,
    hasLowStock: metrics.hasLowStock,
    isBreakout: metrics.isBreakout,

    totalQuantitySold: metrics.totalQuantitySold,
    totalRevenue: formatPrice(metrics.totalRevenue, product.country),
    totalProfit: formatPrice(metrics.totalProfit, product.country),
    performanceRate: metrics.performanceRate,
    trendGrowth: metrics.trendGrowth,
    breakoutScore: metrics.breakoutScore,
    calculatedAt: metrics.calculatedAt,
    dailySales: metrics.dailySales,
    dropScore: metrics.dropScore
});

/**
 * Formatea las filas de desempeño de ventas y la paginación HTTP en la respuesta pública de /api/sales.
 *
 * @param {object} performanceResponse - Resultado devuelto por el caso de uso getSalesPerformance.
 * @param {{ prevCursor: string|null, nextCursor: string|null }} [pagination] - Cursores de paginación HTTP.
 * @returns {object} Carga útil JSON para el endpoint /api/sales.
 */
export const formatSalesPerformanceResponse = (
    performanceResponse,
    pagination = { prevCursor: null, nextCursor: null }
) => {
    const formattedData = (performanceResponse.rows || []).map(formatSalesPerformanceItem);

    const response = {
        success: true,
        source: performanceResponse.source,
        periodDays: performanceResponse.periodDays,
        pagination,
        data: formattedData
    };

    if (performanceResponse.startDate && performanceResponse.endDate) {
        response.startDate = performanceResponse.startDate;
        response.endDate = performanceResponse.endDate;
    }

    return response;
};

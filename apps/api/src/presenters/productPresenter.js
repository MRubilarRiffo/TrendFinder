import { formatPrice } from '@trendfinder/core/domain/math/formatPrice.js';
import { formatSuggestedPricing } from './pricingFormatter.js';

const formatLatestProductItem = (product) => ({
    productId: product.id,
    name: product.name,
    country: product.country,
    image: product.image,
    price: formatPrice(product.rawPrice, product.country),
    stock: product.stock
});

const formatSearchProductItem = (product) => ({
    productId: product.id,
    name: product.name,
    country: product.country,
    image: product.image,
    stock: product.stock,
    price: formatPrice(product.rawPrice, product.country),
    ...formatSuggestedPricing(product.financialBreakdown, product.country)
});

/**
 * Formatea el listado de productos recientes para GET /api/products/latest.
 *
 * @param {Array<object>} catalogue - Productos mapeados por getLatestProducts.
 * @returns {Array<object>} Productos con campos mínimos de catálogo.
 */
export const formatLatestProductsResponse = (catalogue) => catalogue.map(formatLatestProductItem);

/**
 * Formatea los productos coincidentes para GET /api/products/search.
 *
 * @param {Array<object>} products - Productos mapeados por searchProducts.
 * @returns {Array<object>} Productos con precios COD y Prepago formateados.
 */
export const formatSearchProductsResponse = (products) => products.map(formatSearchProductItem);

const formatProductVariation = (variation, country) => ({
    id: variation.id,
    dropiVariationId: variation.dropiVariationId ?? null,
    sku: variation.sku ?? null,
    price: formatPrice(variation.salePrice, country),
    stock: variation.stock,
    attributes: variation.attributes ?? []
});

/**
 * Formatea las métricas detalladas de rendimiento para GET /api/products/stats/:id.
 *
 * @param {object} performanceData - Datos de rendimiento devueltos por getProductPerformance.
 * @returns {object} Objeto de estadísticas del producto formateado para HTTP.
 */
export const formatProductStatsResponse = (performanceData) => {
    const { product, metrics, financialBreakdown, salesHistory } = performanceData;
    const variations = Array.isArray(product.variations)
        ? product.variations.map((variation) => formatProductVariation(variation, product.country))
        : [];

    return {
        productId: product.id,
        dropiId: product.dropiId,
        name: product.name,
        country: product.country,
        image: product.image,
        url: product.url,
        stock: product.stock,
        price: formatPrice(product.rawPrice, product.country),
        ...formatSuggestedPricing(financialBreakdown, product.country),
        variations,

        dropScore: metrics.dropScore,
        isHighTicket: metrics.isHighTicket,
        isDeclining: metrics.isDeclining,
        hasLowStock: metrics.hasLowStock,

        salesInfo: {
            totalQuantitySold: metrics.totalQuantitySold,
            totalRevenue: formatPrice(metrics.totalRevenue, product.country),
            trendGrowthPercentage: metrics.trendGrowthPercentage,
            maxDailySales: metrics.maxDailySales,
            isBreakout: metrics.isBreakout
        },
        salesHistory
    };
};

import { calculateSuggestedPrices, getHighTicketThreshold } from '../../math/financialCalculations.js';
import { calculateDropScore } from '../../math/salesCalculations.js';

export const DECLINING_TREND_THRESHOLD = -50;
export const LOW_STOCK_THRESHOLD = 50;

/**
 * Calcula las banderas booleanas de estado comercial e inventario para un producto.
 *
 * @param {object} params - Parámetros de evaluación.
 * @param {number} params.trendGrowth - Crecimiento porcentual de tendencia.
 * @param {number} params.salePrice - Precio de costo en Dropi.
 * @param {string|null} params.country - País del producto.
 * @param {number} params.stock - Stock disponible actual.
 * @returns {{ isDeclining: boolean, isHighTicket: boolean, hasLowStock: boolean }} Banderas de estado.
 */
export const buildProductStatusFlags = ({ trendGrowth, salePrice, country, stock }) => {
    const trendGrowthVal = parseFloat(trendGrowth) || 0;
    const price = parseFloat(salePrice) || 0;
    const stockQty = Number(stock) || 0;

    return {
        isDeclining: trendGrowthVal <= DECLINING_TREND_THRESHOLD,
        isHighTicket: price >= getHighTicketThreshold(country),
        hasLowStock: stockQty > 0 && stockQty <= LOW_STOCK_THRESHOLD
    };
};

/**
 * Mapea un registro de producto a un elemento de catálogo con desglose financiero COD y Prepago.
 */
export const mapCatalogueProduct = (product) => {
    const currentStock = product.Stock ? product.Stock.quantity : (product.stock ?? 0);
    const salePrice = parseFloat(product.sale_price) || 0;
    const financial = calculateSuggestedPrices(salePrice, { country: product.country });

    return {
        id: product.id,
        dropiId: product.dropiId,
        name: product.name,
        country: product.country,
        image: product.image,
        rawPrice: salePrice,
        stock: currentStock,
        url: product.url,
        addedAt: product.createdAt,
        financialBreakdown: financial
    };
};

/**
 * Construye un objeto uniforme de desempeño de ventas a partir de métricas agregadas.
 *
 * @param {object} params - Métricas agregadas y entidad de producto.
 * @returns {object} Fila de dominio con producto, métricas y desglose financiero.
 */
export const buildSalesPerformanceRow = ({
    cursorId,
    product,
    totalQuantitySold,
    totalRevenue,
    totalProfit,
    performanceRate,
    trendGrowth,
    breakoutScore,
    isBreakout,
    dailySales,
    calculatedAt,
    periodDays
}) => {
    const salePrice = parseFloat(product.sale_price) || 0;
    const financial = calculateSuggestedPrices(salePrice, { country: product.country });
    const dropScore = calculateDropScore({
        salePrice,
        suggestedPriceCod: financial.cod.suggestedPrice,
        trendGrowth,
        totalQuantitySold,
        periodDays,
        isBreakout
    });

    const trendGrowthVal = parseFloat(trendGrowth) || 0;
    const stockQty = product.Stock ? product.Stock.quantity : 0;
    const statusFlags = buildProductStatusFlags({
        trendGrowth: trendGrowthVal,
        salePrice,
        country: product.country,
        stock: stockQty
    });

    return {
        id: cursorId,
        product: {
            id: product.id,
            dropiId: product.dropiId,
            name: product.name,
            country: product.country,
            image: product.image,
            url: product.url,
            rawPrice: salePrice,
            stock: stockQty
        },
        metrics: {
            dropScore,
            ...statusFlags,
            isBreakout: Boolean(isBreakout),
            totalQuantitySold,
            totalRevenue: parseFloat(totalRevenue) || 0,
            totalProfit: parseFloat(totalProfit) || 0,
            performanceRate: parseFloat(performanceRate) || 0,
            trendGrowth: trendGrowthVal,
            breakoutScore: parseFloat(breakoutScore) || 0,
            dailySales: dailySales || [],
            calculatedAt
        },
        financialBreakdown: financial
    };
};

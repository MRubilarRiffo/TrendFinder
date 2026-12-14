import { calculateSuggestedPrices, getHighTicketThreshold } from '../../math/financialCalculations.js';
import { calculateDropScore, calculatePerformanceRate } from '../../math/salesCalculations.js';

export const DECLINING_TREND_THRESHOLD = -50;
export const LOW_STOCK_THRESHOLD = 50;

const round2 = (value) => Math.round(value * 100) / 100;

const resolveStockQuantity = (product) => (product.Stock ? product.Stock.quantity : (product.stock ?? 0));

/**
 * Normaliza una variación persistida al formato DTO de dominio.
 *
 * @param {object} variation - Registro ProductVariation.
 * @returns {{ id: number|undefined, dropiVariationId: number|null, sku: string|null, salePrice: number, stock: number, attributes: Array }}
 */
export const mapProductVariation = (variation) => ({
    id: variation.id,
    dropiVariationId: variation.dropiVariationId ?? null,
    sku: variation.sku ?? null,
    salePrice: parseFloat(variation.sale_price ?? variation.salePrice) || 0,
    stock: Number(variation.stock) || 0,
    attributes: Array.isArray(variation.attributes) ? variation.attributes : []
});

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
 * Mapea un producto de catálogo reciente con la proyección mínima sin cálculo financiero.
 *
 * @param {object} product - Entidad o registro de producto.
 * @returns {{ id: number, name: string, country: string, image: string|null, rawPrice: number, stock: number }} Producto mínimo.
 */
export const mapLatestProduct = (product) => ({
    id: product.id,
    name: product.name,
    country: product.country,
    image: product.image,
    rawPrice: parseFloat(product.sale_price) || 0,
    stock: resolveStockQuantity(product)
});

/**
 * Mapea un producto perteneciente a un vendedor con proyección mínima e incluye nombres de categorías.
 *
 * @param {object} product - Entidad o registro de producto con asociación opcional Categories.
 * @returns {{ id: number, name: string, country: string, image: string|null, rawPrice: number, stock: number, categories: string[] }}
 */
export const mapSellerProduct = (product) => ({
    ...mapLatestProduct(product),
    categories: Array.isArray(product.Categories) ? product.Categories.map((cat) => cat.name) : []
});

/**
 * Mapea un producto encontrado en búsqueda con su desglose financiero COD y Prepago.
 *
 * @param {object} product - Entidad o registro de producto.
 * @param {object} [financialParams={}] - Parámetros financieros validados o sobrescrituras.
 * @returns {object} Producto mínimo enriquecido con desglose financiero.
 */
export const mapSearchProduct = (product, financialParams = {}) => {
    const salePrice = parseFloat(product.sale_price) || 0;

    return {
        id: product.id,
        name: product.name,
        country: product.country,
        image: product.image,
        rawPrice: salePrice,
        stock: resolveStockQuantity(product),
        financialBreakdown: calculateSuggestedPrices(salePrice, financialParams)
    };
};

/**
 * Construye un objeto uniforme de desempeño de ventas calculando ingresos, utilidades,
 * tasa de rendimiento y DropScore exclusivamente desde Product.sale_price y financialParams.
 *
 * @param {object} params - Métricas agregadas, entidad de producto y parámetros financieros.
 * @returns {object} Fila de dominio con producto, métricas y desglose financiero.
 */
export const buildSalesPerformanceRow = ({
    cursorId,
    product,
    totalQuantitySold,
    trendGrowth,
    breakoutScore,
    isBreakout,
    dailySales = [],
    calculatedAt,
    periodDays,
    financialParams = {}
}) => {
    const salePrice = parseFloat(product.sale_price) || 0;
    const qty = parseInt(totalQuantitySold, 10) || 0;
    const financial = calculateSuggestedPrices(salePrice, financialParams);

    const totalRevenue = round2(qty * financial.cod.suggestedPrice);
    const totalProfit = round2(qty * financial.cod.weightedProfit);
    const performanceRate = calculatePerformanceRate(totalProfit, totalRevenue);

    const dropScore = calculateDropScore({
        salePrice,
        suggestedPriceCod: financial.cod.suggestedPrice,
        trendGrowth,
        totalQuantitySold: qty,
        periodDays,
        isBreakout
    });

    const trendGrowthVal = parseFloat(trendGrowth) || 0;
    const stockQty = resolveStockQuantity(product);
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
            totalQuantitySold: qty,
            totalRevenue,
            totalProfit,
            performanceRate,
            trendGrowth: trendGrowthVal,
            breakoutScore: parseFloat(breakoutScore) || 0,
            dailySales: Array.isArray(dailySales) ? dailySales : [],
            calculatedAt
        },
        financialBreakdown: financial
    };
};

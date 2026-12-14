import { ValidationError } from '../errors/ValidationError.js';
import { mapSellerProduct } from './shared/productMapper.js';
import {
    assertDependencyMethod,
    clampLimit,
    validateDecodedCursor,
    validatePositiveInteger
} from './shared/validators.js';

export const SELLER_PRODUCT_SORT_OPTIONS = {
    recent: 'id',
    stock_desc: 'stock',
    price_asc: 'rawPrice',
    price_desc: 'rawPrice'
};

export const SELLER_PRODUCT_SORT_KEYS = Object.keys(SELLER_PRODUCT_SORT_OPTIONS);

/**
 * Lista los productos de un vendedor con proyección mínima de catálogo y paginación por cursor,
 * sin cálculos financieros ni precios sugeridos.
 *
 * @param {object} [params={}] - Identificador del vendedor, ordenamiento, cursor y límite.
 * @param {object} deps - Repositorios inyectados (`sellerRepository`).
 * @returns {Promise<object>} Productos mínimos paginados por cursor.
 */
export const getSellerProducts = async (
    { sellerId, sortBy = 'recent', cursor = null, limit = 10 } = {},
    { sellerRepository } = {}
) => {
    const validSellerId = validatePositiveInteger(sellerId, 'sellerId');

    const orderColumn = SELLER_PRODUCT_SORT_OPTIONS[sortBy];
    if (!orderColumn) {
        throw new ValidationError(
            `Invalid sortBy criterion. Allowed values: ${SELLER_PRODUCT_SORT_KEYS.join(', ')}`
        );
    }

    const limitInt = clampLimit(limit, 10, 50);
    const cursorData = validateDecodedCursor(cursor);

    assertDependencyMethod(sellerRepository, 'findSellerProducts', 'sellerRepository');

    const result = await sellerRepository.findSellerProducts({
        sellerId: validSellerId,
        sortBy,
        cursor: cursorData,
        limit: limitInt
    });

    const rawProducts = Array.isArray(result.products) ? result.products : [];

    return {
        sellerId: validSellerId,
        orderColumn,
        hasMore: Boolean(result.hasMore),
        isPrev: Boolean(result.isPrev),
        products: rawProducts.map(mapSellerProduct)
    };
};

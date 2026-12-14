import { ValidationError } from '../errors/ValidationError.js';
import { resolveSalesWindow } from './shared/dateWindow.js';
import { assertDependencyMethod, clampLimit, validateDecodedCursor } from './shared/validators.js';

export const SELLER_SORT_OPTIONS = {
    sales_desc: 'totalUnitsSold',
    products_desc: 'productCount',
    stock_desc: 'totalStock',
    name_asc: 'name'
};

export const SELLER_SORT_KEYS = Object.keys(SELLER_SORT_OPTIONS);

/**
 * Obtiene el listado paginado por cursor de vendedores con métricas dinámicas
 * de catálogo, stock y ventas agregadas para la ventana temporal solicitada.
 *
 * @param {object} [params={}] - Filtros de periodo, país, insignia, búsqueda, ordenamiento y cursor.
 * @param {object} deps - Repositorios inyectados (`sellerRepository`).
 * @returns {Promise<object>} Respuesta paginada por cursor con vendedores y metadatos de periodo.
 */
export const getSellers = async (
    {
        days = 7,
        startDate = undefined,
        endDate = undefined,
        country = null,
        badge = null,
        searchTerm = null,
        sortBy = 'sales_desc',
        cursor = null,
        limit = 10,
        now = new Date()
    } = {},
    { sellerRepository } = {}
) => {
    const orderColumn = SELLER_SORT_OPTIONS[sortBy];
    if (!orderColumn) {
        throw new ValidationError(`Invalid sortBy criterion. Allowed values: ${SELLER_SORT_KEYS.join(', ')}`);
    }

    const limitInt = clampLimit(limit, 10, 50);
    const cursorData = validateDecodedCursor(cursor, {
        allowStringValue: sortBy === 'name_asc'
    });
    const window = resolveSalesWindow({ days, startDate, endDate, now });

    assertDependencyMethod(sellerRepository, 'findSellers', 'sellerRepository');

    const result = await sellerRepository.findSellers({
        startDate: window.start,
        endDate: window.end,
        country,
        badge,
        searchTerm,
        sortBy,
        cursor: cursorData,
        limit: limitInt
    });

    return {
        periodDays: window.periodDays,
        startDate: window.startDate,
        endDate: window.endDate,
        orderColumn,
        hasMore: Boolean(result.hasMore),
        isPrev: Boolean(result.isPrev),
        sellers: Array.isArray(result.sellers) ? result.sellers : []
    };
};

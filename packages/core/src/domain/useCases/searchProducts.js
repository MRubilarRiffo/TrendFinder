import { ValidationError } from '../errors/ValidationError.js';
import { parseFinancialParams } from '../math/financialCalculations.js';
import { mapSearchProduct } from './shared/productMapper.js';
import { assertDependencyMethod, clampLimit, validateDecodedCursor } from './shared/validators.js';

export const PRODUCT_SEARCH_SORT_OPTIONS = {
    recent: 'id',
    oldest: 'id',
    price_asc: 'rawPrice',
    price_desc: 'rawPrice',
    name_asc: 'name',
    name_desc: 'name'
};

export const PRODUCT_SEARCH_SORT_KEYS = Object.keys(PRODUCT_SEARCH_SORT_OPTIONS);

const MAX_SEARCH_TERM_LENGTH = 100;
const MIN_SEARCH_TERM_LENGTH = 2;

const validateSearchTerm = (searchTerm) => {
    if (!searchTerm || typeof searchTerm !== 'string' || searchTerm.trim().length === 0) {
        throw new ValidationError('searchTerm is required');
    }

    const trimmedTerm = searchTerm.trim();
    const usefulLength = trimmedTerm.replace(/[%_\\]/g, '').trim().length;
    if (trimmedTerm.length < MIN_SEARCH_TERM_LENGTH || usefulLength < MIN_SEARCH_TERM_LENGTH) {
        throw new ValidationError('searchTerm must contain at least 2 non-wildcard characters');
    }
    if (trimmedTerm.length > MAX_SEARCH_TERM_LENGTH) {
        throw new ValidationError('searchTerm cannot exceed 100 characters');
    }

    return trimmedTerm;
};

/**
 * Busca productos validando el término de búsqueda, ordenamiento, cursor keyset y desglose financiero.
 *
 * @param {object} [params={}] - Criterios de búsqueda, paginación por cursor y parámetros financieros.
 * @param {string} params.searchTerm - Texto a buscar.
 * @param {string|null} [params.country=null] - País opcional de filtrado.
 * @param {number} [params.limit=10] - Tamaño de página (1 a 50).
 * @param {{ value: number|string, id: number, dir: 'next'|'prev' }|null} [params.cursor=null] - Cursor keyset decodificado.
 * @param {string} [params.sortBy='recent'] - Clave de ordenamiento permitida.
 * @param {object} [params.financialParams={}] - Parámetros financieros opcionales para Prepago y COD.
 * @param {object} deps - Repositorios inyectados.
 * @returns {Promise<object>} Resultados paginados por cursor con productos mapeados.
 */
export const searchProducts = async (
    { searchTerm, country = null, limit = 10, cursor = null, sortBy = 'recent', financialParams = {} } = {},
    { productSearchRepository } = {}
) => {
    const trimmedTerm = validateSearchTerm(searchTerm);

    const orderColumn = PRODUCT_SEARCH_SORT_OPTIONS[sortBy];
    if (!orderColumn) {
        throw new ValidationError(
            `Invalid sortBy criterion. Allowed values: ${PRODUCT_SEARCH_SORT_KEYS.join(', ')}`
        );
    }

    const limitInt = clampLimit(limit, 10, 50);
    const cursorData = validateDecodedCursor(cursor, {
        allowStringValue: sortBy === 'name_asc' || sortBy === 'name_desc'
    });
    const validatedFinancialParams = parseFinancialParams(financialParams);

    assertDependencyMethod(productSearchRepository, 'searchProducts', 'productSearchRepository');

    const searchResult = await productSearchRepository.searchProducts({
        searchTerm: trimmedTerm,
        country,
        limit: limitInt,
        cursor: cursorData,
        sortBy
    });

    return {
        orderColumn,
        hasMore: Boolean(searchResult.hasMore),
        isPrev: Boolean(searchResult.isPrev),
        products: (searchResult.products || []).map((product) =>
            mapSearchProduct(product, validatedFinancialParams)
        )
    };
};

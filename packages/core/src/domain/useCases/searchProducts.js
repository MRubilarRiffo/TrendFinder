import { ValidationError } from '../errors/ValidationError.js';
import { parseFinancialParams } from '../math/financialCalculations.js';
import { mapSearchProduct } from './shared/productMapper.js';
import { assertDependencyMethod, clampLimit, validatePositiveInteger } from './shared/validators.js';

export const PRODUCT_SEARCH_SORT_KEYS = [
    'recent',
    'oldest',
    'price_asc',
    'price_desc',
    'name_asc',
    'name_desc'
];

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
 * Busca productos validando el término de búsqueda, ordenamiento, paginación y desglose financiero.
 *
 * @param {object} [params={}] - Criterios de búsqueda, paginación y parámetros financieros.
 * @param {string} params.searchTerm - Texto a buscar.
 * @param {string|null} [params.country=null] - País opcional de filtrado.
 * @param {number} [params.limit=10] - Tamaño de página (1 a 50).
 * @param {number} [params.page=1] - Número de página (entero positivo).
 * @param {string} [params.sortBy='recent'] - Clave de ordenamiento permitida.
 * @param {object} [params.financialParams={}] - Parámetros financieros opcionales para Prepago y COD.
 * @param {object} deps - Repositorios inyectados.
 * @returns {Promise<object>} Resultados paginados con productos mapeados.
 */
export const searchProducts = async (
    { searchTerm, country = null, limit = 10, page = 1, sortBy = 'recent', financialParams = {} } = {},
    { productSearchRepository } = {}
) => {
    const trimmedTerm = validateSearchTerm(searchTerm);

    if (sortBy && !PRODUCT_SEARCH_SORT_KEYS.includes(sortBy)) {
        throw new ValidationError(
            `Invalid sortBy criterion. Allowed values: ${PRODUCT_SEARCH_SORT_KEYS.join(', ')}`
        );
    }

    const pageInt = page !== undefined && page !== null ? validatePositiveInteger(page, 'page') : 1;
    const limitInt = clampLimit(limit, 10, 50);
    const validatedFinancialParams = parseFinancialParams(financialParams);

    assertDependencyMethod(productSearchRepository, 'searchProducts', 'productSearchRepository');

    const searchResult = await productSearchRepository.searchProducts({
        searchTerm: trimmedTerm,
        country,
        limit: limitInt,
        page: pageInt,
        sortBy
    });

    return {
        products: searchResult.products.map((product) => mapSearchProduct(product, validatedFinancialParams)),
        totalMatches: searchResult.totalMatches,
        totalPages: searchResult.totalPages,
        page: searchResult.page,
        limit: searchResult.limit,
        hasNextPage: searchResult.hasNextPage,
        hasPrevPage: searchResult.hasPrevPage
    };
};

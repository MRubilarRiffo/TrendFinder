import { getLatestProducts } from '@trendfinder/core/domain/useCases/getLatestProducts.js';
import { getProductPerformance } from '@trendfinder/core/domain/useCases/getProductPerformance.js';
import {
    searchProducts,
    PRODUCT_SEARCH_SORT_KEYS
} from '@trendfinder/core/domain/useCases/searchProducts.js';
import {
    validateCountry,
    validateDateRange,
    validateFinancialParams,
    validateLimit,
    validatePositiveInt,
    validateSearchTerm,
    validateSortKey
} from '../validators/queryValidators.js';
import {
    formatLatestProductsResponse,
    formatSearchProductsResponse,
    formatProductStatsResponse
} from '../presenters/productPresenter.js';

const parseOptionalPage = (page) => {
    if (page === undefined || page === null || page === '') {
        return 1;
    }
    return validatePositiveInt(page, 'page');
};

/**
 * Crea el controlador HTTP para los endpoints de /api/products.
 *
 * @param {{ productCatalogueRepository: object, productSearchRepository: object, productPerformanceRepository: object }} dependencies - Repositorios inyectados del núcleo.
 * @returns {{ getLatest: Function, search: Function, getStats: Function }} Controladores Express de productos.
 */
export const createProductsController = ({
    productCatalogueRepository,
    productSearchRepository,
    productPerformanceRepository
}) => {
    const getLatest = async (req, res, next) => {
        try {
            const { limit, country } = req.query;

            const normalizedCountry = validateCountry(country);
            const limitInt = validateLimit(limit, { fallback: 10, max: 50 });

            const catalogue = await getLatestProducts(
                { limit: limitInt, country: normalizedCountry },
                { productCatalogueRepository }
            );

            const formattedProducts = formatLatestProductsResponse(catalogue);

            return res.status(200).json({
                success: true,
                totalReturned: formattedProducts.length,
                data: formattedProducts
            });
        } catch (error) {
            return next(error);
        }
    };

    const search = async (req, res, next) => {
        try {
            const { q, country, limit = 10, page = 1, sortBy = 'recent' } = req.query;

            const searchTerm = validateSearchTerm(q);
            const normalizedCountry = validateCountry(country);
            const pageInt = parseOptionalPage(page);
            const limitInt = validateLimit(limit, { fallback: 10, max: 50 });
            const validSortBy = validateSortKey(sortBy, PRODUCT_SEARCH_SORT_KEYS, 'recent');
            const financialParams = validateFinancialParams(req.query);

            const result = await searchProducts(
                {
                    searchTerm,
                    country: normalizedCountry,
                    limit: limitInt,
                    page: pageInt,
                    sortBy: validSortBy,
                    financialParams
                },
                { productSearchRepository }
            );

            const formattedData = formatSearchProductsResponse(result.products);

            return res.status(200).json({
                success: true,
                query: searchTerm,
                pagination: {
                    page: result.page,
                    limit: result.limit,
                    totalMatches: result.totalMatches,
                    totalPages: result.totalPages,
                    hasNextPage: result.hasNextPage,
                    hasPrevPage: result.hasPrevPage
                },
                data: formattedData
            });
        } catch (error) {
            return next(error);
        }
    };

    const getStats = async (req, res, next) => {
        try {
            const { id } = req.params;
            const { startDate, endDate, country } = req.query;

            const productId = validatePositiveInt(id, 'id');
            validateDateRange(startDate, endDate);
            const normalizedCountry = validateCountry(country);
            const financialParams = validateFinancialParams(req.query);

            const performanceData = await getProductPerformance(
                {
                    productId,
                    startDate: startDate || undefined,
                    endDate: endDate || undefined,
                    country: normalizedCountry,
                    financialParams
                },
                { productPerformanceRepository }
            );

            const productStats = formatProductStatsResponse(performanceData);

            return res.status(200).json({
                success: true,
                period: performanceData.period,
                data: productStats
            });
        } catch (error) {
            return next(error);
        }
    };

    return {
        getLatest,
        search,
        getStats
    };
};

import {
    getSellers as getSellersUseCase,
    SELLER_SORT_KEYS
} from '@trendfinder/core/domain/useCases/getSellers.js';
import { getSellerDetails } from '@trendfinder/core/domain/useCases/getSellerDetails.js';
import {
    parsePeriodQuery,
    validateCountry,
    validateLimit,
    validateOptionalBadge,
    validateOptionalSearchTerm,
    validatePositiveInt,
    validateSortKey
} from '../validators/queryValidators.js';
import { decodeCursor, buildPaginationCursors } from '../pagination/cursorPagination.js';
import { formatSellersResponse, formatSellerDetailsResponse } from '../presenters/sellerPresenter.js';

/**
 * Crea el controlador HTTP para los endpoints de /api/sellers.
 *
 * @param {{ sellerRepository: object }} dependencies - Repositorio de vendedores inyectado del núcleo.
 * @returns {{ getSellers: Function, getSellerById: Function }} Controladores Express de vendedores.
 */
export const createSellersController = ({ sellerRepository }) => {
    const getSellers = async (req, res, next) => {
        try {
            const {
                days = 7,
                startDate,
                endDate,
                country,
                badge,
                q,
                sortBy = 'sales_desc',
                cursor,
                limit = 10
            } = req.query;

            const period = parsePeriodQuery({ days, startDate, endDate });
            const normalizedCountry = validateCountry(country);
            const validBadge = validateOptionalBadge(badge);
            const searchTerm = validateOptionalSearchTerm(q);
            const validSortBy = validateSortKey(sortBy, SELLER_SORT_KEYS, 'sales_desc');
            const limitInt = validateLimit(limit, { fallback: 10, max: 50 });
            const allowStringValue = validSortBy === 'name_asc';
            const cursorData = decodeCursor(cursor, { allowStringValue });

            const result = await getSellersUseCase(
                {
                    ...period,
                    country: normalizedCountry,
                    badge: validBadge,
                    searchTerm,
                    sortBy: validSortBy,
                    cursor: cursorData,
                    limit: limitInt
                },
                { sellerRepository }
            );

            const pagination = buildPaginationCursors({
                results: result.sellers,
                orderColumn: result.orderColumn,
                hasMore: result.hasMore,
                isPrev: result.isPrev,
                currentCursor: cursor || null,
                allowStringValue
            });

            return res.status(200).json(formatSellersResponse(result, pagination, limitInt));
        } catch (error) {
            return next(error);
        }
    };

    const getSellerById = async (req, res, next) => {
        try {
            const sellerId = validatePositiveInt(req.params.id, 'id');
            const { days = 7, startDate, endDate } = req.query;
            const period = parsePeriodQuery({ days, startDate, endDate });

            const result = await getSellerDetails({ sellerId, ...period }, { sellerRepository });

            return res.status(200).json(formatSellerDetailsResponse(result));
        } catch (error) {
            return next(error);
        }
    };

    return {
        getSellers,
        getSellerById
    };
};

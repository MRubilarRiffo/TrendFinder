import {
    getSalesPerformance,
    SALES_SORT_OPTIONS
} from '@trendfinder/core/domain/useCases/getSalesPerformance.js';
import {
    parsePeriodQuery,
    validateCountry,
    validateFinancialParams,
    validateLimit,
    validateOptionalPositiveInt,
    validateSortKey
} from '../validators/queryValidators.js';
import { decodeCursor, buildPaginationCursors } from '../pagination/cursorPagination.js';
import { formatSalesPerformanceResponse } from '../presenters/salesPresenter.js';

const ALLOWED_SORT_KEYS = Object.keys(SALES_SORT_OPTIONS);

/**
 * Crea el controlador HTTP para los endpoints de /api/sales.
 *
 * @param {{ salesRepository: object }} dependencies - Repositorio de ventas inyectado del núcleo.
 * @returns {{ getSalesStats: Function }} Controladores Express de ventas.
 */
export const createSalesController = ({ salesRepository }) => {
    const getSalesStats = async (req, res, next) => {
        try {
            const {
                days = 7,
                startDate,
                endDate,
                country,
                sellerId,
                sortBy = 'profit',
                limit = 10,
                cursor
            } = req.query;

            const period = parsePeriodQuery({ days, startDate, endDate });
            const validSortBy = validateSortKey(sortBy, ALLOWED_SORT_KEYS, 'profit');
            const normalizedCountry = validateCountry(country);
            const validSellerId = validateOptionalPositiveInt(sellerId, 'sellerId');
            const limitInt = validateLimit(limit, { fallback: 10, max: 50 });
            const cursorData = decodeCursor(cursor);
            const financialParams = validateFinancialParams(req.query);

            const performanceResponse = await getSalesPerformance(
                {
                    ...period,
                    country: normalizedCountry,
                    sellerId: validSellerId,
                    sortBy: validSortBy,
                    limit: limitInt,
                    cursor: cursorData,
                    financialParams
                },
                { salesRepository }
            );

            const pagination = buildPaginationCursors({
                results: performanceResponse.rows,
                orderColumn: performanceResponse.orderColumn,
                hasMore: performanceResponse.hasMore,
                isPrev: performanceResponse.isPrev,
                currentCursor: cursor || null
            });

            return res.status(200).json(formatSalesPerformanceResponse(performanceResponse, pagination));
        } catch (error) {
            return next(error);
        }
    };

    return { getSalesStats };
};

import { ValidationError } from '@trendfinder/core/domain/errors/ValidationError.js';
import {
    getSalesPerformance,
    VALID_SALES_PERIODS,
    SALES_SORT_OPTIONS
} from '@trendfinder/core/domain/useCases/getSalesPerformance.js';
import {
    validateCountry,
    validateDateRange,
    validateFinancialParams,
    validateLimit,
    validatePositiveInt,
    validateSortKey
} from '../validators/queryValidators.js';
import { decodeCursor, buildPaginationCursors } from '../pagination/cursorPagination.js';
import { formatSalesPerformanceResponse } from '../presenters/salesPresenter.js';

const ALLOWED_SORT_KEYS = Object.keys(SALES_SORT_OPTIONS);

const parseSalesPeriodQuery = ({ days, startDate, endDate }) => {
    const hasStart = startDate !== undefined && startDate !== '';
    const hasEnd = endDate !== undefined && endDate !== '';

    if (hasStart || hasEnd) {
        validateDateRange(startDate, endDate, { requireBoth: true });
        return {
            days: undefined,
            startDate,
            endDate
        };
    }

    const periodDays = validatePositiveInt(days, 'days');
    if (!VALID_SALES_PERIODS.includes(periodDays)) {
        throw new ValidationError(`Periodo inválido. Valores permitidos: ${VALID_SALES_PERIODS.join(', ')}`);
    }

    return {
        days: periodDays,
        startDate: undefined,
        endDate: undefined
    };
};

/**
 * Crea el controlador HTTP para los endpoints de /api/sales.
 *
 * @param {{ salesSnapshotRepository: object, salesRepository: object }} dependencies - Repositorios inyectados del núcleo.
 * @returns {{ getSalesStats: Function }} Controladores Express de ventas.
 */
export const createSalesController = ({ salesSnapshotRepository, salesRepository }) => {
    const getSalesStats = async (req, res, next) => {
        try {
            const {
                days = 7,
                startDate,
                endDate,
                country,
                sortBy = 'profit',
                limit = 10,
                cursor
            } = req.query;

            const period = parseSalesPeriodQuery({ days, startDate, endDate });
            const validSortBy = validateSortKey(sortBy, ALLOWED_SORT_KEYS, 'profit');
            const normalizedCountry = validateCountry(country);
            const limitInt = validateLimit(limit, { fallback: 10, max: 50 });
            const cursorData = decodeCursor(cursor);
            const financialParams = validateFinancialParams(req.query);

            const performanceResponse = await getSalesPerformance(
                {
                    ...period,
                    country: normalizedCountry,
                    sortBy: validSortBy,
                    limit: limitInt,
                    cursor: cursorData,
                    financialParams
                },
                { salesSnapshotRepository, salesRepository }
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

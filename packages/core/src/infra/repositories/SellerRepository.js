import { QueryTypes } from 'sequelize';
import { ValidationError } from '../../domain/errors/ValidationError.js';
import { MAX_PG_INT, clampLimit } from '../../domain/useCases/shared/validators.js';
import { buildKeysetClause, extractSearchTokens } from './sqlSearch.js';

const SELLER_SORT_CONFIG = {
    sales_desc: { column: 'COALESCE(sa."totalUnitsSold", 0)', dir: 'DESC', isNumeric: true },
    products_desc: { column: 'COALESCE(cs."productCount", 0)', dir: 'DESC', isNumeric: true },
    stock_desc: { column: 'COALESCE(cs."totalStock", 0)', dir: 'DESC', isNumeric: true },
    name_asc: { column: 's."name"', dir: 'ASC', isNumeric: false }
};

const mapSellerSummaryRow = (row) => ({
    id: Number(row.id),
    dropiId: Number(row.dropiId),
    country: row.country,
    name: row.name,
    storeName: row.storeName ?? null,
    badge: row.badge ?? null,
    planName: row.planName ?? null,
    productCount: Number(row.productCount) || 0,
    totalStock: Number(row.totalStock) || 0,
    totalUnitsSold: Number(row.totalUnitsSold) || 0
});

/**
 * Adaptador de persistencia para consultas agregadas y paginadas por cursor de vendedores.
 * Utiliza CTEs independientes para evitar fan-out entre Stocks (1:1) y ProductSales (1:N).
 */
export class SellerRepository {
    constructor({ sequelize }) {
        this.sequelize = sequelize;
    }

    /**
     * Lista vendedores con métricas dinámicas del periodo, filtros y paginación keyset SQL.
     *
     * @param {object} params - Parámetros de consulta y ventana temporal.
     * @returns {Promise<{ sellers: object[], hasMore: boolean, isPrev: boolean }>}
     */
    async findSellers({
        startDate,
        endDate,
        country = null,
        badge = null,
        searchTerm = null,
        sortBy = 'sales_desc',
        cursor = null,
        limit = 10
    }) {
        const limitInt = clampLimit(limit, 10, 50);
        const sortSpec = SELLER_SORT_CONFIG[sortBy];
        if (!sortSpec) {
            throw new ValidationError(
                `Invalid sortBy criterion. Allowed values: ${Object.keys(SELLER_SORT_CONFIG).join(', ')}`
            );
        }
        const { cursorSql, replacements, orderSql, isPrev } = buildKeysetClause({
            sortSpec,
            idColumn: 's."id"',
            cursor
        });

        replacements.startDate = startDate;
        replacements.endDate = endDate;
        replacements.limitPlusOne = limitInt + 1;

        const whereConditions = [];
        if (country) {
            whereConditions.push('s."country" = :country');
            replacements.country = country;
        }
        if (badge && typeof badge === 'string' && badge.trim().length > 0) {
            whereConditions.push('UPPER(s."badge") = UPPER(:badge)');
            replacements.badge = badge.trim();
        }
        if (searchTerm && typeof searchTerm === 'string' && searchTerm.trim().length > 0) {
            const trimmed = searchTerm.trim();
            const tokens = extractSearchTokens(trimmed);
            if (tokens.length > 0) {
                const tokenClauses = tokens.map((token, idx) => {
                    const paramKey = `searchToken${idx}`;
                    replacements[paramKey] = `%${token}%`;
                    return `(s."name" ILIKE :${paramKey} OR COALESCE(s."storeName", '') ILIKE :${paramKey})`;
                });
                const textClause = tokenClauses.join(' AND ');

                if (/^\d+$/.test(trimmed)) {
                    const numericId = Number(trimmed);
                    if (Number.isSafeInteger(numericId) && numericId <= MAX_PG_INT) {
                        replacements.numericId = numericId;
                        whereConditions.push(
                            `(s."dropiId" = :numericId OR s."id" = :numericId OR (${textClause}))`
                        );
                    } else {
                        whereConditions.push(`(${textClause})`);
                    }
                } else {
                    whereConditions.push(`(${textClause})`);
                }
            }
        }
        if (cursorSql) {
            whereConditions.push(cursorSql);
        }

        const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : '';

        const sql = `
            WITH catalog_stats AS (
                SELECT
                    p."SellerId" AS seller_id,
                    COUNT(p."id")::bigint AS "productCount",
                    COALESCE(SUM(st."quantity"), 0)::bigint AS "totalStock"
                FROM "Products" p
                LEFT JOIN "Stocks" st ON st."ProductId" = p."id"
                WHERE p."SellerId" IS NOT NULL
                GROUP BY p."SellerId"
            ),
            sales_stats AS (
                SELECT
                    p."SellerId" AS seller_id,
                    COALESCE(SUM(ps."quantitySold"), 0)::bigint AS "totalUnitsSold"
                FROM "Products" p
                INNER JOIN "ProductSales" ps ON ps."ProductId" = p."id"
                WHERE p."SellerId" IS NOT NULL
                  AND ps."saleDate" >= :startDate
                  AND ps."saleDate" <= :endDate
                GROUP BY p."SellerId"
            )
            SELECT
                s."id",
                s."dropiId",
                s."country",
                s."name",
                s."storeName",
                s."badge",
                s."planName",
                COALESCE(cs."productCount", 0) AS "productCount",
                COALESCE(cs."totalStock", 0) AS "totalStock",
                COALESCE(sa."totalUnitsSold", 0) AS "totalUnitsSold"
            FROM "Sellers" s
            LEFT JOIN catalog_stats cs ON cs.seller_id = s."id"
            LEFT JOIN sales_stats sa ON sa.seller_id = s."id"
            ${whereClause}
            ORDER BY ${orderSql}
            LIMIT :limitPlusOne
        `;

        const rawRows = await this.sequelize.query(sql, {
            replacements,
            type: QueryTypes.SELECT
        });

        const hasMore = rawRows.length > limitInt;
        const paged = hasMore ? rawRows.slice(0, limitInt) : rawRows;
        if (isPrev) paged.reverse();

        return {
            sellers: paged.map(mapSellerSummaryRow),
            hasMore,
            isPrev
        };
    }

    /**
     * Obtiene la ficha de un vendedor específico junto con sus métricas agregadas del periodo.
     *
     * @param {object} params - Identificador del vendedor y ventana temporal.
     * @returns {Promise<object|null>}
     */
    async findSellerById({ sellerId, startDate, endDate }) {
        const sql = `
            WITH catalog_stats AS (
                SELECT
                    p."SellerId" AS seller_id,
                    COUNT(p."id")::bigint AS "productCount",
                    COALESCE(SUM(st."quantity"), 0)::bigint AS "totalStock"
                FROM "Products" p
                LEFT JOIN "Stocks" st ON st."ProductId" = p."id"
                WHERE p."SellerId" = :sellerId
                GROUP BY p."SellerId"
            ),
            sales_stats AS (
                SELECT
                    p."SellerId" AS seller_id,
                    COALESCE(SUM(ps."quantitySold"), 0)::bigint AS "totalUnitsSold"
                FROM "Products" p
                INNER JOIN "ProductSales" ps ON ps."ProductId" = p."id"
                WHERE p."SellerId" = :sellerId
                  AND ps."saleDate" >= :startDate
                  AND ps."saleDate" <= :endDate
                GROUP BY p."SellerId"
            )
            SELECT
                s."id",
                s."dropiId",
                s."country",
                s."name",
                s."storeName",
                s."badge",
                s."planName",
                COALESCE(cs."productCount", 0) AS "productCount",
                COALESCE(cs."totalStock", 0) AS "totalStock",
                COALESCE(sa."totalUnitsSold", 0) AS "totalUnitsSold"
            FROM "Sellers" s
            LEFT JOIN catalog_stats cs ON cs.seller_id = s."id"
            LEFT JOIN sales_stats sa ON sa.seller_id = s."id"
            WHERE s."id" = :sellerId
            LIMIT 1
        `;

        const rows = await this.sequelize.query(sql, {
            replacements: { sellerId, startDate, endDate },
            type: QueryTypes.SELECT
        });

        if (!rows || rows.length === 0) return null;
        return mapSellerSummaryRow(rows[0]);
    }
}

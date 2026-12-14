import { Op, literal } from 'sequelize';
import { clampLimit } from '../../domain/useCases/shared/validators.js';
import { primaryImageAttribute } from './sqlProjections.js';
import { buildKeysetClause, extractSearchTokens } from './sqlSearch.js';

const MAX_PG_INT = 2147483647;

export const SEARCH_SORT_CONFIG = {
    recent: { column: '"Product"."id"', dir: 'DESC', isIdOnly: true, isNumeric: true },
    oldest: { column: '"Product"."id"', dir: 'ASC', isIdOnly: true, isNumeric: true },
    price_asc: { column: '"Product"."sale_price"', dir: 'ASC', isIdOnly: false, isNumeric: true },
    price_desc: { column: '"Product"."sale_price"', dir: 'DESC', isIdOnly: false, isNumeric: true },
    name_asc: { column: '"Product"."name"', dir: 'ASC', isIdOnly: false, isNumeric: false },
    name_desc: { column: '"Product"."name"', dir: 'DESC', isIdOnly: false, isNumeric: false }
};

const buildSearchWhereConditions = ({ searchTerm, country }) => {
    const whereConditions = [];
    if (country) {
        whereConditions.push({ country });
    }

    const trimmed = (searchTerm || '').trim();
    const tokens = extractSearchTokens(trimmed);

    if (tokens.length > 0) {
        const textMatchConditions = tokens.map((token) => ({
            name: { [Op.iLike]: `%${token}%` }
        }));

        if (/^\d+$/.test(trimmed)) {
            const numericId = Number(trimmed);
            if (Number.isSafeInteger(numericId) && numericId <= MAX_PG_INT) {
                whereConditions.push({
                    [Op.or]: [{ dropiId: numericId }, { id: numericId }, { [Op.and]: textMatchConditions }]
                });
            } else {
                whereConditions.push({ [Op.and]: textMatchConditions });
            }
        } else {
            whereConditions.push({ [Op.and]: textMatchConditions });
        }
    }

    return whereConditions;
};

/**
 * Adaptador de persistencia para búsqueda tokenizada y paginación keyset por cursor de productos.
 */
export class ProductSearchRepository {
    constructor({ Product, Stock, sequelize }) {
        this.Product = Product;
        this.Stock = Stock;
        this.sequelize = sequelize;
    }

    /**
     * Busca productos por nombre, id o dropiId con paginación keyset por cursor SQL (`LIMIT limit + 1`).
     *
     * @param {object} params - Parámetros de búsqueda.
     * @param {string} [params.searchTerm] - Término de búsqueda textual o numérico.
     * @param {string|null} [params.country=null] - País opcional.
     * @param {number} [params.limit=10] - Límite por página (acotado entre 1 y 50).
     * @param {{ value: number|string, id: number, dir: 'next'|'prev' }|null} [params.cursor=null] - Cursor keyset decodificado.
     * @param {string} [params.sortBy='recent'] - Clave de ordenamiento de SEARCH_SORT_CONFIG.
     * @returns {Promise<{ products: object[], hasMore: boolean, isPrev: boolean }>}
     */
    async searchProducts({ searchTerm, country = null, limit = 10, cursor = null, sortBy = 'recent' }) {
        const limitInt = clampLimit(limit, 10, 50);
        const sortSpec = SEARCH_SORT_CONFIG[sortBy] || SEARCH_SORT_CONFIG.recent;
        const { cursorSql, replacements, orderSequelize, isPrev } = buildKeysetClause({
            sortSpec,
            idColumn: '"Product"."id"',
            cursor
        });

        const whereConditions = buildSearchWhereConditions({ searchTerm, country });
        if (cursorSql) {
            whereConditions.push(literal(cursorSql));
        }

        const whereClause =
            whereConditions.length === 0
                ? {}
                : whereConditions.length === 1
                  ? whereConditions[0]
                  : { [Op.and]: whereConditions };

        const rows = await this.Product.findAll({
            attributes: [
                'id',
                'name',
                'country',
                'sale_price',
                primaryImageAttribute(this.sequelize, 'Product')
            ],
            where: whereClause,
            replacements,
            include: [
                {
                    model: this.Stock,
                    attributes: ['quantity']
                }
            ],
            order: orderSequelize,
            limit: limitInt + 1,
            subQuery: false
        });

        const hasMore = rows.length > limitInt;
        const paged = hasMore ? rows.slice(0, limitInt) : rows;
        if (isPrev) paged.reverse();

        return {
            products: paged,
            hasMore,
            isPrev
        };
    }
}

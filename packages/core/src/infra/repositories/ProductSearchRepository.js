import { Op } from 'sequelize';
import { clampLimit } from '../../domain/useCases/shared/validators.js';
import { primaryImageAttribute } from './sqlProjections.js';

/**
 * Divide una cadena de búsqueda en tokens seguros neutralizando comodines SQL LIKE.
 */
export const extractSearchTokens = (str) => {
    if (!str || typeof str !== 'string') return [];
    return str
        .replace(/[%_\\]/g, ' ')
        .split(/\s+/)
        .filter((token) => token.length > 0);
};

export const ORDER_MAP = {
    recent: [
        ['createdAt', 'DESC'],
        ['id', 'DESC']
    ],
    oldest: [
        ['createdAt', 'ASC'],
        ['id', 'ASC']
    ],
    price_asc: [
        ['sale_price', 'ASC'],
        ['id', 'ASC']
    ],
    price_desc: [
        ['sale_price', 'DESC'],
        ['id', 'ASC']
    ],
    name_asc: [
        ['name', 'ASC'],
        ['id', 'ASC']
    ],
    name_desc: [
        ['name', 'DESC'],
        ['id', 'ASC']
    ]
};

const buildSearchWhereClause = ({ searchTerm, country }) => {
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
            const numericId = parseInt(trimmed, 10);
            whereConditions.push({
                [Op.or]: [{ dropiId: numericId }, { id: numericId }, { [Op.and]: textMatchConditions }]
            });
        } else {
            whereConditions.push({ [Op.and]: textMatchConditions });
        }
    }

    return whereConditions.length > 0 ? { [Op.and]: whereConditions } : {};
};

/**
 * Adaptador de persistencia para búsqueda tokenizada y paginada de productos.
 */
export class ProductSearchRepository {
    constructor({ Product, Stock, sequelize }) {
        this.Product = Product;
        this.Stock = Stock;
        this.sequelize = sequelize;
    }

    /**
     * Busca productos por nombre, id o dropiId con paginación por página y ordenamiento.
     * @param {object} params Parámetros de búsqueda.
     * @param {string} [params.searchTerm] Término de búsqueda textual o numérico.
     * @param {string|null} [params.country=null] País opcional.
     * @param {number} [params.limit=10] Límite por página (acotado entre 1 y 50).
     * @param {number} [params.page=1] Número de página (1-based).
     * @param {string} [params.sortBy='recent'] Clave de ordenamiento de ORDER_MAP.
     * @returns {Promise<{ products: object[], totalMatches: number, totalPages: number, page: number, limit: number, hasNextPage: boolean, hasPrevPage: boolean }>}
     */
    async searchProducts({ searchTerm, country = null, limit = 10, page = 1, sortBy = 'recent' }) {
        const limitInt = clampLimit(limit, 10, 50);
        const pageInt = Math.max(parseInt(page, 10) || 1, 1);
        const offset = (pageInt - 1) * limitInt;

        const whereClause = buildSearchWhereClause({ searchTerm, country });
        const order = ORDER_MAP[sortBy] || ORDER_MAP.recent;

        const { count, rows } = await this.Product.findAndCountAll({
            attributes: [
                'id',
                'name',
                'country',
                'sale_price',
                primaryImageAttribute(this.sequelize, 'Product')
            ],
            where: whereClause,
            include: [
                {
                    model: this.Stock,
                    attributes: ['quantity']
                }
            ],
            order,
            limit: limitInt,
            offset,
            distinct: true
        });

        const totalPages = Math.ceil(count / limitInt) || (count > 0 ? 1 : 0);

        return {
            products: rows,
            totalMatches: count,
            totalPages,
            page: pageInt,
            limit: limitInt,
            hasNextPage: pageInt < totalPages,
            hasPrevPage: pageInt > 1 && totalPages > 0
        };
    }
}

import { clampLimit } from '../../domain/useCases/shared/validators.js';
import { primaryImageAttribute } from './sqlProjections.js';

/**
 * Adaptador de persistencia para consultar los productos más recientes del catálogo.
 */
export class ProductCatalogueRepository {
    constructor({ Product, Stock, sequelize }) {
        this.Product = Product;
        this.Stock = Stock;
        this.sequelize = sequelize;
    }

    /**
     * Obtiene los productos más recientes ordenados por fecha de creación e id descendentes.
     * @param {object} [params] Opciones de filtrado y límite.
     * @param {number} [params.limit=10] Cantidad máxima de registros (acotada entre 1 y 50).
     * @param {string|null} [params.country=null] País opcional para filtrar.
     * @returns {Promise<object[]>}
     */
    async findLatestProducts({ limit = 10, country = null } = {}) {
        const limitInt = clampLimit(limit, 10, 50);
        const whereClause = country ? { country } : {};

        return this.Product.findAll({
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
            order: [
                ['createdAt', 'DESC'],
                ['id', 'DESC']
            ],
            limit: limitInt
        });
    }
}

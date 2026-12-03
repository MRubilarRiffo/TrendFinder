import { Op } from 'sequelize';

/**
 * Adaptador de persistencia para consultas de rendimiento individual de un producto.
 */
export class ProductPerformanceRepository {
    constructor({ Product, Stock, ProductSale }) {
        this.Product = Product;
        this.Stock = Stock;
        this.ProductSale = ProductSale;
    }

    /**
     * Recupera un producto con su stock y ventas registradas dentro del rango indicado.
     * @param {number} productId Identificador interno del producto.
     * @param {Date} start Fecha inicial inclusiva.
     * @param {Date} end Fecha final inclusiva.
     * @param {string|null} [country=null] País opcional para validar pertenencia.
     * @returns {Promise<object[]>}
     */
    async findProductPerformance(productId, start, end, country = null) {
        const whereProduct = { id: productId };
        if (country) {
            whereProduct.country = country;
        }

        return this.Product.findAll({
            where: whereProduct,
            include: [
                {
                    model: this.Stock,
                    attributes: ['quantity']
                },
                {
                    model: this.ProductSale,
                    required: false,
                    where: {
                        saleDate: {
                            [Op.gte]: start,
                            [Op.lte]: end
                        }
                    },
                    order: [['saleDate', 'ASC']]
                }
            ]
        });
    }
}

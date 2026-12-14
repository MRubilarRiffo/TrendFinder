import { Op } from 'sequelize';
import { primaryImageAttribute } from './sqlProjections.js';

/**
 * Adaptador de persistencia para consultas de rendimiento individual de un producto.
 */
export class ProductPerformanceRepository {
    constructor({ Product, ProductVariation, Stock, ProductSale, Seller, sequelize }) {
        this.Product = Product;
        this.ProductVariation = ProductVariation;
        this.Stock = Stock;
        this.ProductSale = ProductSale;
        this.Seller = Seller;
        this.sequelize = sequelize;
    }

    /**
     * Recupera un producto con su stock, variaciones y ventas registradas dentro del rango indicado.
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
            attributes: [
                'id',
                'dropiId',
                'name',
                'country',
                'sale_price',
                'url',
                primaryImageAttribute(this.sequelize, 'Product')
            ],
            where: whereProduct,
            include: [
                {
                    model: this.Stock,
                    attributes: ['quantity']
                },
                {
                    model: this.ProductVariation,
                    attributes: ['id', 'dropiVariationId', 'sku', 'sale_price', 'stock', 'attributes'],
                    required: false
                },
                {
                    model: this.ProductSale,
                    attributes: ['quantitySold', 'saleDate'],
                    required: false,
                    where: {
                        saleDate: {
                            [Op.gte]: start,
                            [Op.lte]: end
                        }
                    },
                    order: [['saleDate', 'ASC']]
                },
                ...(this.Seller
                    ? [
                          {
                              model: this.Seller,
                              attributes: ['id', 'dropiId', 'name', 'storeName', 'badge', 'planName'],
                              required: false
                          }
                      ]
                    : [])
            ],
            order: [[this.ProductVariation, 'id', 'ASC']]
        });
    }
}

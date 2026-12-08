import { Op } from 'sequelize';
import { primaryImageAttribute } from './sqlProjections.js';

/**
 * Adaptador de persistencia para ingesta y analítica agregada de ventas sobre ProductSales.
 */
export class SalesRepository {
    constructor({ ProductSale, Product, Stock, sequelize }) {
        this.ProductSale = ProductSale;
        this.Product = Product;
        this.Stock = Stock;
        this.sequelize = sequelize;
    }

    /**
     * Registra un evento de venta individual.
     * @param {object} saleData Datos de la venta (ProductId, quantitySold, saleDate).
     * @param {object|null} [transaction=null] Transacción Sequelize opcional.
     * @returns {Promise<object>}
     */
    async createSale(saleData, transaction = null) {
        const options = transaction ? { transaction } : {};
        return this.ProductSale.create(saleData, options);
    }

    /**
     * Agrega métricas de ventas por producto directamente en PostgreSQL para un rango inclusivo,
     * separando ventas previas y recientes respecto a midDate.
     *
     * @param {object} params Parámetros de consulta.
     * @param {Date} params.startDate Inicio inclusivo del periodo.
     * @param {Date} params.endDate Fin inclusivo del periodo.
     * @param {Date} params.midDate Punto de corte entre ventas previas y recientes.
     * @param {string|null} [params.country=null] País opcional para filtrar productos.
     * @returns {Promise<object[]>}
     */
    async aggregateSalesByDateRange({ startDate, endDate, midDate, country = null }) {
        const midDateStr = midDate.toISOString().replace('T', ' ').replace('Z', ' +00:00');
        const { fn, col, literal } = this.sequelize;
        const whereProduct = country ? { country } : undefined;

        return this.ProductSale.findAll({
            attributes: [
                'ProductId',
                [fn('SUM', col('ProductSale.quantitySold')), 'totalQuantitySold'],
                [
                    literal(
                        'SUM(CASE WHEN "ProductSale"."saleDate" >= :midDateStr THEN "ProductSale"."quantitySold" ELSE 0 END)'
                    ),
                    'recentSales'
                ],
                [
                    literal(
                        'SUM(CASE WHEN "ProductSale"."saleDate" < :midDateStr THEN "ProductSale"."quantitySold" ELSE 0 END)'
                    ),
                    'oldSales'
                ]
            ],
            replacements: { midDateStr },
            where: {
                saleDate: {
                    [Op.gte]: startDate,
                    [Op.lte]: endDate
                }
            },
            include: [
                {
                    model: this.Product,
                    attributes: [
                        'id',
                        'name',
                        'country',
                        'sale_price',
                        'url',
                        primaryImageAttribute(this.sequelize, 'Product')
                    ],
                    where: whereProduct,
                    required: true,
                    include: [
                        {
                            model: this.Stock,
                            attributes: ['id', 'quantity'],
                            required: false
                        }
                    ]
                }
            ],
            group: ['ProductSale.ProductId', 'Product.id', 'Product->Stock.id'],
            raw: true,
            nest: true
        });
    }

    /**
     * Agrega las unidades vendidas por producto y día calendario UTC en el rango [startDate, endDate].
     * Permite acotar por lista de productIds para cargar sparklines únicamente de la página activa.
     *
     * @param {object} params Límites del periodo y filtro opcional de productos.
     * @param {Date} params.startDate Inicio inclusivo.
     * @param {Date} params.endDate Fin inclusivo.
     * @param {number[]|null} [params.productIds=null] Lista opcional de ProductId a consultar.
     * @returns {Promise<object[]>}
     */
    async findDailySalesForPeriod({ startDate, endDate, productIds = null }) {
        if (Array.isArray(productIds) && productIds.length === 0) {
            return [];
        }

        const { fn, col, literal } = this.sequelize;
        const dayExpression = literal(`TO_CHAR("saleDate" AT TIME ZONE 'UTC', 'YYYY-MM-DD')`);
        const where = {
            saleDate: {
                [Op.gte]: startDate,
                [Op.lte]: endDate
            }
        };

        if (Array.isArray(productIds) && productIds.length > 0) {
            where.ProductId = productIds;
        }

        return this.ProductSale.findAll({
            attributes: [
                'ProductId',
                [dayExpression, 'saleDay'],
                [fn('SUM', col('quantitySold')), 'dailyQty']
            ],
            where,
            group: ['ProductId', dayExpression],
            order: [[dayExpression, 'ASC']],
            raw: true
        });
    }
}

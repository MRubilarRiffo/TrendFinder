import { Op } from 'sequelize';
import { primaryImageAttribute } from './sqlProjections.js';

/**
 * Adaptador de persistencia para ingesta y analítica de ventas sobre ProductSales.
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
     * Obtiene las ventas en un rango de fechas junto con el producto y su stock asociado.
     * @param {object} params Parámetros de consulta.
     * @param {Date} params.startDate Fecha inicial inclusiva.
     * @param {Date} params.endDate Fecha final inclusiva.
     * @param {string|null} [params.country=null] País opcional para filtrar productos.
     * @returns {Promise<object[]>}
     */
    async findSalesByDateRange({ startDate, endDate, country = null }) {
        const whereProduct = country ? { country } : undefined;
        return this.ProductSale.findAll({
            attributes: ['ProductId', 'quantitySold', 'saleDate'],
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
                        'suggested_price',
                        'url',
                        primaryImageAttribute(this.sequelize, 'Product')
                    ],
                    where: whereProduct,
                    include: [
                        {
                            model: this.Stock,
                            attributes: ['quantity']
                        }
                    ]
                }
            ],
            order: [['saleDate', 'ASC']]
        });
    }

    /**
     * Agrega métricas de ventas por producto separando la primera y segunda mitad del periodo.
     * @param {object} params Ventana temporal semiabierta [startDate, endDate).
     * @param {Date} params.startDate Inicio inclusivo del periodo.
     * @param {Date} params.endDate Fin exclusivo del periodo.
     * @param {Date} params.midDate Punto de corte entre ventas previas y recientes.
     * @returns {Promise<object[]>}
     */
    async aggregateSalesForPeriod({ startDate, endDate, midDate }) {
        const midDateStr = midDate.toISOString().replace('T', ' ').replace('Z', ' +00:00');
        const { fn, col, literal } = this.sequelize;

        return this.ProductSale.findAll({
            attributes: [
                'ProductId',
                [fn('SUM', col('quantitySold')), 'totalQuantitySold'],
                [
                    literal(
                        'SUM("ProductSale"."quantitySold" * (CASE WHEN ("Product"."suggested_price" - "Product"."sale_price") > 0 THEN ("Product"."suggested_price" - "Product"."sale_price") ELSE 0 END))'
                    ),
                    'totalProfit'
                ],
                [literal('SUM("ProductSale"."quantitySold" * "Product"."sale_price")'), 'totalRevenue'],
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
                    [Op.lt]: endDate
                }
            },
            include: [
                {
                    model: this.Product,
                    attributes: ['id', 'sale_price', 'suggested_price']
                }
            ],
            group: ['ProductId', 'Product.id', 'Product.sale_price', 'Product.suggested_price'],
            raw: true,
            nest: true
        });
    }

    /**
     * Agrega las unidades vendidas por producto y día calendario UTC en el rango [startDate, endDate).
     * @param {object} params Límites del periodo.
     * @param {Date} params.startDate Inicio inclusivo.
     * @param {Date} params.endDate Fin exclusivo.
     * @returns {Promise<object[]>}
     */
    async findDailySalesForPeriod({ startDate, endDate }) {
        const { fn, col, literal } = this.sequelize;
        const dayExpression = literal(`TO_CHAR("saleDate" AT TIME ZONE 'UTC', 'YYYY-MM-DD')`);

        return this.ProductSale.findAll({
            attributes: [
                'ProductId',
                [dayExpression, 'saleDay'],
                [fn('SUM', col('quantitySold')), 'dailyQty']
            ],
            where: {
                saleDate: {
                    [Op.gte]: startDate,
                    [Op.lt]: endDate
                }
            },
            group: ['ProductId', dayExpression],
            raw: true
        });
    }
}

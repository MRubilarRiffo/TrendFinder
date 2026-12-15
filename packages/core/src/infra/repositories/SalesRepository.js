import { Op, QueryTypes } from 'sequelize';
import { primaryImageAttribute } from './sqlProjections.js';

const mapSellerSalesAggregateRow = (row) => ({
    ProductId: Number(row.ProductId),
    totalQuantitySold: Number(row.totalQuantitySold) || 0,
    recentSales: Number(row.recentSales) || 0,
    oldSales: Number(row.oldSales) || 0,
    Product: {
        id: Number(row.ProductId),
        name: row.name,
        country: row.country,
        sale_price: row.sale_price,
        url: row.url,
        image: row.image ?? null,
        Stock:
            row.stockId !== null && row.stockId !== undefined
                ? { id: Number(row.stockId), quantity: Number(row.stockQuantity) || 0 }
                : null
    }
});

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
     * Cuando sellerId está presente, parte de Products con LEFT JOIN a ProductSales para incluir
     * también productos del vendedor con 0 ventas en la ventana evaluada.
     *
     * @param {object} params Parámetros de consulta.
     * @param {Date} params.startDate Inicio inclusivo del periodo.
     * @param {Date} params.endDate Fin inclusivo del periodo.
     * @param {Date} params.midDate Punto de corte entre ventas previas y recientes.
     * @param {string|null} [params.country=null] País opcional para filtrar productos.
     * @param {number|null} [params.sellerId=null] Identificador opcional del vendedor.
     * @returns {Promise<object[]>}
     */
    async aggregateSalesByDateRange({ startDate, endDate, midDate, country = null, sellerId = null }) {
        const midDateStr = midDate.toISOString().replace('T', ' ').replace('Z', ' +00:00');

        if (sellerId !== null && sellerId !== undefined) {
            const whereParts = ['p."SellerId" = :sellerId'];
            const replacements = { sellerId, startDate, endDate, midDateStr };
            if (country) {
                whereParts.push('p."country" = :country');
                replacements.country = country;
            }

            const sql = `
                SELECT
                    p."id" AS "ProductId",
                    p."name",
                    p."country",
                    p."sale_price",
                    p."url",
                    NULLIF(BTRIM(SPLIT_PART(p."image", ',', 1)), '') AS "image",
                    st."id" AS "stockId",
                    st."quantity" AS "stockQuantity",
                    COALESCE(SUM(ps."quantitySold"), 0)::bigint AS "totalQuantitySold",
                    COALESCE(
                        SUM(CASE WHEN ps."saleDate" >= :midDateStr THEN ps."quantitySold" ELSE 0 END),
                        0
                    )::bigint AS "recentSales",
                    COALESCE(
                        SUM(CASE WHEN ps."saleDate" < :midDateStr THEN ps."quantitySold" ELSE 0 END),
                        0
                    )::bigint AS "oldSales"
                FROM "Products" p
                LEFT JOIN "ProductSales" ps
                    ON ps."ProductId" = p."id"
                   AND ps."saleDate" >= :startDate
                   AND ps."saleDate" <= :endDate
                LEFT JOIN "Stocks" st
                    ON st."ProductId" = p."id"
                WHERE ${whereParts.join(' AND ')}
                GROUP BY p."id", st."id"
            `;

            const rows = await this.sequelize.query(sql, {
                replacements,
                type: QueryTypes.SELECT
            });

            return rows.map(mapSellerSalesAggregateRow);
        }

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

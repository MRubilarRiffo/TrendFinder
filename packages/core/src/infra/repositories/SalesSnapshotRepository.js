import { Op } from 'sequelize';
import { clampLimit } from '../../domain/useCases/shared/validators.js';
import { primaryImageAttribute } from './sqlProjections.js';

const buildCursorWhereClause = (orderColumn, cursorData) => {
    if (!cursorData) return null;

    const { value, id, dir } = cursorData;
    if (dir === 'prev') {
        return [{ [orderColumn]: { [Op.gt]: value } }, { [orderColumn]: value, id: { [Op.lt]: id } }];
    }

    return [{ [orderColumn]: { [Op.lt]: value } }, { [orderColumn]: value, id: { [Op.gt]: id } }];
};

/**
 * Adaptador de persistencia para registros precalculados de SalesSnapshots.
 */
export class SalesSnapshotRepository {
    constructor({ SalesSnapshot, Product, Stock, sequelize }) {
        this.SalesSnapshot = SalesSnapshot;
        this.Product = Product;
        this.Stock = Stock;
        this.sequelize = sequelize;
    }

    /**
     * Consulta snapshots ordenados por métrica con paginación por cursor bidireccional.
     * @param {object} [params] Filtros, ordenamiento y cursor.
     * @param {number} [params.periodDays=7] Ventana del snapshot (1, 7 o 30).
     * @param {string|null} [params.country=null] País opcional.
     * @param {string} [params.orderColumn='totalProfit'] Columna de ordenamiento.
     * @param {number} [params.limit=10] Límite de registros (acotado entre 1 y 50).
     * @param {{ value: number, id: number, dir: 'next'|'prev' }|null} [params.cursorData=null] Cursor decodificado.
     * @returns {Promise<{ snapshots: object[], periodDays: number, hasMore: boolean, isPrev: boolean, orderColumn: string }>}
     */
    async findSalesPerformance({
        periodDays = 7,
        country = null,
        orderColumn = 'totalProfit',
        limit = 10,
        cursorData = null
    } = {}) {
        const limitInt = clampLimit(limit, 10, 50);
        const whereProduct = country ? { country } : undefined;
        const whereSnapshot = { periodDays };

        const isPrev = cursorData?.dir === 'prev';
        const cursorConditions = buildCursorWhereClause(orderColumn, cursorData);
        if (cursorConditions) {
            whereSnapshot[Op.or] = cursorConditions;
        }

        const snapshots = await this.SalesSnapshot.findAll({
            attributes: [
                'id',
                'totalQuantitySold',
                'totalRevenue',
                'totalProfit',
                'performanceRate',
                'trendGrowth',
                'breakoutScore',
                'isBreakout',
                'dailySales',
                'calculatedAt'
            ],
            where: whereSnapshot,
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
                    include: [{ model: this.Stock, attributes: ['quantity'] }]
                }
            ],
            order: isPrev
                ? [
                      [orderColumn, 'ASC'],
                      ['id', 'DESC']
                  ]
                : [
                      [orderColumn, 'DESC'],
                      ['id', 'ASC']
                  ],
            limit: limitInt + 1
        });

        const hasMore = snapshots.length > limitInt;
        const results = hasMore ? snapshots.slice(0, limitInt) : snapshots;
        if (isPrev) results.reverse();

        return {
            snapshots: results,
            periodDays,
            hasMore,
            isPrev,
            orderColumn
        };
    }

    /**
     * Reemplaza atómicamente todos los snapshots de un periodo dado.
     * @param {number} periodDays Ventana en días (1, 7 o 30).
     * @param {object[]} snapshots Nuevos registros de snapshot a insertar.
     * @returns {Promise<object[]>}
     */
    async replaceSnapshotsForPeriod(periodDays, snapshots) {
        return this.sequelize.transaction(async (transaction) => {
            await this.SalesSnapshot.destroy({
                where: { periodDays },
                transaction
            });

            if (!Array.isArray(snapshots) || snapshots.length === 0) {
                return [];
            }

            return this.SalesSnapshot.bulkCreate(snapshots, { transaction });
        });
    }
}

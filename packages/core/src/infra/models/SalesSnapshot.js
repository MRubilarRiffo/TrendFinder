import { DataTypes } from 'sequelize';
import { SNAPSHOT_PERIODS } from '../../domain/useCases/buildSalesSnapshots.js';

/**
 * Define el modelo Sequelize para SalesSnapshots con serie diaria JSONB e índices compuestos para paginación por cursor.
 */
export const defineSalesSnapshot = (sequelize) =>
    sequelize.define(
        'SalesSnapshot',
        {
            id: {
                type: DataTypes.INTEGER,
                primaryKey: true,
                autoIncrement: true
            },
            ProductId: {
                type: DataTypes.INTEGER,
                allowNull: false
            },
            periodDays: {
                type: DataTypes.INTEGER,
                allowNull: false,
                validate: {
                    isIn: [SNAPSHOT_PERIODS]
                }
            },
            totalQuantitySold: {
                type: DataTypes.INTEGER,
                allowNull: false,
                defaultValue: 0
            },
            totalProfit: {
                type: DataTypes.DECIMAL(10, 2),
                allowNull: false,
                defaultValue: 0
            },
            totalRevenue: {
                type: DataTypes.DECIMAL(12, 2),
                allowNull: false,
                defaultValue: 0
            },
            performanceRate: {
                type: DataTypes.DECIMAL(8, 2),
                allowNull: false,
                defaultValue: 0
            },
            trendGrowth: {
                type: DataTypes.DECIMAL(10, 2),
                allowNull: false,
                defaultValue: 0
            },
            breakoutScore: {
                type: DataTypes.DECIMAL(10, 2),
                allowNull: false,
                defaultValue: 0
            },
            isBreakout: {
                type: DataTypes.BOOLEAN,
                allowNull: false,
                defaultValue: false
            },
            calculatedAt: {
                type: DataTypes.DATE,
                allowNull: false,
                defaultValue: DataTypes.NOW
            },
            dailySales: {
                type: DataTypes.JSONB,
                allowNull: true
            }
        },
        {
            indexes: [
                { fields: ['periodDays', 'totalProfit', 'id'] },
                { fields: ['periodDays', 'totalQuantitySold', 'id'] },
                { fields: ['periodDays', 'totalRevenue', 'id'] },
                { fields: ['periodDays', 'performanceRate', 'id'] },
                { fields: ['periodDays', 'trendGrowth', 'id'] },
                { fields: ['periodDays', 'breakoutScore', 'id'] },
                { fields: ['ProductId', 'periodDays'], unique: true }
            ]
        }
    );

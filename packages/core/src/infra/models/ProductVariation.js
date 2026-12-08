import { DataTypes } from 'sequelize';

/**
 * Define el modelo Sequelize para la tabla ProductVariations.
 * Todo producto tiene siempre al menos una variación (simple o variable).
 */
export const defineProductVariation = (sequelize) =>
    sequelize.define(
        'ProductVariation',
        {
            id: {
                type: DataTypes.INTEGER,
                primaryKey: true,
                autoIncrement: true
            },
            dropiVariationId: {
                type: DataTypes.INTEGER,
                allowNull: true
            },
            sku: {
                type: DataTypes.STRING,
                allowNull: true
            },
            sale_price: {
                type: DataTypes.DECIMAL(10, 2),
                allowNull: false,
                defaultValue: 0
            },
            stock: {
                type: DataTypes.INTEGER,
                allowNull: false,
                defaultValue: 0
            },
            attributes: {
                type: DataTypes.JSONB,
                allowNull: false,
                defaultValue: []
            }
        },
        {
            indexes: [{ fields: ['ProductId'] }, { fields: ['ProductId', 'dropiVariationId'] }]
        }
    );

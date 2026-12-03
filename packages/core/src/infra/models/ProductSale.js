import { DataTypes } from 'sequelize';

/**
 * Define el modelo Sequelize para la tabla ProductSales.
 */
export const defineProductSale = (sequelize) =>
    sequelize.define('ProductSale', {
        id: {
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true
        },
        quantitySold: {
            type: DataTypes.INTEGER,
            allowNull: false,
            validate: {
                min: 1
            }
        },
        saleDate: {
            type: DataTypes.DATE,
            allowNull: false,
            defaultValue: DataTypes.NOW
        }
    });

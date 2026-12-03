import { DataTypes } from 'sequelize';

/**
 * Define el modelo Sequelize para la tabla Stocks.
 */
export const defineStock = (sequelize) =>
    sequelize.define('Stock', {
        quantity: {
            type: DataTypes.INTEGER,
            allowNull: false
        }
    });

import { DataTypes } from 'sequelize';

/**
 * Define el modelo Sequelize para la tabla Categories con nombre único.
 */
export const defineCategory = (sequelize) =>
    sequelize.define('Category', {
        id: {
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true
        },
        name: {
            type: DataTypes.STRING,
            allowNull: false,
            unique: true,
            defaultValue: 'Otros'
        }
    });

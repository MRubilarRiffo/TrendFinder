import { DataTypes } from 'sequelize';

/**
 * Define el modelo Sequelize para la tabla Products con índices por país, nombre y dropiId.
 */
export const defineProduct = (sequelize) =>
    sequelize.define(
        'Product',
        {
            id: {
                type: DataTypes.INTEGER,
                primaryKey: true,
                autoIncrement: true
            },
            dropiId: {
                type: DataTypes.INTEGER
            },
            name: {
                type: DataTypes.STRING,
                allowNull: false
            },
            image: {
                type: DataTypes.TEXT
            },
            sale_price: {
                type: DataTypes.DECIMAL(10, 2)
            },
            suggested_price: {
                type: DataTypes.DECIMAL(10, 2)
            },
            url: {
                type: DataTypes.STRING
            },
            country: {
                type: DataTypes.ENUM('Colombia', 'México', 'Panamá', 'Chile', 'Ecuador', 'Perú', 'España'),
                allowNull: false
            }
        },
        {
            indexes: [
                { fields: ['country'] },
                { fields: ['name'] },
                { fields: ['dropiId'] }
            ]
        }
    );

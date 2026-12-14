import { DataTypes } from 'sequelize';

/**
 * Define el modelo Sequelize para la tabla Products con índice único compuesto (dropiId, country).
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
            url: {
                type: DataTypes.TEXT
            },
            country: {
                type: DataTypes.ENUM('Colombia', 'México', 'Panamá', 'Chile', 'Ecuador', 'Perú', 'España'),
                allowNull: false
            },
            SellerId: {
                type: DataTypes.INTEGER,
                allowNull: true
            }
        },
        {
            indexes: [
                { unique: true, fields: ['dropiId', 'country'] },
                { fields: ['country'] },
                { fields: ['name'] },
                { fields: ['dropiId'] },
                { fields: ['SellerId'] }
            ]
        }
    );

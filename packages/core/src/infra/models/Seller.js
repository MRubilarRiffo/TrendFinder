import { DataTypes } from 'sequelize';

/**
 * Define el modelo Sequelize para la tabla Sellers con índice único compuesto (dropiId, country).
 */
export const defineSeller = (sequelize) =>
    sequelize.define(
        'Seller',
        {
            id: {
                type: DataTypes.INTEGER,
                primaryKey: true,
                autoIncrement: true
            },
            dropiId: {
                type: DataTypes.INTEGER,
                allowNull: false
            },
            country: {
                type: DataTypes.ENUM('Colombia', 'México', 'Panamá', 'Chile', 'Ecuador', 'Perú', 'España'),
                allowNull: false
            },
            name: {
                type: DataTypes.STRING,
                allowNull: false
            },
            storeName: {
                type: DataTypes.STRING,
                allowNull: true
            },
            badge: {
                type: DataTypes.STRING,
                allowNull: true
            },
            planName: {
                type: DataTypes.STRING,
                allowNull: true
            }
        },
        {
            indexes: [
                { unique: true, fields: ['dropiId', 'country'] },
                { fields: ['country'] },
                { fields: ['badge'] },
                { fields: ['name'] }
            ]
        }
    );

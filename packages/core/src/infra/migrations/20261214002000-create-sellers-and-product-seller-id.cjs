const DROPI_COUNTRIES = ['Colombia', 'México', 'Panamá', 'Chile', 'Ecuador', 'Perú', 'España'];

module.exports = {
    async up(queryInterface, Sequelize) {
        await queryInterface.sequelize.transaction(async (transaction) => {
            await queryInterface.createTable(
                'Sellers',
                {
                    id: {
                        type: Sequelize.INTEGER,
                        primaryKey: true,
                        autoIncrement: true,
                        allowNull: false
                    },
                    dropiId: {
                        type: Sequelize.INTEGER,
                        allowNull: false
                    },
                    country: {
                        type: Sequelize.ENUM(...DROPI_COUNTRIES),
                        allowNull: false
                    },
                    name: {
                        type: Sequelize.STRING,
                        allowNull: false
                    },
                    storeName: {
                        type: Sequelize.STRING,
                        allowNull: true
                    },
                    badge: {
                        type: Sequelize.STRING,
                        allowNull: true
                    },
                    planName: {
                        type: Sequelize.STRING,
                        allowNull: true
                    },
                    createdAt: {
                        type: Sequelize.DATE,
                        allowNull: false
                    },
                    updatedAt: {
                        type: Sequelize.DATE,
                        allowNull: false
                    }
                },
                { transaction }
            );

            await queryInterface.addIndex('Sellers', ['dropiId', 'country'], {
                unique: true,
                name: 'sellers_dropi_id_country',
                transaction
            });
            await queryInterface.addIndex('Sellers', ['country'], {
                name: 'sellers_country',
                transaction
            });
            await queryInterface.addIndex('Sellers', ['badge'], {
                name: 'sellers_badge',
                transaction
            });
            await queryInterface.addIndex('Sellers', ['name'], {
                name: 'sellers_name',
                transaction
            });

            await queryInterface.addColumn(
                'Products',
                'SellerId',
                {
                    type: Sequelize.INTEGER,
                    allowNull: true,
                    references: {
                        model: 'Sellers',
                        key: 'id'
                    },
                    onDelete: 'SET NULL'
                },
                { transaction }
            );

            await queryInterface.addIndex('Products', ['SellerId'], {
                name: 'products_seller_id',
                transaction
            });
        });
    },

    async down(queryInterface) {
        await queryInterface.sequelize.transaction(async (transaction) => {
            await queryInterface.removeIndex('Products', 'products_seller_id', { transaction });
            await queryInterface.removeColumn('Products', 'SellerId', { transaction });
            await queryInterface.dropTable('Sellers', { transaction });
            await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Sellers_country";', {
                transaction
            });
        });
    }
};

import { Sequelize } from 'sequelize';
import pg from 'pg';
import { loadDbConfig } from './config/dbConfig.js';
import { defineProduct } from './models/Product.js';
import { defineSeller } from './models/Seller.js';
import { defineProductVariation } from './models/ProductVariation.js';
import { defineStock } from './models/Stock.js';
import { defineCategory } from './models/Category.js';
import { defineProductSale } from './models/ProductSale.js';
import { defineWorkerRun } from './models/WorkerRun.js';

const registerAssociations = ({ Product, Seller, ProductVariation, Stock, Category, ProductSale }) => {
    Seller.hasMany(Product, { foreignKey: 'SellerId' });
    Product.belongsTo(Seller, { foreignKey: 'SellerId' });

    Product.hasOne(Stock);
    Stock.belongsTo(Product);

    Product.hasMany(ProductVariation, { foreignKey: 'ProductId', onDelete: 'CASCADE' });
    ProductVariation.belongsTo(Product, { foreignKey: 'ProductId' });

    Product.hasMany(ProductSale, { foreignKey: 'ProductId' });
    ProductSale.belongsTo(Product, { foreignKey: 'ProductId' });

    Product.belongsToMany(Category, { through: 'ProductCategory' });
    Category.belongsToMany(Product, { through: 'ProductCategory' });
};

/**
 * Crea una instancia Sequelize configurada para PostgreSQL 19 y registra modelos y asociaciones explícitamente.
 * @param {NodeJS.ProcessEnv} [env=process.env] Variables de entorno para resolver la conexión.
 * @returns {{ sequelize: Sequelize, conn: Sequelize, models: object, Product: object, Seller: object, ProductVariation: object, Stock: object, Category: object, ProductSale: object, WorkerRun: object }}
 */
export const createDatabase = (env = process.env) => {
    const dbConfig = loadDbConfig(env);

    const sequelize = new Sequelize(dbConfig.database, dbConfig.username, dbConfig.password, {
        host: dbConfig.host,
        port: dbConfig.port,
        dialect: 'postgres',
        dialectModule: pg,
        logging: dbConfig.logging,
        pool: dbConfig.pool,
        ...(dbConfig.dialectOptions ? { dialectOptions: dbConfig.dialectOptions } : {})
    });

    const Product = defineProduct(sequelize);
    const Seller = defineSeller(sequelize);
    const ProductVariation = defineProductVariation(sequelize);
    const Stock = defineStock(sequelize);
    const Category = defineCategory(sequelize);
    const ProductSale = defineProductSale(sequelize);
    const WorkerRun = defineWorkerRun(sequelize);

    const models = {
        Product,
        Seller,
        ProductVariation,
        Stock,
        Category,
        ProductSale,
        WorkerRun
    };

    registerAssociations(models);

    return {
        sequelize,
        conn: sequelize,
        models,
        ...models
    };
};

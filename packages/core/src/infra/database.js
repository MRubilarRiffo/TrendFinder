import { Sequelize } from 'sequelize';
import { loadDbConfig } from './config/dbConfig.js';
import { defineProduct } from './models/Product.js';
import { defineStock } from './models/Stock.js';
import { defineCategory } from './models/Category.js';
import { defineProductSale } from './models/ProductSale.js';
import { defineSalesSnapshot } from './models/SalesSnapshot.js';
import { defineWorkerRun } from './models/WorkerRun.js';

const registerAssociations = ({ Product, Stock, Category, ProductSale, SalesSnapshot }) => {
    Product.hasOne(Stock);
    Stock.belongsTo(Product);

    Product.hasMany(ProductSale, { foreignKey: 'ProductId' });
    ProductSale.belongsTo(Product, { foreignKey: 'ProductId' });

    Product.belongsToMany(Category, { through: 'ProductCategory' });
    Category.belongsToMany(Product, { through: 'ProductCategory' });

    Product.hasMany(SalesSnapshot, { foreignKey: 'ProductId' });
    SalesSnapshot.belongsTo(Product, { foreignKey: 'ProductId' });
};

/**
 * Crea una instancia Sequelize configurada para PostgreSQL 19 y registra modelos y asociaciones explícitamente.
 * @param {NodeJS.ProcessEnv} [env=process.env] Variables de entorno para resolver la conexión.
 * @returns {{ sequelize: Sequelize, conn: Sequelize, models: object, Product: object, Stock: object, Category: object, ProductSale: object, SalesSnapshot: object, WorkerRun: object }}
 */
export const createDatabase = (env = process.env) => {
    const dbConfig = loadDbConfig(env);

    const sequelize = new Sequelize(dbConfig.database, dbConfig.username, dbConfig.password, {
        host: dbConfig.host,
        port: dbConfig.port,
        dialect: 'postgres',
        logging: dbConfig.logging,
        pool: dbConfig.pool,
        ...(dbConfig.dialectOptions ? { dialectOptions: dbConfig.dialectOptions } : {})
    });

    const Product = defineProduct(sequelize);
    const Stock = defineStock(sequelize);
    const Category = defineCategory(sequelize);
    const ProductSale = defineProductSale(sequelize);
    const SalesSnapshot = defineSalesSnapshot(sequelize);
    const WorkerRun = defineWorkerRun(sequelize);

    const models = {
        Product,
        Stock,
        Category,
        ProductSale,
        SalesSnapshot,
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

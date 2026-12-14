import { createDatabase } from '../../src/infra/database.js';

export const TRUNCATE_ALL_SQL =
    'TRUNCATE TABLE "ProductSales", "ProductVariations", "ProductCategory", "Stocks", "Products", "Sellers", "Categories", "WorkerRuns" RESTART IDENTITY CASCADE';

export const assertTestDatabase = (env = process.env) => {
    if (!env.DB_NAME || !env.DB_NAME.endsWith('_test')) {
        throw new Error(
            `Safety guard: integration tests require DB_NAME ending with "_test" (received "${env.DB_NAME || ''}"). Configure .env.test first.`
        );
    }
};

export const setupPostgresTestDb = async (env = process.env) => {
    assertTestDatabase(env);
    const db = createDatabase(env);
    await db.sequelize.sync({ force: true });
    return db;
};

export const resetPostgresTestDb = async (db) => {
    await db.sequelize.query(TRUNCATE_ALL_SQL);
};

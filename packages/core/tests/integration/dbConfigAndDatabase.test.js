import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import { loadDbConfig } from '../../src/infra/config/dbConfig.js';
import { setupPostgresTestDb, resetPostgresTestDb } from '../helpers/pgTestDb.js';

describe('Infra Config, PostgreSQL Database & Transactions (Integration)', () => {
    let db;

    beforeAll(async () => {
        db = await setupPostgresTestDb();
    });

    beforeEach(async () => {
        await resetPostgresTestDb(db);
    });

    afterAll(async () => {
        if (db?.sequelize) {
            await db.sequelize.close();
        }
    });

    describe('loadDbConfig', () => {
        it('fails fast with explicit error listing missing DB_* variables in all environments including test', () => {
            expect(() => loadDbConfig({ NODE_ENV: 'test' })).toThrow(/PostgreSQL.*DB_HOST/i);
            expect(() => loadDbConfig({ NODE_ENV: 'production' })).toThrow(/PostgreSQL.*DB_HOST/i);
            expect(() => loadDbConfig({ NODE_ENV: 'development', DB_HOST: 'localhost' })).toThrow(/DB_NAME/);
            expect(() =>
                loadDbConfig({
                    NODE_ENV: 'production',
                    DB_HOST: 'localhost',
                    DB_NAME: 'trendfinder',
                    DB_USER: 'postgres',
                    DB_PASSWORD: 'secret',
                    DB_PORT: 'not-a-port'
                })
            ).toThrow(/DB_PORT/);
        });

        it('returns PostgreSQL configuration with default port 5432 and optional SSL when DB_* vars are present', () => {
            const cfg = loadDbConfig({
                NODE_ENV: 'production',
                DB_HOST: '127.0.0.1',
                DB_NAME: 'trendfinder',
                DB_USER: 'tf_user',
                DB_PASSWORD: 'tf_password'
            });

            expect(cfg.dialect).toBe('postgres');
            expect(cfg.host).toBe('127.0.0.1');
            expect(cfg.port).toBe(5432);
            expect(cfg.database).toBe('trendfinder');
            expect(cfg.username).toBe('tf_user');
            expect(cfg.password).toBe('tf_password');
            expect(cfg.pool).toEqual({ max: 10, min: 0, acquire: 30000, idle: 10000 });
            expect(cfg.dialectOptions).toBeUndefined();

            const sslCfg = loadDbConfig({
                NODE_ENV: 'production',
                DB_HOST: 'db.example.com',
                DB_PORT: '5433',
                DB_NAME: 'trendfinder',
                DB_USER: 'tf_user',
                DB_PASSWORD: 'tf_password',
                DB_SSL: 'true'
            });
            expect(sslCfg.port).toBe(5433);
            expect(sslCfg.dialectOptions).toEqual({
                ssl: { require: true, rejectUnauthorized: false }
            });
        });
    });

    describe('createDatabase & sequelize.transaction', () => {
        it('registers all 7 models (incl. Seller and ProductVariation, without SalesSnapshot or suggested_price) and composite unique indexes', async () => {
            expect(db.sequelize.getDialect()).toBe('postgres');
            expect(db.ProductVariation.rawAttributes.attributes.type.key).toBe('JSONB');
            expect(db.Product.rawAttributes.url.type.key).toBe('TEXT');
            expect(db.Product.rawAttributes.suggested_price).toBeUndefined();
            expect(Object.keys(db.models).sort()).toEqual([
                'Category',
                'Product',
                'ProductSale',
                'ProductVariation',
                'Seller',
                'Stock',
                'WorkerRun'
            ]);

            const seller = await db.Seller.create({
                dropiId: 2563,
                country: 'Chile',
                name: 'Jesus',
                storeName: 'glopi.cl',
                badge: 'PREMIUM',
                planName: 'SUPPLIER PREMIUM'
            });
            await expect(
                db.Seller.create({
                    dropiId: 2563,
                    country: 'Chile',
                    name: 'Duplicado'
                })
            ).rejects.toThrow();

            const prod = await db.Product.create({
                dropiId: 101,
                name: 'Producto Test',
                country: 'Chile',
                sale_price: 15000,
                SellerId: seller.id,
                url: `https://dropi.cl/product/101/${'a'.repeat(300)}`
            });
            await db.Stock.create({ ProductId: prod.id, quantity: 25 });
            await db.ProductVariation.create({
                ProductId: prod.id,
                dropiVariationId: 5001,
                sku: 'SKU-101',
                sale_price: 15000,
                stock: 25,
                attributes: [{ name: 'Color', value: 'Azul' }]
            });
            const cat = await db.Category.create({ name: 'Tecnología' });
            await prod.addCategory(cat);

            await expect(
                db.Product.create({
                    dropiId: 101,
                    name: 'Duplicado',
                    country: 'Chile',
                    sale_price: 15000
                })
            ).rejects.toThrow();

            const loaded = await db.Product.findByPk(prod.id, {
                include: [db.Stock, db.Category, db.ProductVariation]
            });
            expect(loaded.Stock.quantity).toBe(25);
            expect(loaded.Categories).toHaveLength(1);
            expect(loaded.Categories[0].name).toBe('Tecnología');
            expect(loaded.ProductVariations).toHaveLength(1);
            expect(loaded.ProductVariations[0].attributes).toEqual([{ name: 'Color', value: 'Azul' }]);
        });

        it('commits on success and rolls back atomically on error via db.sequelize.transaction', async () => {
            await db.sequelize.transaction(async (transaction) => {
                await db.Category.create({ name: 'Hogar' }, { transaction });
            });
            expect(await db.Category.count()).toBe(1);

            await expect(
                db.sequelize.transaction(async (transaction) => {
                    await db.Category.create({ name: 'ShouldRollback' }, { transaction });
                    throw new Error('Forced failure');
                })
            ).rejects.toThrow('Forced failure');

            expect(await db.Category.count()).toBe(1);
        });
    });
});

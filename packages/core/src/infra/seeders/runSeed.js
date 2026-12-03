import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { createDatabase } from '../database.js';
import { seedDatabase } from './seedDatabase.js';

const parseCliOptions = (argv = process.argv.slice(2), env = process.env) => {
    const options = {
        productCount: env.SEED_PRODUCTS ? Number(env.SEED_PRODUCTS) : 2000,
        days: env.SEED_DAYS ? Number(env.SEED_DAYS) : 30,
        batchSize: env.SEED_BATCH_SIZE ? Number(env.SEED_BATCH_SIZE) : 5000,
        reset: String(env.SEED_RESET).toLowerCase() === 'true',
        seed: env.SEED_RANDOM_SEED ? Number(env.SEED_RANDOM_SEED) : 42
    };

    for (const arg of argv) {
        if (arg === '--reset') {
            options.reset = true;
        } else if (arg.startsWith('--products=')) {
            options.productCount = Number(arg.split('=')[1]);
        } else if (arg.startsWith('--days=')) {
            options.days = Number(arg.split('=')[1]);
        } else if (arg.startsWith('--batch=')) {
            options.batchSize = Number(arg.split('=')[1]);
        } else if (arg.startsWith('--seed=')) {
            options.seed = Number(arg.split('=')[1]);
        }
    }

    return options;
};

/**
 * Ejecuta el proceso CLI de sembrado masivo contra PostgreSQL 19 cerrando la conexión al finalizar.
 * @param {string[]} [argv=process.argv.slice(2)] Argumentos de línea de comandos.
 * @param {NodeJS.ProcessEnv} [env=process.env] Variables de entorno.
 * @returns {Promise<object>} Resumen de registros insertados.
 */
export const runSeedCli = async (argv = process.argv.slice(2), env = process.env) => {
    const options = parseCliOptions(argv, env);
    const db = createDatabase(env);

    try {
        await db.sequelize.sync();
        const summary = await seedDatabase(db, options);
        console.log('[SEED] Completed successfully:', JSON.stringify(summary));
        return summary;
    } finally {
        await db.conn.close();
    }
};

const isMainModule = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMainModule) {
    runSeedCli().catch((error) => {
        console.error('[SEED] Failed:', error);
        process.exit(1);
    });
}

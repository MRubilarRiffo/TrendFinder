import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createDatabase } from '@trendfinder/core/infra/database.js';
import { createRepositories } from '@trendfinder/core/infra/repositories/createRepositories.js';
import { createServer } from './server.js';

const closeDatabaseSafely = async (db, logger) => {
    if (!db?.conn) return true;
    try {
        await db.conn.close();
        logger('[API] Conexión a la base de datos cerrada limpiamente.');
        return true;
    } catch (error) {
        logger(`[API] Error al cerrar la conexión a la base de datos: ${error.message}`);
        return false;
    }
};

/**
 * Crea un manejador de apagado elegante que cierra el servidor HTTP y la conexión Sequelize.
 *
 * @param {object} options
 * @param {import('node:http').Server} [options.serverInstance]
 * @param {object} [options.db]
 * @param {Function} [options.exitFn]
 * @param {Function} [options.logger]
 * @param {number} [options.timeoutMs=10000]
 * @returns {(signal: string) => Promise<void>}
 */
export const createGracefulShutdown = ({
    serverInstance,
    db,
    exitFn = (code) => process.exit(code),
    logger = (message) => console.log(message),
    timeoutMs = 10000
}) => {
    return async (signal) => {
        logger(`[API] Señal de apagado recibida (${signal}). Cerrando servidor...`);

        const failSafe = setTimeout(() => {
            logger('[API] Forzando salida por timeout de cierre.');
            exitFn(1);
        }, timeoutMs);
        failSafe.unref?.();

        if (!serverInstance) {
            const closedCleanly = await closeDatabaseSafely(db, logger);
            clearTimeout(failSafe);
            exitFn(closedCleanly ? 0 : 1);
            return;
        }

        await new Promise((resolve) => {
            serverInstance.close(async () => {
                logger('[API] Servidor Express cerrado.');
                const closedCleanly = await closeDatabaseSafely(db, logger);
                clearTimeout(failSafe);
                exitFn(closedCleanly ? 0 : 1);
                resolve();
            });
        });
    };
};

/**
 * Inicia el servidor HTTP de la API TrendFinder y registra los manejadores SIGINT y SIGTERM.
 *
 * @param {object} [options]
 * @param {NodeJS.ProcessEnv} [options.env=process.env]
 * @param {Function} [options.logger]
 * @returns {Promise<{ app: import('express').Express, serverInstance: import('node:http').Server, db: object, shutdown: Function }>}
 */
export const startServer = async ({ env = process.env, logger = (message) => console.log(message) } = {}) => {
    const port = env.PORT || 3005;
    const db = createDatabase(env);

    await db.conn.sync({ force: false });

    const repositories = createRepositories(db);
    const app = createServer({ repositories, nodeEnv: env.NODE_ENV });

    const serverInstance = await new Promise((resolve) => {
        const server = app.listen(port, () => {
            logger(`[API] Server listening on port ${port}`);
            resolve(server);
        });
    });

    const shutdown = createGracefulShutdown({ serverInstance, db, logger });
    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));

    return { app, serverInstance, db, shutdown };
};

const isMainModule = () => {
    if (!process.argv[1]) return false;
    return import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
};

if (isMainModule()) {
    startServer().catch((error) => {
        console.error(`[API] Error occurred during startup: ${error.message}`);
        process.exit(1);
    });
}

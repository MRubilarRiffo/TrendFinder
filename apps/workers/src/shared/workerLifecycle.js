import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDatabase } from '@trendfinder/core/infra/database.js';
import { createRepositories } from '@trendfinder/core/infra/repositories/createRepositories.js';

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Ejecuta una tarea de worker registrando su ciclo de vida en WorkerRuns
 * y garantizando el cierre de la conexión a la base de datos.
 *
 * @param {object} options
 * @param {NodeJS.ProcessEnv} [options.env=process.env]
 * @param {object} [options.injectedDb]
 * @param {Function} [options.createDb=createDatabase]
 * @param {boolean} [options.closeDb]
 * @param {string} options.workerName
 * @param {Date} [options.now]
 * @param {string} options.tag
 * @param {object} [options.logger=console]
 * @param {Function} options.task
 * @returns {Promise<object>}
 */
export const executeTrackedWorker = async ({
    env = process.env,
    injectedDb,
    createDb = createDatabase,
    closeDb = !injectedDb,
    workerName,
    now = new Date(),
    tag,
    logger = console,
    task
}) => {
    let db;
    let repositories;
    let run = null;

    try {
        db = injectedDb ?? createDb(env);
        repositories = createRepositories(db);
        run = await repositories.workerRunRepository.startRun(workerName, now);

        const taskResult = await task({ db, repositories });
        await repositories.workerRunRepository.finishRun(run.id);

        return {
            runId: run.id,
            status: 'finished',
            ...taskResult
        };
    } catch (error) {
        if (run && repositories?.workerRunRepository) {
            try {
                await repositories.workerRunRepository.failRun(run.id, error?.message || String(error));
            } catch (failError) {
                logger.error?.(`[${tag}] Unable to persist WorkerRun failure: ${failError.message}`);
            }
        }
        throw error;
    } finally {
        if (db?.conn && closeDb) {
            await db.conn.close();
        }
    }
};

export const isMainModule = (metaUrl, argv1 = process.argv[1]) =>
    Boolean(argv1 && path.resolve(argv1) === fileURLToPath(metaUrl));

/**
 * Envoltorio CLI estándar para entrypoints de workers que ejecutan y finalizan el proceso.
 *
 * @param {object} params
 * @param {string} params.tag
 * @param {Function} params.runner
 * @param {Function} [params.exitFn=process.exit]
 * @param {object} [params.logger=console]
 * @param {object} [params.options={}]
 * @returns {Promise<void>}
 */
export const runCliMain = async ({ tag, runner, exitFn = process.exit, logger = console, options = {} }) => {
    try {
        const result = await runner({ logger, ...options });
        logger.info?.(`[${tag}] Completed run #${result.runId} successfully.`);
        exitFn(0);
    } catch (error) {
        logger.error?.(`[${tag}] Fatal error: ${error?.message || error}`);
        exitFn(1);
    }
};

import {
    SNAPSHOT_PERIODS,
    buildSalesSnapshots
} from '@trendfinder/core/domain/useCases/buildSalesSnapshots.js';
import {
    executeTrackedWorker,
    isMainModule as checkMainModule,
    runCliMain
} from '../shared/workerLifecycle.js';

/**
 * Ejecuta la generación de snapshots de ventas cerrados a medianoche UTC con seguimiento en WorkerRuns
 * y cierre determinista de la conexión a la base de datos.
 *
 * @param {object} [options={}] - Opciones de ejecución e inyección de dependencias.
 * @param {object} [options.env=process.env] - Variables de entorno del proceso.
 * @param {object} [options.db] - Instancia de base de datos preinicializada para inyección en pruebas.
 * @param {Function} [options.createDb] - Fábrica alternativa de base de datos.
 * @param {boolean} [options.closeDb] - Indica si se debe cerrar la conexión al finalizar.
 * @param {Date} [options.now=new Date()] - Fecha de referencia para el corte a medianoche UTC.
 * @param {number[]} [options.periods=SNAPSHOT_PERIODS] - Periodos en días para calcular snapshots.
 * @param {string} [options.workerName='snapshots'] - Nombre del worker registrado en WorkerRuns.
 * @param {object} [options.logger=console] - Logger para trazas operativas.
 * @returns {Promise<{ runId: number, status: string, periods: object }>} Resultado de la generación de snapshots.
 */
export const runSnapshots = ({
    env = process.env,
    db: injectedDb,
    createDb,
    closeDb,
    now = new Date(),
    periods = SNAPSHOT_PERIODS,
    workerName = 'snapshots',
    logger = console
} = {}) =>
    executeTrackedWorker({
        env,
        injectedDb,
        createDb,
        closeDb,
        workerName,
        now,
        tag: 'SNAPSHOTS',
        logger,
        task: async ({ repositories }) => {
            logger.info?.(`[SNAPSHOTS] Computing sales snapshots for periods [${periods.join(', ')}]...`);
            return buildSalesSnapshots({ now, periods }, repositories);
        }
    });

export const isMainModule = (metaUrl = import.meta.url, argv1 = process.argv[1]) =>
    checkMainModule(metaUrl, argv1);

export const main = ({ exitFn = process.exit, logger = console, ...options } = {}) =>
    runCliMain({ tag: 'SNAPSHOTS', runner: runSnapshots, exitFn, logger, options });

if (isMainModule()) {
    await main();
}

import { syncInventoryBatch } from '@trendfinder/core/domain/useCases/syncInventoryBatch.js';
import { extractDropiTotalStock } from '@trendfinder/core/domain/useCases/shared/dropiNormalization.js';
import { loadWorkerEnv } from '../config/workerEnv.js';
import { createRotationStore } from '../adapters/dropi/rotationStore.js';
import { createDropiClient } from '../adapters/dropi/dropiClient.js';
import {
    executeTrackedWorker,
    isMainModule as checkMainModule,
    runCliMain,
    sleep
} from '../shared/workerLifecycle.js';

const createEmptySummary = () => ({
    updatedCount: 0,
    salesCreatedCount: 0,
    zeroingSkippedCount: 0,
    batchWithdrawalSkippedCount: 0,
    redistributedCount: 0,
    createdProductsCount: 0,
    skippedInvalidCount: 0
});

const mergeBatchSummary = (target, batchSummary) => {
    for (const key of Object.keys(target)) {
        target[key] += batchSummary[key] || 0;
    }
};

const fetchBatchPages = async ({
    apiProductsUrl,
    country,
    currentPage,
    pagesPerBatch,
    pageSize,
    staggerMs,
    sleepFn,
    dropiClient
}) => {
    const pagePromises = Array.from({ length: pagesPerBatch }, async (_, index) => {
        const page = currentPage + index;
        const startData = (page - 1) * pageSize;
        if (staggerMs > 0 && index > 0) {
            await sleepFn(index * staggerMs);
        }
        const apiResponse = await dropiClient.fetchProductsPage({
            apiUrl: apiProductsUrl,
            country,
            startData,
            pageSize
        });
        return { page, apiResponse };
    });

    const batchResults = await Promise.all(pagePromises);
    const batchObjects = [];
    let batchFailed = false;
    let hasMoreResults = true;
    let pagesProcessed = 0;

    for (const { apiResponse } of batchResults) {
        if (!apiResponse.success) {
            batchFailed = true;
            hasMoreResults = false;
            continue;
        }
        if (apiResponse.data.length === 0) {
            hasMoreResults = false;
            continue;
        }
        pagesProcessed += 1;
        for (const product of apiResponse.data) {
            if (product && product.id !== null && product.id !== undefined && product.name) {
                batchObjects.push(product);
            }
        }
    }

    return { batchObjects, batchFailed, hasMoreResults, pagesProcessed };
};

const partitionUniqueBatch = async ({ batchObjects, country, inventoryRepository }) => {
    const uniqueByDropiId = new Map();
    for (const product of batchObjects) {
        uniqueByDropiId.set(product.id, product);
    }

    const uniqueObjects = Array.from(uniqueByDropiId.values());
    const dropiIds = uniqueObjects.map((product) => product.id);
    const existingRows = await inventoryRepository.findProductsByDropiIds(dropiIds, country);
    const existingMap = new Map(existingRows.map((row) => [row.dropiId, row.id]));

    const existingProductsWithStock = [];
    const nonexistentProducts = [];

    for (const rawProduct of uniqueObjects) {
        if (existingMap.has(rawProduct.id)) {
            existingProductsWithStock.push({
                id: existingMap.get(rawProduct.id),
                stock: extractDropiTotalStock(rawProduct)
            });
        } else {
            nonexistentProducts.push(rawProduct);
        }
    }

    return { uniqueCount: uniqueObjects.length, existingProductsWithStock, nonexistentProducts };
};

/**
 * Extrae y sincroniza lotes de inventario para la configuración de un país de Dropi.
 *
 * @param {object} params - Parámetros de ejecución por país.
 * @param {object} params.countryConfig - Configuración de endpoints y código del país.
 * @param {object} params.dropiClient - Cliente HTTP de Dropi con rotación de proxies/tokens.
 * @param {object} params.repositories - Repositorios de persistencia inyectados.
 * @param {string} params.imgBaseUrl - URL base del CDN de imágenes de Dropi.
 * @param {number} [params.pagesPerBatch=3] - Cantidad de páginas concurrentes por lote.
 * @param {number} [params.pageSize=40] - Tamaño de página solicitado a la API de Dropi.
 * @param {string} [params.workerName='scraper'] - Nombre del worker para trazabilidad.
 * @param {Date} [params.now=new Date()] - Fecha de referencia de la sincronización.
 * @param {number} [params.staggerMs=150] - Retraso escalonado en milisegundos entre páginas del lote.
 * @param {Function} [params.sleepFn=sleep] - Función de espera asíncrona.
 * @param {object} [params.logger=console] - Logger para trazas operativas.
 * @returns {Promise<{ country: string, pagesProcessed: number, productsSynced: number, summary: object }>} Resumen de sincronización del país.
 */
export const runScraperForCountry = async ({
    countryConfig,
    dropiClient,
    repositories,
    imgBaseUrl,
    pagesPerBatch = 3,
    pageSize = 40,
    workerName = 'scraper',
    now = new Date(),
    staggerMs = 150,
    sleepFn = sleep,
    logger = console
}) => {
    const { country, apiProductsUrl, detailsProductsUrl } = countryConfig;
    let currentPage = 1;
    let hasMoreResults = true;
    let totalPagesProcessed = 0;
    let productsSynced = 0;
    const summary = createEmptySummary();

    while (hasMoreResults) {
        logger.info?.(
            `[SCRAPER] Fetching pages ${currentPage}-${currentPage + pagesPerBatch - 1} for ${country}`
        );

        const batch = await fetchBatchPages({
            apiProductsUrl,
            country,
            currentPage,
            pagesPerBatch,
            pageSize,
            staggerMs,
            sleepFn,
            dropiClient
        });
        totalPagesProcessed += batch.pagesProcessed;
        hasMoreResults = batch.hasMoreResults;

        if (batch.batchObjects.length > 0) {
            const { uniqueCount, existingProductsWithStock, nonexistentProducts } =
                await partitionUniqueBatch({
                    batchObjects: batch.batchObjects,
                    country,
                    inventoryRepository: repositories.inventoryRepository
                });

            const batchSummary = await syncInventoryBatch(
                {
                    existingProductsWithStock,
                    nonexistentProducts,
                    dropiDetailsBaseUrl: detailsProductsUrl,
                    country,
                    workerName,
                    imgBaseUrl,
                    now
                },
                repositories
            );

            productsSynced += uniqueCount;
            mergeBatchSummary(summary, batchSummary);
        }

        if (batch.batchFailed) {
            throw new Error(`Dropi API request failed after retries for ${country}.`);
        }

        currentPage += pagesPerBatch;
    }

    return {
        country,
        pagesProcessed: totalPagesProcessed,
        productsSynced,
        summary
    };
};

/**
 * Ejecuta el scraper multipaís registrando el ciclo de vida en WorkerRuns y cerrando la base de datos de forma segura.
 *
 * @param {object} [options={}] - Opciones de configuración e inyección de dependencias.
 * @param {object} [options.env=process.env] - Variables de entorno del proceso.
 * @param {object} [options.db] - Instancia de base de datos preinicializada para inyección en pruebas.
 * @param {Function} [options.createDb] - Fábrica alternativa de base de datos.
 * @param {boolean} [options.closeDb] - Indica si se debe cerrar la conexión al finalizar.
 * @param {object} [options.workerConfig] - Configuración de worker preconstruida.
 * @param {object} [options.dropiClient] - Cliente Dropi inyectado.
 * @param {string} [options.workerName='scraper'] - Nombre del worker registrado en WorkerRuns.
 * @param {Date} [options.now=new Date()] - Fecha de referencia de la ejecución.
 * @param {number} [options.staggerMs=150] - Retraso escalonado entre peticiones de un mismo lote.
 * @param {Function} [options.sleepFn=sleep] - Función de espera asíncrona.
 * @param {object} [options.logger=console] - Logger para trazas operativas.
 * @returns {Promise<{ runId: number, status: string, countries: Array<object> }>} Resultado global de la ejecución.
 */
export const runScraper = async ({
    env = process.env,
    db: injectedDb,
    createDb,
    closeDb,
    workerConfig: injectedWorkerConfig,
    dropiClient: injectedDropiClient,
    workerName = 'scraper',
    now = new Date(),
    staggerMs = 150,
    sleepFn = sleep,
    logger = console
} = {}) => {
    const workerConfig = injectedWorkerConfig ?? loadWorkerEnv(env);
    const dropiClient =
        injectedDropiClient ??
        createDropiClient({
            rotationStore: createRotationStore({
                proxiesPath: workerConfig.proxiesPath,
                tokensPath: workerConfig.tokensPath
            }),
            logger
        });

    return executeTrackedWorker({
        env,
        injectedDb,
        createDb,
        closeDb,
        workerName,
        now,
        tag: 'SCRAPER',
        logger,
        task: async ({ repositories }) => {
            const countries = await Promise.all(
                workerConfig.countries.map((countryConfig) =>
                    runScraperForCountry({
                        countryConfig,
                        dropiClient,
                        repositories,
                        imgBaseUrl: workerConfig.imgBaseUrl,
                        pagesPerBatch: workerConfig.pagesPerBatch,
                        pageSize: workerConfig.pageSize,
                        workerName,
                        now,
                        staggerMs,
                        sleepFn,
                        logger
                    })
                )
            );
            return { countries };
        }
    });
};

export const isMainModule = (metaUrl = import.meta.url, argv1 = process.argv[1]) =>
    checkMainModule(metaUrl, argv1);

export const main = ({ exitFn = process.exit, logger = console, ...options } = {}) =>
    runCliMain({ tag: 'SCRAPER', runner: runScraper, exitFn, logger, options });

if (isMainModule()) {
    await main();
}

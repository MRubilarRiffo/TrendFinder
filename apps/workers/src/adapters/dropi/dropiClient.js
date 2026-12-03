import axios from 'axios';
import { HttpsProxyAgent } from 'https-proxy-agent';
import { sleep } from '../../shared/workerLifecycle.js';
import { maskProxyUrl, obfuscateToken } from './rotationStore.js';

const DEFAULT_TIMEOUT_MS = 30000;
const DEFAULT_RETRY_DELAY_MS = 30000;
const DEFAULT_MAX_RETRIES = 5;

const isColombiaCountry = (country) => {
    const normalized = String(country || '')
        .trim()
        .toLowerCase();
    return normalized === 'colombia' || normalized === 'co';
};

const extractHostHeader = (apiUrl) => {
    try {
        return new URL(apiUrl).host;
    } catch {
        return null;
    }
};

const buildProductsRequestBody = ({ startData, pageSize, country, bodyOverrides }) => {
    const requestBody = {
        startData,
        pageSize,
        order_type: 'DESC',
        order_by: 'created_at',
        keywords: '',
        active: true,
        no_count: false,
        integration: false,
        stockmayor: 1,
        ...bodyOverrides
    };

    // Regla documentada de la API de Dropi: Colombia requiere userVerified=true
    if (isColombiaCountry(country)) {
        requestBody.userVerified = true;
    }

    return requestBody;
};

const buildRequestHeaders = (token, hostHeader) => {
    const headers = {
        'dropi-integration-key': token,
        'Content-Type': 'application/json;charset=UTF-8',
        'User-Agent': 'PostmanRuntime/7.36.0',
        Accept: '*/*, application/json',
        'Accept-Encoding': 'gzip, deflate, br',
        Connection: 'keep-alive'
    };
    if (hostHeader) {
        headers.Host = hostHeader;
    }
    return headers;
};

const formatHttpError = (error) =>
    error?.response
        ? `HTTP ${error.response.status} - ${JSON.stringify(error.response.data)}`
        : error?.message || String(error);

/**
 * Crea el adaptador HTTP de Dropi usando Axios + HttpsProxyAgent con `proxy: false`
 * para establecer túneles TCP CONNECT limpios y evitar mutaciones POST -> GET (HTTP 405).
 *
 * @param {object} options
 * @param {object} options.rotationStore
 * @param {Function} [options.httpClient=axios]
 * @param {Function} [options.createProxyAgent]
 * @param {Function} [options.sleepFn=sleep]
 * @param {number} [options.retryDelayMs=30000]
 * @param {number} [options.maxRetries=5]
 * @param {number} [options.timeoutMs=30000]
 * @param {object} [options.logger=console]
 * @returns {{ fetchProductsPage: Function }}
 */
export const createDropiClient = ({
    rotationStore,
    httpClient = axios,
    createProxyAgent = (proxyUrl) => new HttpsProxyAgent(proxyUrl),
    sleepFn = sleep,
    retryDelayMs = DEFAULT_RETRY_DELAY_MS,
    maxRetries = DEFAULT_MAX_RETRIES,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    logger = console
} = {}) => {
    if (
        !rotationStore ||
        typeof rotationStore.getRandomProxy !== 'function' ||
        typeof rotationStore.getSequentialToken !== 'function'
    ) {
        throw new Error('createDropiClient requires a valid rotationStore.');
    }

    /**
     * Consulta una página del catálogo de productos en Dropi aplicando rotación de proxies,
     * rotación secuencial de tokens y reintentos ante fallos transitorios.
     *
     * @param {object} params
     * @param {string} params.apiUrl
     * @param {string} params.country
     * @param {number} [params.startData=0]
     * @param {number} [params.pageSize=40]
     * @param {object} [params.bodyOverrides={}]
     * @param {number} [params.retries]
     * @returns {Promise<{ success: boolean, data: Array<object>, count: number }>}
     */
    const fetchProductsPage = async ({
        apiUrl,
        country,
        startData = 0,
        pageSize = 40,
        bodyOverrides = {},
        retries = maxRetries
    }) => {
        const requestBody = buildProductsRequestBody({ startData, pageSize, country, bodyOverrides });
        const hostHeader = extractHostHeader(apiUrl);
        let attempt = 0;

        while (attempt < retries) {
            attempt += 1;
            const proxyUrl = rotationStore.getRandomProxy();
            const currentToken = rotationStore.getSequentialToken();

            if (!proxyUrl) {
                throw new Error('rotationStore returned an empty proxy URL. Fail-fast: proxy is mandatory.');
            }
            if (!currentToken) {
                throw new Error(
                    'rotationStore returned an empty Dropi token. Fail-fast: token is mandatory.'
                );
            }

            const headers = buildRequestHeaders(currentToken, hostHeader);

            try {
                logger.info?.(
                    `[DROPI] Attempt ${attempt}/${retries} (${country}) | Proxy: ${maskProxyUrl(proxyUrl)} | Token: ${obfuscateToken(currentToken)}`
                );

                const axiosConfig = {
                    url: apiUrl,
                    method: 'POST',
                    headers,
                    data: requestBody,
                    timeout: timeoutMs,
                    httpsAgent: createProxyAgent(proxyUrl),
                    proxy: false
                };

                const response = await httpClient(axiosConfig);
                const { objects, isSuccess, error, count } = response?.data || {};

                if (!isSuccess || !Array.isArray(objects)) {
                    throw new Error(`Dropi API isSuccess=false payload: ${error || 'Unknown error'}`);
                }

                return {
                    success: true,
                    data: objects,
                    count: count || 0
                };
            } catch (error) {
                const errorMessage = formatHttpError(error);

                logger.warn?.(
                    `[DROPI RETRY ${attempt}/${retries}] (${country}) Proxy [${maskProxyUrl(proxyUrl)}]: ${errorMessage}`
                );

                if (attempt >= retries) {
                    logger.error?.(`[DROPI ABORTED] Max retries (${retries}) exceeded for ${country}.`);
                    return { success: false, data: [], count: 0 };
                }

                if (retryDelayMs > 0) {
                    await sleepFn(retryDelayMs);
                }
            }
        }

        return { success: false, data: [], count: 0 };
    };

    return { fetchProductsPage };
};

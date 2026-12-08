import https from 'node:https';
import axios from 'axios';
import { HttpsProxyAgent } from 'https-proxy-agent';
import { sleep } from '../../shared/workerLifecycle.js';
import { buildAccountKey, createAccountRateLimiter } from './accountRateLimiter.js';
import { maskProxyUrl, obfuscateToken } from './rotationStore.js';

const DEFAULT_TIMEOUT_MS = 30000;
const DEFAULT_BASE_RETRY_DELAY_MS = 500;
const DEFAULT_MAX_RETRY_DELAY_MS = 10000;
const DEFAULT_MAX_RETRIES = 5;
const DEFAULT_MAX_RATE_LIMIT_RETRIES = 20;
const DEFAULT_RATE_LIMIT_MAX_REQUESTS = 20;
const DEFAULT_IP_RATE_LIMIT_MAX_REQUESTS = 60;
const DEFAULT_RATE_LIMIT_WINDOW_MS = 62000;
const DEFAULT_MIN_IP_INTERVAL_MS = 1000;

const FAIL_FAST_STATUS_CODES = new Set([400, 404]);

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
        no_count: true,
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

const computeExponentialBackoffMs = ({ attempt, baseDelayMs, maxDelayMs, randomFn }) => {
    if (baseDelayMs <= 0) return 0;
    const exponentialDelay = Math.min(maxDelayMs, baseDelayMs * 2 ** (attempt - 1));
    const jitter = Math.floor(randomFn() * Math.min(baseDelayMs, exponentialDelay));
    return Math.min(maxDelayMs, exponentialDelay + jitter);
};

/**
 * Crea el adaptador HTTP de Dropi con control preventivo de tasa por cuenta (20 req/min),
 * conexión directa keepAlive o túneles TCP CONNECT vía HttpsProxyAgent cacheados por proxyUrl.
 *
 * @param {object} options
 * @param {object} options.rotationStore
 * @param {Function} [options.httpClient=axios]
 * @param {Function} [options.createProxyAgent]
 * @param {Function} [options.sleepFn=sleep]
 * @param {number} [options.baseRetryDelayMs=500]
 * @param {number} [options.maxRetryDelayMs=10000]
 * @param {number} [options.maxRetries=5]
 * @param {number} [options.timeoutMs=30000]
 * @param {number} [options.maxRequestsPerMinute=20]
 * @param {number} [options.rateLimitWindowMs=60000]
 * @param {Function} [options.randomFn=Math.random]
 * @param {Function} [options.nowFn=Date.now]
 * @param {object} [options.logger=console]
 * @returns {{ fetchProductsPage: Function, destroy: Function }}
 */
export const createDropiClient = ({
    rotationStore,
    httpClient = axios,
    createProxyAgent = (proxyUrl) => new HttpsProxyAgent(proxyUrl, { keepAlive: true }),
    sleepFn = sleep,
    baseRetryDelayMs = DEFAULT_BASE_RETRY_DELAY_MS,
    maxRetryDelayMs = DEFAULT_MAX_RETRY_DELAY_MS,
    maxRetries = DEFAULT_MAX_RETRIES,
    maxRateLimitRetries = DEFAULT_MAX_RATE_LIMIT_RETRIES,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    maxRequestsPerMinute = DEFAULT_RATE_LIMIT_MAX_REQUESTS,
    maxRequestsPerIpPerMinute = DEFAULT_IP_RATE_LIMIT_MAX_REQUESTS,
    rateLimitWindowMs = DEFAULT_RATE_LIMIT_WINDOW_MS,
    minAccountIntervalMs = Math.ceil(rateLimitWindowMs / maxRequestsPerMinute),
    minIpIntervalMs = DEFAULT_MIN_IP_INTERVAL_MS,
    randomFn = Math.random,
    nowFn = Date.now,
    logger = console
} = {}) => {
    if (!rotationStore || typeof rotationStore.getNextAccount !== 'function') {
        throw new Error('createDropiClient requires a valid rotationStore with getNextAccount().');
    }

    const proxyAgentCache = new Map();
    const directAgent = new https.Agent({ keepAlive: true });
    const rateLimiter = createAccountRateLimiter({
        rotationStore,
        maxRequestsPerWindow: maxRequestsPerMinute,
        maxRequestsPerIpWindow: maxRequestsPerIpPerMinute,
        windowMs: rateLimitWindowMs,
        minIntervalMs: minAccountIntervalMs,
        minIpIntervalMs,
        sleepFn,
        nowFn,
        randomFn
    });

    const getCachedAgent = (proxyUrl) => {
        if (!proxyUrl) {
            return directAgent;
        }
        if (!proxyAgentCache.has(proxyUrl)) {
            proxyAgentCache.set(proxyUrl, createProxyAgent(proxyUrl));
        }
        return proxyAgentCache.get(proxyUrl);
    };

    const destroy = () => {
        directAgent.destroy();
        for (const agent of proxyAgentCache.values()) {
            agent?.destroy?.();
        }
        proxyAgentCache.clear();
    };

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
        const totalAccounts =
            typeof rotationStore.getAccountCount === 'function' ? rotationStore.getAccountCount() : retries;
        const triedUnauthorizedAccounts = new Set();

        let errorAttempt = 0;
        let rateLimitAttempt = 0;

        while (errorAttempt < retries) {
            const account = await rateLimiter.acquire(triedUnauthorizedAccounts);
            if (!account) {
                logger.error?.(
                    `[DROPI ABORTED] All ${totalAccounts} account(s) rejected with HTTP 401 for ${country}.`
                );
                return { success: false, data: [], count: 0 };
            }

            const { proxyUrl, token } = account;
            const headers = buildRequestHeaders(token, hostHeader);

            try {
                logger.info?.(
                    `[DROPI] Attempt ${errorAttempt + 1}/${retries} (${country}) | Proxy: ${maskProxyUrl(proxyUrl)} | Token: ${obfuscateToken(token)}`
                );

                const axiosConfig = {
                    url: apiUrl,
                    method: 'POST',
                    headers,
                    data: requestBody,
                    timeout: timeoutMs,
                    httpsAgent: getCachedAgent(proxyUrl)
                };
                if (proxyUrl) {
                    axiosConfig.proxy = false;
                }

                const response = await httpClient(axiosConfig);
                rateLimiter.syncFromHeaders(account, response?.headers);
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
                const status = error?.response?.status;
                const errorMessage = formatHttpError(error);

                if (FAIL_FAST_STATUS_CODES.has(status)) {
                    logger.error?.(
                        `[DROPI FAIL-FAST] Non-retryable HTTP ${status} (${country}) Proxy [${maskProxyUrl(proxyUrl)}]: ${errorMessage}`
                    );
                    return { success: false, data: [], count: 0 };
                }

                if (status === 401) {
                    errorAttempt += 1;
                    triedUnauthorizedAccounts.add(buildAccountKey(account));
                    logger.warn?.(
                        `[DROPI AUTH ${errorAttempt}/${retries}] (${country}) Account [${maskProxyUrl(proxyUrl)} | ${obfuscateToken(token)}] unauthorized (${triedUnauthorizedAccounts.size}/${totalAccounts} tried).`
                    );
                    if (triedUnauthorizedAccounts.size >= totalAccounts || errorAttempt >= retries) {
                        logger.error?.(
                            `[DROPI ABORTED] Exhausted untried accounts after HTTP 401 for ${country}.`
                        );
                        return { success: false, data: [], count: 0 };
                    }
                    continue;
                }

                if (status === 429) {
                    rateLimitAttempt += 1;
                    logger.warn?.(
                        `[DROPI 429 ${rateLimitAttempt}/${maxRateLimitRetries}] (${country}) Account [${maskProxyUrl(proxyUrl)} | ${obfuscateToken(token)}]: ${errorMessage}`
                    );
                    if (rateLimitAttempt >= maxRateLimitRetries) {
                        logger.error?.(
                            `[DROPI ABORTED] Max 429 retries (${maxRateLimitRetries}) exceeded for ${country}.`
                        );
                        return { success: false, data: [], count: 0 };
                    }
                    rateLimiter.markRateLimited(account, error.response?.headers);
                    continue;
                }

                errorAttempt += 1;
                logger.warn?.(
                    `[DROPI RETRY ${errorAttempt}/${retries}] (${country}) Proxy [${maskProxyUrl(proxyUrl)}]: ${errorMessage}`
                );

                if (errorAttempt >= retries) {
                    logger.error?.(`[DROPI ABORTED] Max retries (${retries}) exceeded for ${country}.`);
                    return { success: false, data: [], count: 0 };
                }

                const delayMs = computeExponentialBackoffMs({
                    attempt: errorAttempt,
                    baseDelayMs: baseRetryDelayMs,
                    maxDelayMs: maxRetryDelayMs,
                    randomFn
                });
                if (delayMs > 0) {
                    await sleepFn(delayMs);
                }
            }
        }

        return { success: false, data: [], count: 0 };
    };

    return { fetchProductsPage, destroy };
};

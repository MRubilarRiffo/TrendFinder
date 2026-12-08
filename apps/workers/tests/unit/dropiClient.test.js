import https from 'node:https';
import { describe, it, expect, vi } from 'vitest';
import { HttpsProxyAgent } from 'https-proxy-agent';
import { createDropiClient } from '../../src/adapters/dropi/dropiClient.js';

const createFakeRotationStore = (
    accounts = [
        { proxyUrl: 'http://u1:p1@10.0.0.1:8080', token: 'tok-1-secret-value' },
        { proxyUrl: 'http://u2:p2@10.0.0.2:8080', token: 'tok-2-secret-value' }
    ]
) => {
    let idx = 0;
    return {
        getAccountCount: vi.fn(() => accounts.length),
        getNextAccount: vi.fn(() => {
            const account = accounts[idx % accounts.length];
            idx += 1;
            return account;
        })
    };
};

describe('dropiClient (Axios + 1:1 paired accounts + cached HttpsProxyAgent keepAlive + smart retries)', () => {
    it('configures HttpsProxyAgent with keepAlive and proxy: false, and obfuscates secrets in logs', async () => {
        const rotationStore = createFakeRotationStore();
        const httpClient = vi.fn().mockResolvedValue({
            data: {
                isSuccess: true,
                count: 1,
                objects: [{ id: 101, name: 'Test Product' }]
            }
        });
        const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };

        const client = createDropiClient({
            rotationStore,
            httpClient,
            logger,
            baseRetryDelayMs: 0
        });

        const result = await client.fetchProductsPage({
            apiUrl: 'https://api.dropi.cl/integrations/products/index',
            country: 'Chile',
            startData: 0,
            pageSize: 40
        });

        expect(result).toEqual({
            success: true,
            data: [{ id: 101, name: 'Test Product' }],
            count: 1
        });

        expect(httpClient).toHaveBeenCalledTimes(1);
        const axiosConfig = httpClient.mock.calls[0][0];
        expect(axiosConfig.method).toBe('POST');
        expect(axiosConfig.proxy).toBe(false);
        expect(axiosConfig.httpsAgent).toBeInstanceOf(HttpsProxyAgent);
        expect(axiosConfig.httpsAgent.keepAlive).toBe(true);
        expect(axiosConfig.headers['dropi-integration-key']).toBe('tok-1-secret-value');
        expect(axiosConfig.headers.Host).toBe('api.dropi.cl');
        expect(axiosConfig.headers['Accept-Encoding']).toBe('gzip, deflate, br');
        expect(axiosConfig.data).toEqual({
            startData: 0,
            pageSize: 40,
            no_count: true,
            stockmayor: 1
        });

        const allLogs = logger.info.mock.calls.flat().join(' ');
        expect(allLogs).not.toContain('tok-1-secret-value');
        expect(allLogs).not.toContain('u1:p1');

        client.destroy();
    });

    it('always pairs each token with its bound proxyUrl and caches/destroys HttpsProxyAgent instances', async () => {
        const rotationStore = createFakeRotationStore([
            { proxyUrl: 'http://10.0.0.1:8080', token: 'tok-A' },
            { proxyUrl: 'http://10.0.0.2:8080', token: 'tok-B' }
        ]);
        const createdAgents = [];
        const createProxyAgent = vi.fn((proxyUrl) => {
            const agent = { proxyUrl, destroy: vi.fn() };
            createdAgents.push(agent);
            return agent;
        });
        const httpClient = vi.fn().mockResolvedValue({
            data: { isSuccess: true, count: 0, objects: [] }
        });

        const client = createDropiClient({
            rotationStore,
            httpClient,
            createProxyAgent,
            baseRetryDelayMs: 0,
            minAccountIntervalMs: 0,
            minIpIntervalMs: 0,
            logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
        });

        // 4 requests across 2 paired accounts -> only 2 agents created and strictly bound to their token
        for (let i = 0; i < 4; i += 1) {
            await client.fetchProductsPage({
                apiUrl: 'https://api.dropi.cl/integrations/products/index',
                country: 'Chile'
            });
        }

        expect(createProxyAgent).toHaveBeenCalledTimes(2);
        expect(httpClient.mock.calls[0][0].headers['dropi-integration-key']).toBe('tok-A');
        expect(httpClient.mock.calls[0][0].httpsAgent.proxyUrl).toBe('http://10.0.0.1:8080');
        expect(httpClient.mock.calls[1][0].headers['dropi-integration-key']).toBe('tok-B');
        expect(httpClient.mock.calls[1][0].httpsAgent.proxyUrl).toBe('http://10.0.0.2:8080');
        expect(httpClient.mock.calls[0][0].httpsAgent).toBe(httpClient.mock.calls[2][0].httpsAgent);
        expect(httpClient.mock.calls[1][0].httpsAgent).toBe(httpClient.mock.calls[3][0].httpsAgent);

        client.destroy();
        expect(createdAgents[0].destroy).toHaveBeenCalledTimes(1);
        expect(createdAgents[1].destroy).toHaveBeenCalledTimes(1);
    });

    it('uses direct keepAlive https.Agent when proxyUrl is null (optional proxy)', async () => {
        const rotationStore = createFakeRotationStore([
            { proxyUrl: null, token: 'tok-direct-1' },
            { proxyUrl: null, token: 'tok-direct-2' }
        ]);
        const httpClient = vi.fn().mockResolvedValue({
            data: { isSuccess: true, count: 0, objects: [] }
        });
        const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };

        const client = createDropiClient({
            rotationStore,
            httpClient,
            logger,
            baseRetryDelayMs: 0
        });

        const result = await client.fetchProductsPage({
            apiUrl: 'https://api.dropi.cl/integrations/products/index',
            country: 'Chile'
        });

        expect(result.success).toBe(true);
        const axiosConfig = httpClient.mock.calls[0][0];
        expect(axiosConfig.httpsAgent).toBeInstanceOf(https.Agent);
        expect(axiosConfig.httpsAgent.keepAlive).toBe(true);
        expect(axiosConfig.proxy).toBeUndefined();
        expect(axiosConfig.headers['dropi-integration-key']).toBe('tok-direct-1');
        expect(logger.info.mock.calls[0][0]).toContain('Proxy: direct');

        client.destroy();
    });

    it('adds userVerified: true in request body when country is Colombia', async () => {
        const rotationStore = createFakeRotationStore();
        const httpClient = vi.fn().mockResolvedValue({
            data: { isSuccess: true, count: 0, objects: [] }
        });

        const client = createDropiClient({
            rotationStore,
            httpClient,
            logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
            baseRetryDelayMs: 0
        });

        const result = await client.fetchProductsPage({
            apiUrl: 'https://api.dropi.co/integrations/products/index',
            country: 'Colombia',
            startData: 40,
            pageSize: 40
        });

        expect(result).toEqual({ success: true, data: [], count: 0 });
        const axiosConfig = httpClient.mock.calls[0][0];
        expect(axiosConfig.headers.Host).toBe('api.dropi.co');
        expect(axiosConfig.data.userVerified).toBe(true);
        expect(axiosConfig.data.startData).toBe(40);
    });

    it('fails fast without retrying or sleeping on HTTP 400 and HTTP 404', async () => {
        const sleepFn = vi.fn().mockResolvedValue();
        const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };

        for (const status of [400, 404]) {
            const rotationStore = createFakeRotationStore();
            const httpClient = vi.fn().mockRejectedValue({
                response: { status, data: { message: 'Bad request or not found' } }
            });

            const client = createDropiClient({
                rotationStore,
                httpClient,
                sleepFn,
                baseRetryDelayMs: 500,
                maxRetries: 5,
                logger
            });

            const result = await client.fetchProductsPage({
                apiUrl: 'https://api.dropi.cl/integrations/products/index',
                country: 'Chile'
            });

            expect(result).toEqual({ success: false, data: [], count: 0 });
            expect(httpClient).toHaveBeenCalledTimes(1);
            expect(sleepFn).not.toHaveBeenCalled();
        }
    });

    it('on HTTP 401 only retries across remaining untried accounts and stops immediately once all fail', async () => {
        const rotationStore = createFakeRotationStore([
            { proxyUrl: 'http://10.0.0.1:8080', token: 'tok-A-secret' },
            { proxyUrl: 'http://10.0.0.2:8080', token: 'tok-B-secret' }
        ]);
        const httpClient = vi.fn().mockRejectedValue({
            response: { status: 401, data: { message: 'Unauthorized' } }
        });
        const sleepFn = vi.fn().mockResolvedValue();

        const client = createDropiClient({
            rotationStore,
            httpClient,
            sleepFn,
            baseRetryDelayMs: 500,
            maxRetries: 5,
            logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
        });

        const result = await client.fetchProductsPage({
            apiUrl: 'https://api.dropi.cl/integrations/products/index',
            country: 'Chile'
        });

        expect(result).toEqual({ success: false, data: [], count: 0 });
        expect(httpClient).toHaveBeenCalledTimes(2);
        expect(httpClient.mock.calls[0][0].headers['dropi-integration-key']).toBe('tok-A-secret');
        expect(httpClient.mock.calls[1][0].headers['dropi-integration-key']).toBe('tok-B-secret');
        expect(sleepFn).not.toHaveBeenCalled();
    });

    it('on HTTP 401 succeeds when a subsequent untried account pair is valid', async () => {
        const rotationStore = createFakeRotationStore([
            { proxyUrl: 'http://10.0.0.1:8080', token: 'tok-bad-secret' },
            { proxyUrl: 'http://10.0.0.2:8080', token: 'tok-good-secret' }
        ]);
        const httpClient = vi
            .fn()
            .mockRejectedValueOnce({ response: { status: 401, data: { message: 'Expired' } } })
            .mockResolvedValueOnce({ data: { isSuccess: true, count: 1, objects: [{ id: 9, name: 'OK' }] } });
        const sleepFn = vi.fn().mockResolvedValue();

        const client = createDropiClient({
            rotationStore,
            httpClient,
            sleepFn,
            baseRetryDelayMs: 500,
            logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
        });

        const result = await client.fetchProductsPage({
            apiUrl: 'https://api.dropi.cl/integrations/products/index',
            country: 'Chile'
        });

        expect(result).toEqual({ success: true, data: [{ id: 9, name: 'OK' }], count: 1 });
        expect(httpClient).toHaveBeenCalledTimes(2);
        expect(sleepFn).not.toHaveBeenCalled();
    });

    it('on HTTP 429 puts only the limited account in Retry-After cooldown and rotates immediately to a free account', async () => {
        const rotationStore = createFakeRotationStore([
            { proxyUrl: 'http://10.0.0.1:8080', token: 'tok-1-secret' },
            { proxyUrl: 'http://10.0.0.2:8080', token: 'tok-2-secret' }
        ]);
        const httpClient = vi
            .fn()
            .mockRejectedValueOnce({
                response: { status: 429, headers: { 'retry-after': '2' }, data: { message: 'Rate limited' } }
            })
            .mockResolvedValueOnce({
                data: { isSuccess: true, count: 1, objects: [{ id: 1, name: 'Recovered' }] }
            });
        const sleepFn = vi.fn().mockResolvedValue();

        const client = createDropiClient({
            rotationStore,
            httpClient,
            sleepFn,
            baseRetryDelayMs: 500,
            maxRetryDelayMs: 10000,
            randomFn: () => 0.4, // jitter = floor(0.4 * 250) = 100ms
            logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
        });

        const result = await client.fetchProductsPage({
            apiUrl: 'https://api.dropi.cl/integrations/products/index',
            country: 'Chile'
        });

        expect(result.success).toBe(true);
        expect(sleepFn).not.toHaveBeenCalled();
        expect(httpClient.mock.calls[0][0].headers['dropi-integration-key']).toBe('tok-1-secret');
        expect(httpClient.mock.calls[1][0].headers['dropi-integration-key']).toBe('tok-2-secret');
    });

    it('waits full Retry-After + jitter (not clamped to 10s) when all accounts are rate-limited with 429', async () => {
        let nowMs = 100000;
        const rotationStore = createFakeRotationStore([{ proxyUrl: null, token: 'tok-only' }]);
        const httpClient = vi
            .fn()
            .mockRejectedValueOnce({
                response: { status: 429, headers: { 'retry-after': '25' }, data: { message: 'Slow down' } }
            })
            .mockResolvedValueOnce({
                data: { isSuccess: true, count: 1, objects: [{ id: 2, name: 'OK' }] }
            });
        const sleepFn = vi.fn(async (ms) => {
            nowMs += ms;
        });

        const client = createDropiClient({
            rotationStore,
            httpClient,
            sleepFn,
            nowFn: () => nowMs,
            randomFn: () => 0.4, // jitter = floor(0.4 * 250) = 100ms
            logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
        });

        const result = await client.fetchProductsPage({
            apiUrl: 'https://api.dropi.cl/integrations/products/index',
            country: 'Chile'
        });

        expect(result.success).toBe(true);
        expect(sleepFn).toHaveBeenCalledTimes(1);
        expect(sleepFn).toHaveBeenCalledWith(25100);
    });

    it('proactively enforces per-account sliding window limit even under concurrent Promise.all calls', async () => {
        let nowMs = 100000;
        const rotationStore = createFakeRotationStore([{ proxyUrl: null, token: 'tok-capped' }]);
        const httpClient = vi.fn().mockResolvedValue({
            data: { isSuccess: true, count: 0, objects: [] }
        });
        const sleepFn = vi.fn(async (ms) => {
            nowMs += ms;
        });

        const client = createDropiClient({
            rotationStore,
            httpClient,
            sleepFn,
            nowFn: () => nowMs,
            maxRequestsPerMinute: 2,
            rateLimitWindowMs: 60000,
            minAccountIntervalMs: 0,
            minIpIntervalMs: 0,
            logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
        });

        await Promise.all([
            client.fetchProductsPage({
                apiUrl: 'https://api.dropi.cl/integrations/products/index',
                country: 'Chile'
            }),
            client.fetchProductsPage({
                apiUrl: 'https://api.dropi.cl/integrations/products/index',
                country: 'Chile'
            }),
            client.fetchProductsPage({
                apiUrl: 'https://api.dropi.cl/integrations/products/index',
                country: 'Chile'
            })
        ]);

        expect(httpClient).toHaveBeenCalledTimes(3);
        expect(sleepFn).toHaveBeenCalledTimes(1);
        expect(sleepFn).toHaveBeenCalledWith(60000);
    });

    it('spaces consecutive requests per account by minAccountIntervalMs and escalates 429 cooldowns without Retry-After', async () => {
        let nowMs = 100000;
        const rotationStore = createFakeRotationStore([{ proxyUrl: null, token: 'tok-paced' }]);
        const httpClient = vi
            .fn()
            .mockResolvedValueOnce({ data: { isSuccess: true, count: 0, objects: [] } })
            .mockRejectedValueOnce({ response: { status: 429, headers: {}, data: { message: 'Busy' } } })
            .mockResolvedValueOnce({ data: { isSuccess: true, count: 0, objects: [] } });
        const sleepFn = vi.fn(async (ms) => {
            nowMs += ms;
        });

        const client = createDropiClient({
            rotationStore,
            httpClient,
            sleepFn,
            nowFn: () => nowMs,
            minAccountIntervalMs: 3100,
            minIpIntervalMs: 0,
            randomFn: () => 0,
            logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
        });

        await client.fetchProductsPage({
            apiUrl: 'https://api.dropi.cl/integrations/products/index',
            country: 'Chile'
        });
        await client.fetchProductsPage({
            apiUrl: 'https://api.dropi.cl/integrations/products/index',
            country: 'Chile'
        });

        expect(sleepFn).toHaveBeenNthCalledWith(1, 3100);
        expect(sleepFn).toHaveBeenNthCalledWith(2, 30000);
    });

    it('enforces shared per-IP spacing (minIpIntervalMs) across multiple direct accounts', async () => {
        let nowMs = 100000;
        const rotationStore = createFakeRotationStore([
            { proxyUrl: null, token: 'tok-1' },
            { proxyUrl: null, token: 'tok-2' }
        ]);
        const httpClient = vi.fn().mockResolvedValue({
            data: { isSuccess: true, count: 0, objects: [] }
        });
        const sleepFn = vi.fn(async (ms) => {
            nowMs += ms;
        });

        const client = createDropiClient({
            rotationStore,
            httpClient,
            sleepFn,
            nowFn: () => nowMs,
            minAccountIntervalMs: 0,
            minIpIntervalMs: 1000,
            logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
        });

        await Promise.all([
            client.fetchProductsPage({
                apiUrl: 'https://api.dropi.cl/integrations/products/index',
                country: 'Chile'
            }),
            client.fetchProductsPage({
                apiUrl: 'https://api.dropi.cl/integrations/products/index',
                country: 'Chile'
            })
        ]);

        expect(httpClient).toHaveBeenCalledTimes(2);
        expect(sleepFn).toHaveBeenCalledTimes(1);
        expect(sleepFn).toHaveBeenCalledWith(1000);
    });

    it('on HTTP 5xx and network errors uses exponential backoff + jitter and rotates account pairs', async () => {
        const rotationStore = createFakeRotationStore([
            { proxyUrl: 'http://10.0.0.1:8080', token: 'token-A-long-enough' },
            { proxyUrl: 'http://10.0.0.2:8080', token: 'token-B-long-enough' },
            { proxyUrl: 'http://10.0.0.3:8080', token: 'token-C-long-enough' }
        ]);

        const httpClient = vi
            .fn()
            .mockRejectedValueOnce({ response: { status: 503, data: { message: 'Service Unavailable' } } })
            .mockResolvedValueOnce({ data: { isSuccess: false, error: 'WAF busy' } })
            .mockResolvedValueOnce({ data: { isSuccess: true, count: 2, objects: [{ id: 1, name: 'OK' }] } });

        const sleepFn = vi.fn().mockResolvedValue();
        const client = createDropiClient({
            rotationStore,
            httpClient,
            sleepFn,
            baseRetryDelayMs: 200,
            maxRetryDelayMs: 5000,
            randomFn: () => 0,
            logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
        });

        const result = await client.fetchProductsPage({
            apiUrl: 'https://api.dropi.cl/integrations/products/index',
            country: 'Chile'
        });

        expect(result.success).toBe(true);
        expect(result.data).toHaveLength(1);
        expect(httpClient).toHaveBeenCalledTimes(3);
        expect(sleepFn).toHaveBeenNthCalledWith(1, 200);
        expect(sleepFn).toHaveBeenNthCalledWith(2, 400);

        expect(httpClient.mock.calls[0][0].headers['dropi-integration-key']).toBe('token-A-long-enough');
        expect(httpClient.mock.calls[1][0].headers['dropi-integration-key']).toBe('token-B-long-enough');
        expect(httpClient.mock.calls[2][0].headers['dropi-integration-key']).toBe('token-C-long-enough');
    });

    it('returns { success: false, data: [], count: 0 } after exhausting maxRetries on 5xx errors', async () => {
        const rotationStore = createFakeRotationStore();
        const httpClient = vi.fn().mockRejectedValue({
            response: { status: 502, data: { message: 'Bad Gateway' } }
        });
        const sleepFn = vi.fn().mockResolvedValue();

        const client = createDropiClient({
            rotationStore,
            httpClient,
            sleepFn,
            baseRetryDelayMs: 100,
            maxRetryDelayMs: 1000,
            maxRetries: 4,
            minAccountIntervalMs: 0,
            minIpIntervalMs: 0,
            randomFn: () => 0,
            logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
        });

        const result = await client.fetchProductsPage({
            apiUrl: 'https://api.dropi.cl/integrations/products/index',
            country: 'Chile'
        });

        expect(result).toEqual({ success: false, data: [], count: 0 });
        expect(httpClient).toHaveBeenCalledTimes(4);
        expect(sleepFn).toHaveBeenCalledTimes(3);
        expect(sleepFn).toHaveBeenNthCalledWith(1, 100);
        expect(sleepFn).toHaveBeenNthCalledWith(2, 200);
        expect(sleepFn).toHaveBeenNthCalledWith(3, 400);
    });
});

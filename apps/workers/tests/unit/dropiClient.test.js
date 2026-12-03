import { describe, it, expect, vi } from 'vitest';
import { HttpsProxyAgent } from 'https-proxy-agent';
import { createDropiClient } from '../../src/adapters/dropi/dropiClient.js';

const createFakeRotationStore = ({
    proxies = ['http://u1:p1@10.0.0.1:8080', 'http://u2:p2@10.0.0.2:8080'],
    tokens = ['tok-1-secret-value', 'tok-2-secret-value']
} = {}) => {
    let tokenIdx = 0;
    let proxyIdx = 0;
    return {
        getRandomProxy: vi.fn(() => {
            const p = proxies[proxyIdx % proxies.length];
            proxyIdx += 1;
            return p;
        }),
        getSequentialToken: vi.fn(() => {
            const t = tokens[tokenIdx % tokens.length];
            tokenIdx += 1;
            return t;
        })
    };
};

describe('dropiClient (Axios + HttpsProxyAgent + retries + token rotation)', () => {
    it('configures HttpsProxyAgent and proxy: false to prevent HTTP 405 tunneling issues', async () => {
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
            retryDelayMs: 0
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
        expect(axiosConfig.headers['dropi-integration-key']).toBe('tok-1-secret-value');
        expect(axiosConfig.headers.Host).toBe('api.dropi.cl');
        expect(axiosConfig.data.userVerified).toBeUndefined();

        // Verify token and proxy credentials are obfuscated in logs
        const allLogs = logger.info.mock.calls.flat().join(' ');
        expect(allLogs).not.toContain('tok-1-secret-value');
        expect(allLogs).not.toContain('u1:p1');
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
            retryDelayMs: 0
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

    it('rotates tokens sequentially and proxies across retries up to 5 attempts', async () => {
        const rotationStore = createFakeRotationStore({
            proxies: ['http://10.0.0.1:8080', 'http://10.0.0.2:8080'],
            tokens: ['token-A-long-enough', 'token-B-long-enough', 'token-C-long-enough']
        });

        const httpClient = vi
            .fn()
            .mockRejectedValueOnce(new Error('429 Too Many Requests'))
            .mockResolvedValueOnce({ data: { isSuccess: false, error: 'WAF busy' } })
            .mockResolvedValueOnce({ data: { isSuccess: true, count: 2, objects: [{ id: 1, name: 'OK' }] } });

        const sleepFn = vi.fn().mockResolvedValue();
        const client = createDropiClient({
            rotationStore,
            httpClient,
            sleepFn,
            retryDelayMs: 250,
            logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
        });

        const result = await client.fetchProductsPage({
            apiUrl: 'https://api.dropi.cl/integrations/products/index',
            country: 'Chile'
        });

        expect(result.success).toBe(true);
        expect(result.data).toHaveLength(1);
        expect(httpClient).toHaveBeenCalledTimes(3);
        expect(sleepFn).toHaveBeenCalledTimes(2);
        expect(sleepFn).toHaveBeenCalledWith(250);

        expect(httpClient.mock.calls[0][0].headers['dropi-integration-key']).toBe('token-A-long-enough');
        expect(httpClient.mock.calls[1][0].headers['dropi-integration-key']).toBe('token-B-long-enough');
        expect(httpClient.mock.calls[2][0].headers['dropi-integration-key']).toBe('token-C-long-enough');
    });

    it('returns { success: false, data: [], count: 0 } after exhausting 5 retries', async () => {
        const rotationStore = createFakeRotationStore();
        const httpClient = vi.fn().mockRejectedValue({
            response: { status: 405, data: { message: 'Method Not Allowed' } }
        });
        const sleepFn = vi.fn().mockResolvedValue();

        const client = createDropiClient({
            rotationStore,
            httpClient,
            sleepFn,
            retryDelayMs: 10,
            maxRetries: 5,
            logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
        });

        const result = await client.fetchProductsPage({
            apiUrl: 'https://api.dropi.cl/integrations/products/index',
            country: 'Chile'
        });

        expect(result).toEqual({ success: false, data: [], count: 0 });
        expect(httpClient).toHaveBeenCalledTimes(5);
        expect(sleepFn).toHaveBeenCalledTimes(4);
    });
});

import { describe, it, expect } from 'vitest';
import {
    COUNTRY_DEFINITIONS,
    DEFAULT_ACCOUNTS_PATH,
    MAX_DROPI_PAGE_SIZE,
    loadWorkerEnv
} from '../../src/config/workerEnv.js';

describe('workerEnv (fail-fast Dropi environment loader — Chile active)', () => {
    const validEnv = {
        DROPI_IMG_URLS3: 'https://d39ru7awumhhs2.cloudfront.net/',
        DROPI_COUNTRIES: 'CL',
        DROPI_CL_API_PRODUCTS: 'https://api.dropi.cl/integrations/products/index',
        DROPI_CL_DETAILS_PRODUCTS: 'https://app.dropi.cl/dashboard/product-details/'
    };

    it('exposes Chile (CL) as the active country definition and MAX_DROPI_PAGE_SIZE = 40', () => {
        expect(Object.keys(COUNTRY_DEFINITIONS)).toEqual(['CL']);
        expect(COUNTRY_DEFINITIONS.CL).toEqual({
            code: 'CL',
            country: 'Chile',
            requiresUserVerified: false
        });
        expect(MAX_DROPI_PAGE_SIZE).toBe(40);
    });

    it('parses valid Chile Dropi environment variables with metadata, accountsPath, and defaults', () => {
        const config = loadWorkerEnv(validEnv);

        expect(config.imgBaseUrl).toBe('https://d39ru7awumhhs2.cloudfront.net/');
        expect(config.accountsPath).toBe(DEFAULT_ACCOUNTS_PATH);
        expect(config.pagesPerBatch).toBe(3);
        expect(config.pageSize).toBe(40);
        expect(config.countries).toEqual([
            {
                code: 'CL',
                country: 'Chile',
                requiresUserVerified: false,
                apiProductsUrl: 'https://api.dropi.cl/integrations/products/index',
                detailsProductsUrl: 'https://app.dropi.cl/dashboard/product-details/'
            }
        ]);
    });

    it('allows overriding accountsPath via DROPI_ACCOUNTS_PATH and valid DROPI_PAGE_SIZE in 1..40', () => {
        const config = loadWorkerEnv({
            ...validEnv,
            DROPI_ACCOUNTS_PATH: '/etc/trendfinder/accounts.txt',
            DROPI_PAGE_SIZE: '25'
        });

        expect(config.accountsPath).toBe('/etc/trendfinder/accounts.txt');
        expect(config.pageSize).toBe(25);
    });

    it('accepts full country name "Chile" (case-insensitive) in DROPI_COUNTRIES', () => {
        const config = loadWorkerEnv({
            ...validEnv,
            DROPI_COUNTRIES: 'chile'
        });

        expect(config.countries).toHaveLength(1);
        expect(config.countries[0].code).toBe('CL');
        expect(config.countries[0].country).toBe('Chile');
    });

    it('throws explicit Error when DROPI_COUNTRIES is missing or empty (no silent fallback)', () => {
        expect(() => loadWorkerEnv({ DROPI_IMG_URLS3: 'https://cdn.example.com/' })).toThrow(
            /DROPI_COUNTRIES/
        );
        expect(() =>
            loadWorkerEnv({ DROPI_IMG_URLS3: 'https://cdn.example.com/', DROPI_COUNTRIES: '   ' })
        ).toThrow(/DROPI_COUNTRIES/);
    });

    it('throws explicit Error when DROPI_IMG_URLS3 is missing or empty', () => {
        const { DROPI_IMG_URLS3: _removed, ...withoutImg } = validEnv;
        expect(() => loadWorkerEnv(withoutImg)).toThrow(/DROPI_IMG_URLS3/);
        expect(() => loadWorkerEnv({ ...validEnv, DROPI_IMG_URLS3: '' })).toThrow(/DROPI_IMG_URLS3/);
    });

    it('throws explicit Error when an inactive or unsupported country is configured', () => {
        expect(() =>
            loadWorkerEnv({
                ...validEnv,
                DROPI_COUNTRIES: 'CL,XX'
            })
        ).toThrow(/Unsupported Dropi country/i);

        expect(() =>
            loadWorkerEnv({
                ...validEnv,
                DROPI_COUNTRIES: 'CO'
            })
        ).toThrow(/Unsupported Dropi country/i);
    });

    it('throws explicit Error on duplicate country entries', () => {
        expect(() =>
            loadWorkerEnv({
                ...validEnv,
                DROPI_COUNTRIES: 'CL, Chile'
            })
        ).toThrow(/Duplicate Dropi country/i);
    });

    it('throws explicit Error listing missing per-country Dropi variables', () => {
        expect(() =>
            loadWorkerEnv({
                DROPI_IMG_URLS3: 'https://cdn.example.com/',
                DROPI_COUNTRIES: 'CL'
            })
        ).toThrow(/DROPI_CL_API_PRODUCTS.*DROPI_CL_DETAILS_PRODUCTS/);
    });

    it('throws explicit Error if DROPI_PAGES_PER_BATCH is invalid or DROPI_PAGE_SIZE is outside 1..40', () => {
        expect(() => loadWorkerEnv({ ...validEnv, DROPI_PAGES_PER_BATCH: '0' })).toThrow(
            /DROPI_PAGES_PER_BATCH/
        );
        expect(() => loadWorkerEnv({ ...validEnv, DROPI_PAGE_SIZE: '-5' })).toThrow(/DROPI_PAGE_SIZE/);
        expect(() => loadWorkerEnv({ ...validEnv, DROPI_PAGE_SIZE: '0' })).toThrow(/DROPI_PAGE_SIZE/);
        expect(() => loadWorkerEnv({ ...validEnv, DROPI_PAGE_SIZE: '41' })).toThrow(/caps pageSize at 40/i);
        expect(() => loadWorkerEnv({ ...validEnv, DROPI_PAGE_SIZE: '100' })).toThrow(/caps pageSize at 40/i);
    });
});

import { describe, it, expect } from 'vitest';
import { loadWorkerEnv } from '../../src/config/workerEnv.js';

describe('workerEnv (fail-fast Dropi environment loader)', () => {
    const validEnv = {
        DROPI_IMG_URLS3: 'https://d39ru7awumhhs2.cloudfront.net/',
        DROPI_COUNTRIES: 'CL,CO',
        DROPI_CL_API_PRODUCTS: 'https://api.dropi.cl/integrations/products/index',
        DROPI_CL_DETAILS_PRODUCTS: 'https://app.dropi.cl/dashboard/product-details/',
        DROPI_CO_API_PRODUCTS: 'https://api.dropi.co/integrations/products/index',
        DROPI_CO_DETAILS_PRODUCTS: 'https://app.dropi.co/dashboard/product-details/'
    };

    it('parses valid multi-country Dropi environment variables with country metadata', () => {
        const config = loadWorkerEnv(validEnv);

        expect(config.imgBaseUrl).toBe('https://d39ru7awumhhs2.cloudfront.net/');
        expect(config.pagesPerBatch).toBe(3);
        expect(config.pageSize).toBe(40);
        expect(config.countries).toEqual([
            {
                code: 'CL',
                country: 'Chile',
                requiresUserVerified: false,
                apiProductsUrl: 'https://api.dropi.cl/integrations/products/index',
                detailsProductsUrl: 'https://app.dropi.cl/dashboard/product-details/'
            },
            {
                code: 'CO',
                country: 'Colombia',
                requiresUserVerified: true,
                apiProductsUrl: 'https://api.dropi.co/integrations/products/index',
                detailsProductsUrl: 'https://app.dropi.co/dashboard/product-details/'
            }
        ]);
    });

    it('accepts full country names in DROPI_COUNTRIES (case/accent insensitive)', () => {
        const config = loadWorkerEnv({
            DROPI_IMG_URLS3: 'https://cdn.example.com/',
            DROPI_COUNTRIES: 'Mexico, Panamá',
            DROPI_MX_API_PRODUCTS: 'https://api.dropi.mx/integrations/products/index',
            DROPI_MX_DETAILS_PRODUCTS: 'https://app.dropi.mx/product/',
            DROPI_PA_API_PRODUCTS: 'https://api.dropi.pa/integrations/products/index',
            DROPI_PA_DETAILS_PRODUCTS: 'https://app.dropi.pa/product/'
        });

        expect(config.countries.map((c) => c.country)).toEqual(['México', 'Panamá']);
        expect(config.countries.map((c) => c.code)).toEqual(['MX', 'PA']);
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
        const { DROPI_IMG_URLS3, ...withoutImg } = validEnv;
        expect(() => loadWorkerEnv(withoutImg)).toThrow(/DROPI_IMG_URLS3/);
        expect(() => loadWorkerEnv({ ...validEnv, DROPI_IMG_URLS3: '' })).toThrow(/DROPI_IMG_URLS3/);
    });

    it('throws explicit Error when an unsupported country is configured', () => {
        expect(() =>
            loadWorkerEnv({
                ...validEnv,
                DROPI_COUNTRIES: 'CL,XX'
            })
        ).toThrow(/Unsupported Dropi country/i);
    });

    it('throws explicit Error listing missing per-country Dropi variables', () => {
        expect(() =>
            loadWorkerEnv({
                DROPI_IMG_URLS3: 'https://cdn.example.com/',
                DROPI_COUNTRIES: 'CL,CO',
                DROPI_CL_API_PRODUCTS: 'https://api.dropi.cl/products',
                DROPI_CL_DETAILS_PRODUCTS: 'https://app.dropi.cl/details/'
            })
        ).toThrow(/DROPI_CO_API_PRODUCTS.*DROPI_CO_DETAILS_PRODUCTS/);
    });

    it('throws explicit Error if optional numeric overrides are invalid', () => {
        expect(() => loadWorkerEnv({ ...validEnv, DROPI_PAGES_PER_BATCH: '0' })).toThrow(
            /DROPI_PAGES_PER_BATCH/
        );
        expect(() => loadWorkerEnv({ ...validEnv, DROPI_PAGE_SIZE: '-5' })).toThrow(/DROPI_PAGE_SIZE/);
    });
});

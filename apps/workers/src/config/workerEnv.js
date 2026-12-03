import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKERS_ROOT = path.resolve(__dirname, '../..');

export const DEFAULT_PROXIES_PATH = path.join(WORKERS_ROOT, 'config', 'proxies.txt');
export const DEFAULT_TOKENS_PATH = path.join(WORKERS_ROOT, 'config', 'tokens.txt');

export const COUNTRY_DEFINITIONS = {
    CL: { code: 'CL', country: 'Chile', requiresUserVerified: false },
    CO: { code: 'CO', country: 'Colombia', requiresUserVerified: true },
    MX: { code: 'MX', country: 'México', requiresUserVerified: false },
    PA: { code: 'PA', country: 'Panamá', requiresUserVerified: false },
    EC: { code: 'EC', country: 'Ecuador', requiresUserVerified: false },
    PE: { code: 'PE', country: 'Perú', requiresUserVerified: false }
};

const COUNTRY_ALIASES = {
    cl: 'CL',
    chile: 'CL',
    co: 'CO',
    colombia: 'CO',
    mx: 'MX',
    mexico: 'MX',
    pa: 'PA',
    panama: 'PA',
    ec: 'EC',
    ecuador: 'EC',
    pe: 'PE',
    peru: 'PE'
};

const normalizeCountryKey = (value) =>
    String(value || '')
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');

const requireNonEmptyEnv = (env, key) => {
    const raw = env?.[key];
    if (raw === undefined || raw === null || String(raw).trim() === '') {
        return null;
    }
    return String(raw).trim();
};

const parsePositiveIntEnv = (env, key, defaultValue) => {
    const raw = env?.[key];
    if (raw === undefined || raw === null || String(raw).trim() === '') {
        return defaultValue;
    }
    const parsed = Number(raw);
    if (!Number.isInteger(parsed) || parsed <= 0) {
        throw new Error(`Invalid ${key} value: "${raw}". Must be a positive integer.`);
    }
    return parsed;
};

const validateGlobalEnv = (env) => {
    const missingGlobal = [];

    const imgBaseUrl = requireNonEmptyEnv(env, 'DROPI_IMG_URLS3');
    if (!imgBaseUrl) missingGlobal.push('DROPI_IMG_URLS3');

    const rawCountries = requireNonEmptyEnv(env, 'DROPI_COUNTRIES');
    if (!rawCountries) missingGlobal.push('DROPI_COUNTRIES');

    if (missingGlobal.length > 0) {
        throw new Error(`Missing required Dropi worker environment variables: ${missingGlobal.join(', ')}`);
    }

    return { imgBaseUrl, rawCountries };
};

const parseCountryConfigs = (rawCountries, env) => {
    const countryTokens = rawCountries
        .split(',')
        .map((entry) => entry.trim())
        .filter((entry) => entry.length > 0);

    if (countryTokens.length === 0) {
        throw new Error('DROPI_COUNTRIES must contain at least one valid Dropi country code or name.');
    }

    const seenCodes = new Set();
    const countries = [];
    const missingPerCountry = [];

    for (const token of countryTokens) {
        const code = COUNTRY_ALIASES[normalizeCountryKey(token)];
        if (!code || !COUNTRY_DEFINITIONS[code]) {
            throw new Error(`Unsupported Dropi country "${token}" in DROPI_COUNTRIES.`);
        }
        if (seenCodes.has(code)) {
            throw new Error(`Duplicate Dropi country "${code}" in DROPI_COUNTRIES.`);
        }
        seenCodes.add(code);

        const countryDefinition = COUNTRY_DEFINITIONS[code];
        const apiKey = `DROPI_${code}_API_PRODUCTS`;
        const detailsKey = `DROPI_${code}_DETAILS_PRODUCTS`;

        const apiProductsUrl = requireNonEmptyEnv(env, apiKey);
        const detailsProductsUrl = requireNonEmptyEnv(env, detailsKey);

        if (!apiProductsUrl) missingPerCountry.push(apiKey);
        if (!detailsProductsUrl) missingPerCountry.push(detailsKey);

        countries.push({
            code: countryDefinition.code,
            country: countryDefinition.country,
            requiresUserVerified: countryDefinition.requiresUserVerified,
            apiProductsUrl,
            detailsProductsUrl
        });
    }

    if (missingPerCountry.length > 0) {
        throw new Error(
            `Missing required per-country Dropi environment variables: ${missingPerCountry.join(', ')}`
        );
    }

    return countries;
};

/**
 * Carga y valida las variables de entorno requeridas para los workers de Dropi con semántica fail-fast.
 * No permite fallbacks silenciosos para credenciales, URLs o países objetivo.
 *
 * @param {NodeJS.ProcessEnv} [env=process.env]
 * @returns {{
 *   imgBaseUrl: string,
 *   proxiesPath: string,
 *   tokensPath: string,
 *   pagesPerBatch: number,
 *   pageSize: number,
 *   countries: Array<{ code: string, country: string, requiresUserVerified: boolean, apiProductsUrl: string, detailsProductsUrl: string }>
 * }}
 */
export const loadWorkerEnv = (env = process.env) => {
    const { imgBaseUrl, rawCountries } = validateGlobalEnv(env);
    const countries = parseCountryConfigs(rawCountries, env);
    const pagesPerBatch = parsePositiveIntEnv(env, 'DROPI_PAGES_PER_BATCH', 3);
    const pageSize = parsePositiveIntEnv(env, 'DROPI_PAGE_SIZE', 40);

    return {
        imgBaseUrl,
        proxiesPath: requireNonEmptyEnv(env, 'DROPI_PROXIES_PATH') || DEFAULT_PROXIES_PATH,
        tokensPath: requireNonEmptyEnv(env, 'DROPI_TOKENS_PATH') || DEFAULT_TOKENS_PATH,
        pagesPerBatch,
        pageSize,
        countries
    };
};

import fs from 'node:fs';
import { DEFAULT_PROXIES_PATH, DEFAULT_TOKENS_PATH } from '../../config/workerEnv.js';

const LONG_TOKEN_MIN_LENGTH = 135;
const LONG_TOKEN_SLICE_START = 86;
const LONG_TOKEN_SLICE_END = 130;
const MEDIUM_TOKEN_MIN_LENGTH = 16;

/**
 * Convierte una línea de proxy en una URL HTTP(S) estándar.
 * Formatos soportados: `http(s)://user:pass@host:port`, `host:port:user:pass` y `host:port`.
 */
export const parseProxyLine = (line) => {
    const trimmed = String(line || '').trim();
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
        return trimmed;
    }

    const parts = trimmed.split(':');
    if (parts.length === 4) {
        const [host, port, user, password] = parts;
        return `http://${user}:${password}@${host}:${port}`;
    }
    if (parts.length === 2) {
        const [host, port] = parts;
        return `http://${host}:${port}`;
    }
    return `http://${trimmed}`;
};

/**
 * Ofusca un token de Dropi para registrar trazas de depuración sin exponer credenciales completas.
 */
export const obfuscateToken = (token) => {
    if (!token || typeof token !== 'string') return '[missing]';
    if (token.length >= LONG_TOKEN_MIN_LENGTH) {
        return `...${token.substring(LONG_TOKEN_SLICE_START, LONG_TOKEN_SLICE_END)}...`;
    }
    if (token.length >= MEDIUM_TOKEN_MIN_LENGTH) {
        const start = Math.floor(token.length * 0.4);
        const end = Math.floor(token.length * 0.6);
        return `...${token.substring(start, end)}...`;
    }
    return '***';
};

/**
 * Enmascara credenciales embebidas en una URL de proxy antes de registrarla en logs.
 */
export const maskProxyUrl = (proxyUrl) => {
    if (!proxyUrl || typeof proxyUrl !== 'string') return '[missing]';
    return proxyUrl.replace(/\/\/([^:@]+):([^@]+)@/, '//***:***@');
};

const readNonEmptyLines = (filePath, label) => {
    if (!fs.existsSync(filePath)) {
        throw new Error(
            `${label} file not found at "${filePath}". Fail-fast: ${label.toLowerCase()} configuration is mandatory (no local IP or env fallback).`
        );
    }

    const content = fs.readFileSync(filePath, 'utf-8');
    const lines = content
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line.length > 0 && !line.startsWith('#'));

    if (lines.length === 0) {
        throw new Error(
            `${label} file at "${filePath}" is empty. At least one valid entry is required.`
        );
    }

    return lines;
};

/**
 * Crea un almacén de rotación fail-fast respaldado por proxies.txt y tokens.txt.
 * Lanza un error inmediato si alguno de los archivos falta o no contiene entradas válidas.
 *
 * @param {object} [options]
 * @param {string} [options.proxiesPath]
 * @param {string} [options.tokensPath]
 * @param {Function} [options.randomFn=Math.random]
 * @returns {{
 *   getProxyCount: () => number,
 *   getTokenCount: () => number,
 *   getRandomProxy: () => string,
 *   getSequentialToken: () => string
 * }}
 */
export const createRotationStore = ({
    proxiesPath = DEFAULT_PROXIES_PATH,
    tokensPath = DEFAULT_TOKENS_PATH,
    randomFn = Math.random
} = {}) => {
    const rawProxies = readNonEmptyLines(proxiesPath, 'Proxies');
    const proxies = rawProxies.map(parseProxyLine);
    const tokens = readNonEmptyLines(tokensPath, 'Tokens');

    let currentTokenIndex = 0;

    return {
        getProxyCount: () => proxies.length,
        getTokenCount: () => tokens.length,
        getRandomProxy: () => {
            const index = Math.floor(randomFn() * proxies.length);
            return proxies[Math.min(proxies.length - 1, Math.max(0, index))];
        },
        getSequentialToken: () => {
            const token = tokens[currentTokenIndex];
            currentTokenIndex = (currentTokenIndex + 1) % tokens.length;
            return token;
        }
    };
};

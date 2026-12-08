import fs from 'node:fs';
import { DEFAULT_ACCOUNTS_PATH } from '../../config/workerEnv.js';

const LONG_TOKEN_MIN_LENGTH = 135;
const LONG_TOKEN_SLICE_START = 86;
const LONG_TOKEN_SLICE_END = 130;
const MEDIUM_TOKEN_MIN_LENGTH = 16;

/**
 * Convierte una entrada de proxy en una URL HTTP(S) estándar.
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
    if (!proxyUrl || typeof proxyUrl !== 'string') return 'direct';
    return proxyUrl.replace(/\/\/([^:@]+):([^@]+)@/, '//***:***@');
};

/**
 * Parsea una línea de cuenta en formato `<token>`, `|<token>` (conexión directa sin proxy)
 * o `<proxy>|<token>` (emparejado 1:1 con proxy).
 *
 * @param {string} line
 * @param {number} [lineNumber]
 * @returns {{ proxyUrl: string|null, token: string }}
 */
export const parseAccountLine = (line, lineNumber) => {
    const trimmed = String(line || '').trim();
    const location = lineNumber ? ` at line ${lineNumber}` : '';
    const parts = trimmed.split('|');

    if (parts.length > 2) {
        throw new Error(
            `Invalid account entry${location}: expected "<token>" or "<proxy>|<token>" with at most one "|" separator.`
        );
    }

    if (parts.length === 1) {
        if (!trimmed) {
            throw new Error(`Invalid account entry${location}: token must be non-empty.`);
        }
        return { proxyUrl: null, token: trimmed };
    }

    const rawProxy = parts[0].trim();
    const token = parts[1].trim();

    if (!token) {
        throw new Error(`Invalid account entry${location}: <token> must be non-empty.`);
    }

    return {
        proxyUrl: rawProxy ? parseProxyLine(rawProxy) : null,
        token
    };
};

const readAccountEntries = (filePath) => {
    if (!fs.existsSync(filePath)) {
        throw new Error(
            `Accounts file not found at "${filePath}". Fail-fast: paired "<proxy>|<token>" accounts configuration is mandatory (no local IP or env fallback).`
        );
    }

    const content = fs.readFileSync(filePath, 'utf-8');
    const rawLines = content.split(/\r?\n/);
    const accounts = [];

    for (let i = 0; i < rawLines.length; i += 1) {
        const trimmed = rawLines[i].trim();
        if (trimmed.length === 0 || trimmed.startsWith('#')) {
            continue;
        }
        accounts.push(parseAccountLine(trimmed, i + 1));
    }

    if (accounts.length === 0) {
        throw new Error(
            `Accounts file at "${filePath}" is empty. At least one valid "<proxy>|<token>" entry is required.`
        );
    }

    return accounts;
};

/**
 * Crea un almacén de rotación fail-fast respaldado por `accounts.txt` con pares estrictos 1:1 `<proxy>|<token>`.
 * Cada token de Dropi opera siempre sobre su IP/proxy asignado en orden Round-Robin.
 *
 * @param {object} [options]
 * @param {string} [options.accountsPath]
 * @returns {{
 *   getAccountCount: () => number,
 *   getNextAccount: () => { proxyUrl: string, token: string }
 * }}
 */
export const createRotationStore = ({ accountsPath = DEFAULT_ACCOUNTS_PATH } = {}) => {
    const accounts = readAccountEntries(accountsPath);
    let currentAccountIndex = 0;

    return {
        getAccountCount: () => accounts.length,
        getNextAccount: () => {
            const account = accounts[currentAccountIndex];
            currentAccountIndex = (currentAccountIndex + 1) % accounts.length;
            return account;
        }
    };
};

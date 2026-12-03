import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
    createRotationStore,
    parseProxyLine,
    obfuscateToken
} from '../../src/adapters/dropi/rotationStore.js';

describe('rotationStore (fail-fast proxies.txt & tokens.txt)', () => {
    let tempDir;
    let proxiesPath;
    let tokensPath;

    beforeEach(() => {
        tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-rotation-'));
        proxiesPath = path.join(tempDir, 'proxies.txt');
        tokensPath = path.join(tempDir, 'tokens.txt');
    });

    afterEach(() => {
        fs.rmSync(tempDir, { recursive: true, force: true });
    });

    it('throws explicit Error when proxies.txt does not exist (zero fallback to local IP)', () => {
        fs.writeFileSync(tokensPath, 'token-1\n', 'utf-8');

        expect(() => createRotationStore({ proxiesPath, tokensPath })).toThrow(
            /proxies\.txt|Proxies file not found/i
        );
    });

    it('throws explicit Error when proxies.txt is empty or only comments/whitespace', () => {
        fs.writeFileSync(proxiesPath, '   \n# comment only\n\n', 'utf-8');
        fs.writeFileSync(tokensPath, 'token-1\n', 'utf-8');

        expect(() => createRotationStore({ proxiesPath, tokensPath })).toThrow(/empty/i);
    });

    it('throws explicit Error when tokens.txt does not exist (zero fallback to base env token)', () => {
        fs.writeFileSync(proxiesPath, '10.0.0.1:8080\n', 'utf-8');

        expect(() => createRotationStore({ proxiesPath, tokensPath })).toThrow(
            /tokens\.txt|Tokens file not found/i
        );
    });

    it('throws explicit Error when tokens.txt is empty or only comments/whitespace', () => {
        fs.writeFileSync(proxiesPath, '10.0.0.1:8080\n', 'utf-8');
        fs.writeFileSync(tokensPath, '# no tokens here\n  \n', 'utf-8');

        expect(() => createRotationStore({ proxiesPath, tokensPath })).toThrow(/empty/i);
    });

    it('parses supported proxy line formats accurately', () => {
        expect(parseProxyLine('192.168.1.10:8080:user1:pass1')).toBe('http://user1:pass1@192.168.1.10:8080');
        expect(parseProxyLine('192.168.1.10:8080')).toBe('http://192.168.1.10:8080');
        expect(parseProxyLine('http://u:p@proxy.local:3128')).toBe('http://u:p@proxy.local:3128');
        expect(parseProxyLine('https://proxy.local:8443')).toBe('https://proxy.local:8443');
    });

    it('rotates proxies randomly and tokens sequentially in round-robin order', () => {
        fs.writeFileSync(proxiesPath, '10.0.0.1:8000:u1:p1\nhttp://10.0.0.2:8000\n', 'utf-8');
        fs.writeFileSync(tokensPath, 'token-A\ntoken-B\ntoken-C\n', 'utf-8');

        const randomValues = [0.9, 0.1];
        let rIdx = 0;
        const store = createRotationStore({
            proxiesPath,
            tokensPath,
            randomFn: () => randomValues[rIdx++] ?? 0
        });

        expect(store.getProxyCount()).toBe(2);
        expect(store.getTokenCount()).toBe(3);

        expect(store.getRandomProxy()).toBe('http://10.0.0.2:8000');
        expect(store.getRandomProxy()).toBe('http://u1:p1@10.0.0.1:8000');

        expect(store.getSequentialToken()).toBe('token-A');
        expect(store.getSequentialToken()).toBe('token-B');
        expect(store.getSequentialToken()).toBe('token-C');
        expect(store.getSequentialToken()).toBe('token-A');
    });

    it('obfuscates tokens without ever exposing the full secret', () => {
        const longJwt = `${'a'.repeat(86)}${'MIDDLE_FRAGMENT_ONLY_1234567890_ABCDEFGHIJKLMN'}${'z'.repeat(30)}`;
        const maskedLong = obfuscateToken(longJwt);
        expect(maskedLong).toContain('...');
        expect(maskedLong).not.toBe(longJwt);
        expect(maskedLong).not.toContain('a'.repeat(86));

        const shortToken = 'super-secret-short-token';
        const maskedShort = obfuscateToken(shortToken);
        expect(maskedShort).not.toBe(shortToken);
        expect(maskedShort).not.toContain('super-secret');
    });
});

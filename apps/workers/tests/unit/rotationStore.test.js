import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
    createRotationStore,
    maskProxyUrl,
    obfuscateToken,
    parseAccountLine,
    parseProxyLine
} from '../../src/adapters/dropi/rotationStore.js';

describe('rotationStore (fail-fast 1:1 paired accounts.txt <proxy>|<token>)', () => {
    let tempDir;
    let accountsPath;

    beforeEach(() => {
        tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-accounts-'));
        accountsPath = path.join(tempDir, 'accounts.txt');
    });

    afterEach(() => {
        fs.rmSync(tempDir, { recursive: true, force: true });
    });

    it('throws explicit Error when accounts.txt does not exist (zero fallback to local IP or env token)', () => {
        expect(() => createRotationStore({ accountsPath })).toThrow(/Accounts file not found|accounts\.txt/i);
    });

    it('throws explicit Error when accounts.txt is empty or only comments/whitespace', () => {
        fs.writeFileSync(accountsPath, '   \n# comment only\n\n', 'utf-8');

        expect(() => createRotationStore({ accountsPath })).toThrow(/empty/i);
    });

    it('throws explicit fail-fast Error on malformed account lines', () => {
        fs.writeFileSync(accountsPath, '10.0.0.1:8080|\n', 'utf-8');
        expect(() => createRotationStore({ accountsPath })).toThrow(/token.*non-empty/i);

        fs.writeFileSync(accountsPath, '10.0.0.1:8080|tok|extra\n', 'utf-8');
        expect(() => createRotationStore({ accountsPath })).toThrow(/at most one "\|" separator/i);
    });

    it('parses supported proxy line formats accurately', () => {
        expect(parseProxyLine('192.168.1.10:8080:user1:pass1')).toBe('http://user1:pass1@192.168.1.10:8080');
        expect(parseProxyLine('192.168.1.10:8080')).toBe('http://192.168.1.10:8080');
        expect(parseProxyLine('http://u:p@proxy.local:3128')).toBe('http://u:p@proxy.local:3128');
        expect(parseProxyLine('https://proxy.local:8443')).toBe('https://proxy.local:8443');
    });

    it('parses paired <proxy>|<token> and direct (<token> or |<token>) lines cleanly', () => {
        expect(parseAccountLine('10.0.0.1:8000:u1:p1|token-A')).toEqual({
            proxyUrl: 'http://u1:p1@10.0.0.1:8000',
            token: 'token-A'
        });
        expect(parseAccountLine(' https://proxy.local:8443 | token-B ')).toEqual({
            proxyUrl: 'https://proxy.local:8443',
            token: 'token-B'
        });
        expect(parseAccountLine('direct-jwt-token')).toEqual({
            proxyUrl: null,
            token: 'direct-jwt-token'
        });
        expect(parseAccountLine('|direct-jwt-token-2')).toEqual({
            proxyUrl: null,
            token: 'direct-jwt-token-2'
        });
        expect(maskProxyUrl(null)).toBe('direct');
    });

    it('rotates paired accounts strictly in Round-Robin order without exposing legacy methods', () => {
        fs.writeFileSync(
            accountsPath,
            [
                '# Paired Dropi accounts',
                '10.0.0.1:8000:u1:p1|token-A',
                '',
                'http://10.0.0.2:8000|token-B',
                '10.0.0.3:8000|token-C'
            ].join('\n'),
            'utf-8'
        );

        const store = createRotationStore({ accountsPath });

        expect(store.getAccountCount()).toBe(3);
        expect(store.getRandomProxy).toBeUndefined();
        expect(store.getSequentialToken).toBeUndefined();
        expect(store.getProxyCount).toBeUndefined();
        expect(store.getTokenCount).toBeUndefined();

        expect(store.getNextAccount()).toEqual({
            proxyUrl: 'http://u1:p1@10.0.0.1:8000',
            token: 'token-A'
        });
        expect(store.getNextAccount()).toEqual({
            proxyUrl: 'http://10.0.0.2:8000',
            token: 'token-B'
        });
        expect(store.getNextAccount()).toEqual({
            proxyUrl: 'http://10.0.0.3:8000',
            token: 'token-C'
        });
        expect(store.getNextAccount()).toEqual({
            proxyUrl: 'http://u1:p1@10.0.0.1:8000',
            token: 'token-A'
        });
    });

    it('obfuscates tokens and masks proxy credentials without exposing secrets', () => {
        const longJwt = `${'a'.repeat(86)}${'MIDDLE_FRAGMENT_ONLY_1234567890_ABCDEFGHIJKLMN'}${'z'.repeat(30)}`;
        const maskedLong = obfuscateToken(longJwt);
        expect(maskedLong).toContain('...');
        expect(maskedLong).not.toBe(longJwt);
        expect(maskedLong).not.toContain('a'.repeat(86));

        const shortToken = 'super-secret-short-token';
        const maskedShort = obfuscateToken(shortToken);
        expect(maskedShort).not.toBe(shortToken);
        expect(maskedShort).not.toContain('super-secret');

        expect(maskProxyUrl('http://user1:pass1@10.0.0.1:8080')).toBe('http://***:***@10.0.0.1:8080');
    });
});

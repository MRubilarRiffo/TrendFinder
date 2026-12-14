import { describe, it, expect } from 'vitest';
import { ValidationError } from '@trendfinder/core/domain/errors/ValidationError.js';
import { encodeCursor, decodeCursor, buildPaginationCursors } from '../../src/pagination/cursorPagination.js';

describe('cursorPagination', () => {
    it('encodes and decodes cursor payloads round-trip', () => {
        const token = encodeCursor({ value: 45000.5, id: 12, dir: 'next' });
        expect(typeof token).toBe('string');
        expect(decodeCursor(token)).toEqual({ value: 45000.5, id: 12, dir: 'next' });
    });

    it('returns null when cursor is null, undefined, or empty', () => {
        expect(decodeCursor(null)).toBeNull();
        expect(decodeCursor(undefined)).toBeNull();
        expect(decodeCursor('')).toBeNull();
    });

    it('throws ValidationError (400) for malformed or invalid cursors', () => {
        expect(() => decodeCursor('not-valid-json!')).toThrow(ValidationError);
        const missingFields = Buffer.from(JSON.stringify({ value: 10 })).toString('base64');
        expect(() => decodeCursor(missingFields)).toThrow(ValidationError);

        const badId = Buffer.from(JSON.stringify({ value: 10, id: -1, dir: 'next' })).toString('base64');
        expect(() => decodeCursor(badId)).toThrow(ValidationError);

        const badDir = Buffer.from(JSON.stringify({ value: 10, id: 1, dir: 'sideways' })).toString('base64');
        expect(() => decodeCursor(badDir)).toThrow(ValidationError);

        const emptyStringVal = encodeCursor({ value: '', id: 1, dir: 'next' });
        expect(() => decodeCursor(emptyStringVal)).toThrow(ValidationError);

        const stringValWhenDisallowed = encodeCursor({ value: 'Depiladora', id: 1, dir: 'next' });
        expect(() => decodeCursor(stringValWhenDisallowed)).toThrow(ValidationError);
    });

    it('supports bounded string values (1..255 chars) only when allowStringValue is true', () => {
        const token = encodeCursor({ value: 'Depiladora Láser', id: 7, dir: 'next' });
        expect(() => decodeCursor(token)).toThrow(ValidationError);
        expect(decodeCursor(token, { allowStringValue: true })).toEqual({
            value: 'Depiladora Láser',
            id: 7,
            dir: 'next'
        });

        const numericNameToken = encodeCursor({ value: '12345', id: 9, dir: 'prev' });
        expect(decodeCursor(numericNameToken, { allowStringValue: true })).toEqual({
            value: '12345',
            id: 9,
            dir: 'prev'
        });

        const emptyToken = encodeCursor({ value: '', id: 7, dir: 'next' });
        expect(() => decodeCursor(emptyToken, { allowStringValue: true })).toThrow(ValidationError);

        const tooLongToken = encodeCursor({ value: 'x'.repeat(256), id: 7, dir: 'next' });
        expect(() => decodeCursor(tooLongToken, { allowStringValue: true })).toThrow(ValidationError);
    });

    it('builds cursors for string orderColumn without clobbering strings to 0', () => {
        const rows = [
            { id: 10, name: '100 Accesorios Pro' },
            { id: 20, name: 'Audífonos Bluetooth' }
        ];

        const { prevCursor, nextCursor } = buildPaginationCursors({
            results: rows,
            orderColumn: 'name',
            hasMore: true,
            isPrev: false,
            currentCursor: 'active-cursor'
        });

        expect(decodeCursor(prevCursor, { allowStringValue: true })).toEqual({
            value: '100 Accesorios Pro',
            id: 10,
            dir: 'prev'
        });
        expect(decodeCursor(nextCursor, { allowStringValue: true })).toEqual({
            value: 'Audífonos Bluetooth',
            id: 20,
            dir: 'next'
        });
    });

    it('builds nextCursor and prevCursor from @trendfinder/core rows', () => {
        const rows = [
            { id: 1, metrics: { totalProfit: 1000 } },
            { id: 2, metrics: { totalProfit: 800 } }
        ];

        const firstPage = buildPaginationCursors({
            results: rows,
            orderColumn: 'totalProfit',
            hasMore: true,
            isPrev: false,
            currentCursor: null
        });
        expect(firstPage.prevCursor).toBeNull();
        expect(decodeCursor(firstPage.nextCursor)).toEqual({ value: 800, id: 2, dir: 'next' });

        const middlePage = buildPaginationCursors({
            results: rows,
            orderColumn: 'totalProfit',
            hasMore: true,
            isPrev: false,
            currentCursor: 'some-cursor'
        });
        expect(decodeCursor(middlePage.prevCursor)).toEqual({ value: 1000, id: 1, dir: 'prev' });
        expect(decodeCursor(middlePage.nextCursor)).toEqual({ value: 800, id: 2, dir: 'next' });

        const backToFirst = buildPaginationCursors({
            results: rows,
            orderColumn: 'totalProfit',
            hasMore: false,
            isPrev: true,
            currentCursor: 'some-prev-cursor'
        });
        expect(backToFirst.prevCursor).toBeNull();
        expect(decodeCursor(backToFirst.nextCursor)).toEqual({ value: 800, id: 2, dir: 'next' });
    });

    it('returns null cursors when results are empty', () => {
        expect(buildPaginationCursors({ results: [] })).toEqual({
            prevCursor: null,
            nextCursor: null
        });
    });
});

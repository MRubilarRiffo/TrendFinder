import { describe, it, expect } from 'vitest';
import {
    MAX_PG_INT,
    validateDecodedCursor,
    validatePositiveInteger
} from '../../src/domain/useCases/shared/validators.js';
import { ValidationError } from '../../src/domain/errors/ValidationError.js';

describe('validators.validatePositiveInteger (Unit)', () => {
    it('accepts positive integers within PostgreSQL int4 bounds (1..2147483647)', () => {
        expect(MAX_PG_INT).toBe(2147483647);
        expect(validatePositiveInteger(1, 'sellerId')).toBe(1);
        expect(validatePositiveInteger('42', 'sellerId')).toBe(42);
        expect(validatePositiveInteger(MAX_PG_INT, 'sellerId')).toBe(2147483647);
        expect(validatePositiveInteger('2147483647', 'sellerId')).toBe(2147483647);
    });

    it('rejects whitespace, decimals, scientific notation, non-positive values, and values above int4 max', () => {
        const invalidValues = [
            null,
            undefined,
            '',
            '   ',
            ' 5',
            '5 ',
            '1.0',
            '1.5',
            1.5,
            '1e2',
            '1E3',
            '+5',
            '-1',
            0,
            '0',
            true,
            false,
            {},
            [],
            NaN,
            Infinity,
            MAX_PG_INT + 1,
            '2147483648'
        ];

        for (const value of invalidValues) {
            expect(
                () => validatePositiveInteger(value, 'sellerId'),
                `Expected ${String(value)} to fail`
            ).toThrow(ValidationError);
        }
    });
});

describe('validators.validateDecodedCursor (Unit)', () => {
    it('returns null for null or undefined cursor', () => {
        expect(validateDecodedCursor(null)).toBeNull();
        expect(validateDecodedCursor(undefined)).toBeNull();
    });

    it('validates numeric cursors strictly by default (allowStringValue=false)', () => {
        expect(validateDecodedCursor({ value: '42.5', id: '7', dir: 'next' })).toEqual({
            value: 42.5,
            id: 7,
            dir: 'next'
        });
        expect(validateDecodedCursor({ value: 0, id: 1, dir: 'prev' })).toEqual({
            value: 0,
            id: 1,
            dir: 'prev'
        });

        expect(() => validateDecodedCursor({ value: 'Proveedor', id: 1, dir: 'next' })).toThrow(
            ValidationError
        );
        expect(() => validateDecodedCursor({ value: Infinity, id: 1, dir: 'next' })).toThrow(ValidationError);
        expect(() => validateDecodedCursor({ value: '', id: 1, dir: 'next' })).toThrow(ValidationError);
        expect(() => validateDecodedCursor({ value: 10, id: 0, dir: 'next' })).toThrow(ValidationError);
        expect(() => validateDecodedCursor({ value: 10, id: 1, dir: 'up' })).toThrow(ValidationError);
    });

    it('accepts bounded strings (1..255 chars) when allowStringValue=true while still rejecting invalid inputs', () => {
        expect(
            validateDecodedCursor(
                { value: 'Distribuidora Andes', id: 15, dir: 'next' },
                { allowStringValue: true }
            )
        ).toEqual({
            value: 'Distribuidora Andes',
            id: 15,
            dir: 'next'
        });

        expect(
            validateDecodedCursor({ value: 'a'.repeat(255), id: 2, dir: 'prev' }, { allowStringValue: true })
        ).toEqual({
            value: 'a'.repeat(255),
            id: 2,
            dir: 'prev'
        });

        expect(() =>
            validateDecodedCursor({ value: 'a'.repeat(256), id: 2, dir: 'next' }, { allowStringValue: true })
        ).toThrow(ValidationError);
        expect(() =>
            validateDecodedCursor({ value: '', id: 2, dir: 'next' }, { allowStringValue: true })
        ).toThrow(ValidationError);
        expect(() =>
            validateDecodedCursor({ value: null, id: 2, dir: 'next' }, { allowStringValue: true })
        ).toThrow(ValidationError);
    });
});

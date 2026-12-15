import { describe, it, expect } from 'vitest';
import { ValidationError } from '@trendfinder/core/domain/errors/ValidationError.js';
import {
    normalizeCountry,
    validateCountry,
    validatePositiveInt,
    validateOptionalPositiveInt,
    validateLimit,
    validateDateRange,
    validateSearchTerm,
    validateOptionalSearchTerm,
    validateOptionalBadge,
    parsePeriodQuery,
    validateSortKey,
    validateFinancialParams
} from '../../src/validators/queryValidators.js';

describe('queryValidators', () => {
    describe('normalizeCountry & validateCountry', () => {
        it('normalizes supported countries case-insensitively and with/without accents', () => {
            expect(normalizeCountry('colombia')).toBe('Colombia');
            expect(normalizeCountry('  MEXICO ')).toBe('México');
            expect(normalizeCountry('méxico')).toBe('México');
            expect(normalizeCountry('panama')).toBe('Panamá');
            expect(normalizeCountry('peru')).toBe('Perú');
            expect(normalizeCountry('espana')).toBe('España');
            expect(normalizeCountry('Chile')).toBe('Chile');
            expect(normalizeCountry('Ecuador')).toBe('Ecuador');
        });

        it('returns null for empty or unknown countries in normalizeCountry', () => {
            expect(normalizeCountry('')).toBeNull();
            expect(normalizeCountry(null)).toBeNull();
            expect(normalizeCountry('Argentina')).toBeNull();
        });

        it('validateCountry returns null when omitted and throws ValidationError for unsupported country', () => {
            expect(validateCountry(undefined)).toBeNull();
            expect(validateCountry('')).toBeNull();
            expect(validateCountry('colombia')).toBe('Colombia');
            expect(() => validateCountry('Brasil')).toThrow(ValidationError);
        });
    });

    describe('validatePositiveInt', () => {
        it('parses valid positive integer strings and numbers up to PostgreSQL int4 max', () => {
            expect(validatePositiveInt('1', 'id')).toBe(1);
            expect(validatePositiveInt(42, 'id')).toBe(42);
            expect(validatePositiveInt(' 15 ', 'page')).toBe(15);
            expect(validatePositiveInt('2147483647', 'id')).toBe(2147483647);
        });

        it('throws ValidationError on zero, negative, float, empty, non-numeric, or > max strings', () => {
            expect(() => validatePositiveInt('0', 'id')).toThrow(ValidationError);
            expect(() => validatePositiveInt('-3', 'id')).toThrow(ValidationError);
            expect(() => validatePositiveInt('3.14', 'id')).toThrow(ValidationError);
            expect(() => validatePositiveInt('12abc', 'id')).toThrow(ValidationError);
            expect(() => validatePositiveInt('1e2', 'id')).toThrow(ValidationError);
            expect(() => validatePositiveInt('', 'id')).toThrow(ValidationError);
            expect(() => validatePositiveInt('   ', 'id')).toThrow(ValidationError);
            expect(() => validatePositiveInt(null, 'id')).toThrow(ValidationError);
            expect(() => validatePositiveInt('2147483648', 'id')).toThrow(ValidationError);
            expect(() => validatePositiveInt(101, 'id', { max: 100 })).toThrow(ValidationError);
        });
    });

    describe('validateOptionalPositiveInt', () => {
        it('returns null ONLY when undefined, null, or empty string and parses valid positive integers', () => {
            expect(validateOptionalPositiveInt(undefined, 'sellerId')).toBeNull();
            expect(validateOptionalPositiveInt(null, 'sellerId')).toBeNull();
            expect(validateOptionalPositiveInt('', 'sellerId')).toBeNull();
            expect(validateOptionalPositiveInt('1', 'sellerId')).toBe(1);
            expect(validateOptionalPositiveInt(42, 'sellerId')).toBe(42);
            expect(validateOptionalPositiveInt('2147483647', 'sellerId')).toBe(2147483647);
        });

        it('throws ValidationError on whitespace-only, zero, negative, non-integer, or > int4 max', () => {
            expect(() => validateOptionalPositiveInt('   ', 'sellerId')).toThrow(ValidationError);
            expect(() => validateOptionalPositiveInt('0', 'sellerId')).toThrow(ValidationError);
            expect(() => validateOptionalPositiveInt('-1', 'sellerId')).toThrow(ValidationError);
            expect(() => validateOptionalPositiveInt('3.14', 'sellerId')).toThrow(ValidationError);
            expect(() => validateOptionalPositiveInt('1e2', 'sellerId')).toThrow(ValidationError);
            expect(() => validateOptionalPositiveInt('abc', 'sellerId')).toThrow(ValidationError);
            expect(() => validateOptionalPositiveInt('2147483648', 'sellerId')).toThrow(ValidationError);
        });
    });

    describe('validateLimit', () => {
        it('uses fallback when omitted and clamps positive integers to max', () => {
            expect(validateLimit(undefined)).toBe(10);
            expect(validateLimit('')).toBe(10);
            expect(validateLimit('5')).toBe(5);
            expect(validateLimit('100')).toBe(50);
        });

        it('throws ValidationError when provided a non-positive-int limit', () => {
            expect(() => validateLimit('0')).toThrow(ValidationError);
            expect(() => validateLimit('-1')).toThrow(ValidationError);
            expect(() => validateLimit('abc')).toThrow(ValidationError);
        });
    });

    describe('validateDateRange', () => {
        it('accepts valid ISO date ranges and omitted dates when not required', () => {
            expect(() => validateDateRange(undefined, undefined)).not.toThrow();
            expect(() => validateDateRange('2026-06-01', '2026-06-15')).not.toThrow();
            expect(() => validateDateRange('2026-06-01', '2026-06-01')).not.toThrow();
        });

        it('rejects malformed dates, calendar overflows, inverted ranges, and partial custom ranges when requireBoth=true', () => {
            expect(() => validateDateRange('2026-13-01', '2026-13-02')).toThrow(ValidationError);
            expect(() => validateDateRange('2026-02-30', '2026-03-02')).toThrow(ValidationError);
            expect(() => validateDateRange('01-06-2026', '02-06-2026')).toThrow(ValidationError);
            expect(() => validateDateRange('2026-06-10', '2026-06-01')).toThrow(ValidationError);
            expect(() => validateDateRange('2026-06-01', undefined, { requireBoth: true })).toThrow(
                ValidationError
            );
            expect(() => validateDateRange(undefined, '2026-06-10', { requireBoth: true })).toThrow(
                ValidationError
            );
        });
    });

    describe('validateSearchTerm', () => {
        it('trims valid search terms', () => {
            expect(validateSearchTerm('  reloj smart  ')).toBe('reloj smart');
        });

        it('rejects missing, too-short, wildcard-only, or overly long terms', () => {
            expect(() => validateSearchTerm(undefined)).toThrow(ValidationError);
            expect(() => validateSearchTerm('   ')).toThrow(ValidationError);
            expect(() => validateSearchTerm('a')).toThrow(ValidationError);
            expect(() => validateSearchTerm('%_%_a')).toThrow(ValidationError);
            expect(() => validateSearchTerm('x'.repeat(101))).toThrow(ValidationError);
        });
    });

    describe('validateOptionalSearchTerm', () => {
        it('returns null when omitted or empty and trims valid terms', () => {
            expect(validateOptionalSearchTerm(undefined)).toBeNull();
            expect(validateOptionalSearchTerm(null)).toBeNull();
            expect(validateOptionalSearchTerm('')).toBeNull();
            expect(validateOptionalSearchTerm('  glopi  ')).toBe('glopi');
        });

        it('throws ValidationError when provided term is too short or invalid', () => {
            expect(() => validateOptionalSearchTerm('a')).toThrow(ValidationError);
            expect(() => validateOptionalSearchTerm('   ')).toThrow(ValidationError);
            expect(() => validateOptionalSearchTerm('%_%_')).toThrow(ValidationError);
            expect(() => validateOptionalSearchTerm('x'.repeat(101))).toThrow(ValidationError);
        });
    });

    describe('validateOptionalBadge', () => {
        it('returns null when omitted or empty and trims valid badges', () => {
            expect(validateOptionalBadge(undefined)).toBeNull();
            expect(validateOptionalBadge(null)).toBeNull();
            expect(validateOptionalBadge('')).toBeNull();
            expect(validateOptionalBadge('  PREMIUM  ')).toBe('PREMIUM');
            expect(validateOptionalBadge('Verificado_CL-1')).toBe('Verificado_CL-1');
        });

        it('throws ValidationError for invalid characters, whitespace-only, non-string, or overly long badges', () => {
            expect(() => validateOptionalBadge('   ')).toThrow(ValidationError);
            expect(() => validateOptionalBadge(123)).toThrow(ValidationError);
            expect(() => validateOptionalBadge('PREMIUM%')).toThrow(ValidationError);
            expect(() => validateOptionalBadge('BADGE;DROP')).toThrow(ValidationError);
            expect(() => validateOptionalBadge('x'.repeat(51))).toThrow(ValidationError);
        });
    });

    describe('parsePeriodQuery', () => {
        it('parses default days, allowed days, and custom startDate/endDate ranges', () => {
            expect(parsePeriodQuery({})).toEqual({
                days: 7,
                startDate: undefined,
                endDate: undefined
            });
            expect(parsePeriodQuery({ days: '30' })).toEqual({
                days: 30,
                startDate: undefined,
                endDate: undefined
            });
            expect(parsePeriodQuery({ startDate: '2026-06-01', endDate: '2026-06-15' })).toEqual({
                days: undefined,
                startDate: '2026-06-01',
                endDate: '2026-06-15'
            });
        });

        it('throws ValidationError for disallowed days or incomplete/invalid custom ranges', () => {
            expect(() => parsePeriodQuery({ days: '14' })).toThrow(ValidationError);
            expect(() => parsePeriodQuery({ days: 'abc' })).toThrow(ValidationError);
            expect(() => parsePeriodQuery({ startDate: '2026-06-01' })).toThrow(ValidationError);
            expect(() => parsePeriodQuery({ endDate: '2026-06-15' })).toThrow(ValidationError);
            expect(() => parsePeriodQuery({ startDate: '2026-06-15', endDate: '2026-06-01' })).toThrow(
                ValidationError
            );
        });
    });

    describe('validateSortKey', () => {
        const allowed = ['profit', 'sales', 'revenue'];

        it('returns default when omitted and accepts allowed keys', () => {
            expect(validateSortKey(undefined, allowed, 'profit')).toBe('profit');
            expect(validateSortKey('sales', allowed, 'profit')).toBe('sales');
        });

        it('throws ValidationError for unsupported sort keys', () => {
            expect(() => validateSortKey('unknown', allowed, 'profit')).toThrow(ValidationError);
        });
    });

    describe('validateFinancialParams', () => {
        it('returns canonical defaults when omitted or empty and ignores legacy aliases', () => {
            const defaults = validateFinancialParams();
            expect(defaults).toEqual({
                shippingCostPrepaid: 5000,
                cpaPrepaid: 8000,
                desiredProfitPrepaid: 8000,
                commissionPctPrepaid: 0.06,
                shippingCostCod: 8000,
                cpaCod: 4000,
                desiredProfitCod: 8000,
                deliveryRatePctCod: 0.7,
                failedShippingCostCod: 8000
            });

            const withLegacy = validateFinancialParams({
                cpa: '1234',
                desiredProfit: '9999',
                commissionPct: '0.1',
                deliveryRatePct: '0.8',
                failedShippingCost: '1500',
                shippingCostPrepaid: ''
            });
            expect(withLegacy).toEqual(defaults);
        });

        it('parses valid overrides for the 9 canonical financial keys', () => {
            const parsed = validateFinancialParams({
                shippingCostPrepaid: '6000',
                cpaPrepaid: '9500',
                desiredProfitPrepaid: '10000',
                commissionPctPrepaid: '0.08',
                shippingCostCod: '9000',
                cpaCod: '5500',
                desiredProfitCod: '12000',
                deliveryRatePctCod: '0.85',
                failedShippingCostCod: '9500'
            });

            expect(parsed).toEqual({
                shippingCostPrepaid: 6000,
                cpaPrepaid: 9500,
                desiredProfitPrepaid: 10000,
                commissionPctPrepaid: 0.08,
                shippingCostCod: 9000,
                cpaCod: 5500,
                desiredProfitCod: 12000,
                deliveryRatePctCod: 0.85,
                failedShippingCostCod: 9500
            });
        });

        it('throws ValidationError on non-numeric values, trailing chars, negatives, or out-of-bounds rates', () => {
            expect(() => validateFinancialParams({ shippingCostPrepaid: 'abc' })).toThrow(ValidationError);
            expect(() => validateFinancialParams({ cpaCod: '12abc' })).toThrow(ValidationError);
            expect(() => validateFinancialParams({ desiredProfitPrepaid: '-1' })).toThrow(ValidationError);
            expect(() => validateFinancialParams({ commissionPctPrepaid: '1' })).toThrow(ValidationError);
            expect(() => validateFinancialParams({ commissionPctPrepaid: '1.2' })).toThrow(ValidationError);
            expect(() => validateFinancialParams({ deliveryRatePctCod: '0' })).toThrow(ValidationError);
            expect(() => validateFinancialParams({ deliveryRatePctCod: '1.1' })).toThrow(ValidationError);
        });
    });
});

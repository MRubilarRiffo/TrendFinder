import { describe, it, expect } from 'vitest';
import { VALID_SALES_PERIODS, resolveSalesWindow } from '../../src/domain/useCases/shared/dateWindow.js';
import { ValidationError } from '../../src/domain/errors/ValidationError.js';

describe('dateWindow (Unit)', () => {
    it('exports standard periods [1, 7, 15, 30]', () => {
        expect(VALID_SALES_PERIODS).toEqual([1, 7, 15, 30]);
    });

    it('resolves relative UTC window for standard days', () => {
        const now = new Date('2026-06-10T15:30:00Z');
        const window = resolveSalesWindow({ days: 7, now });

        expect(window.periodDays).toBe(7);
        expect(window.startDate).toBeNull();
        expect(window.endDate).toBeNull();
        expect(window.start.toISOString()).toBe('2026-06-04T00:00:00.000Z');
        expect(window.end.toISOString()).toBe('2026-06-10T23:59:59.999Z');
        expect(window.midDate.getTime()).toBeGreaterThan(window.start.getTime());
        expect(window.midDate.getTime()).toBeLessThan(window.end.getTime());
    });

    it('resolves exact UTC custom range when both startDate and endDate are given', () => {
        const window = resolveSalesWindow({ startDate: '2026-06-01', endDate: '2026-06-05' });

        expect(window.periodDays).toBe(5);
        expect(window.startDate).toBe('2026-06-01');
        expect(window.endDate).toBe('2026-06-05');
        expect(window.start.toISOString()).toBe('2026-06-01T00:00:00.000Z');
        expect(window.end.toISOString()).toBe('2026-06-05T23:59:59.999Z');
    });

    it('throws ValidationError on partial custom range, inverted range, or unsupported period', () => {
        expect(() => resolveSalesWindow({ startDate: '2026-06-01' })).toThrow(ValidationError);
        expect(() => resolveSalesWindow({ endDate: '2026-06-05' })).toThrow(ValidationError);
        expect(() => resolveSalesWindow({ startDate: '2026-06-10', endDate: '2026-06-01' })).toThrow(
            ValidationError
        );
        expect(() => resolveSalesWindow({ days: 14 })).toThrow(ValidationError);
        expect(() => resolveSalesWindow({ days: null })).toThrow(ValidationError);
    });
});

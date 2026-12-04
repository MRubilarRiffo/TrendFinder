import { describe, it, expect } from 'vitest';
import { getFinancialDefaults } from '../../src/domain/useCases/getFinancialDefaults.js';
import { DEFAULT_FINANCIAL_PARAMS } from '../../src/domain/math/financialCalculations.js';

describe('getFinancialDefaults useCase (Unit)', () => {
    it('returns a fresh shallow copy of DEFAULT_FINANCIAL_PARAMS', () => {
        const defaults = getFinancialDefaults();
        expect(defaults).toEqual(DEFAULT_FINANCIAL_PARAMS);
        expect(defaults).not.toBe(DEFAULT_FINANCIAL_PARAMS);

        defaults.cpaCod = 999999;
        expect(getFinancialDefaults().cpaCod).toBe(DEFAULT_FINANCIAL_PARAMS.cpaCod);
    });
});

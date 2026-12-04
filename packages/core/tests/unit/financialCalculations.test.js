import { describe, it, expect } from 'vitest';
import {
    FINANCIAL_PARAM_KEYS,
    DEFAULT_FINANCIAL_PARAMS,
    parseFinancialParams,
    calculateSuggestedPrices,
    getHighTicketThreshold
} from '../../src/domain/math/financialCalculations.js';
import { ValidationError } from '../../src/domain/errors/ValidationError.js';

describe('Financial Calculations', () => {
    it('exports canonical FINANCIAL_PARAM_KEYS and frozen DEFAULT_FINANCIAL_PARAMS', () => {
        expect(FINANCIAL_PARAM_KEYS).toEqual([
            'shippingCostPrepaid',
            'cpaPrepaid',
            'desiredProfitPrepaid',
            'commissionPctPrepaid',
            'shippingCostCod',
            'cpaCod',
            'desiredProfitCod',
            'deliveryRatePctCod',
            'failedShippingCostCod'
        ]);
        expect(Object.isFrozen(DEFAULT_FINANCIAL_PARAMS)).toBe(true);
        expect(DEFAULT_FINANCIAL_PARAMS).toEqual({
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
    });

    it('uses defaults for omitted, undefined, null, or empty-string params and ignores legacy aliases', () => {
        expect(parseFinancialParams()).toEqual(DEFAULT_FINANCIAL_PARAMS);
        expect(parseFinancialParams({})).toEqual(DEFAULT_FINANCIAL_PARAMS);
        expect(
            parseFinancialParams({
                shippingCostPrepaid: undefined,
                cpaPrepaid: null,
                desiredProfitPrepaid: '',
                cpa: 99999,
                desiredProfit: 99999,
                commissionPct: 0.25,
                deliveryRatePct: 0.9,
                failedShippingCost: 99999
            })
        ).toEqual(DEFAULT_FINANCIAL_PARAMS);
    });

    it('parses valid canonical numeric strings and numbers strictly', () => {
        const parsed = parseFinancialParams({
            shippingCostPrepaid: '0',
            cpaPrepaid: '6500',
            desiredProfitPrepaid: 10000,
            commissionPctPrepaid: '0.1',
            shippingCostCod: 9000,
            cpaCod: '5000',
            desiredProfitCod: '12000',
            deliveryRatePctCod: 1,
            failedShippingCostCod: 0
        });

        expect(parsed).toEqual({
            shippingCostPrepaid: 0,
            cpaPrepaid: 6500,
            desiredProfitPrepaid: 10000,
            commissionPctPrepaid: 0.1,
            shippingCostCod: 9000,
            cpaCod: 5000,
            desiredProfitCod: 12000,
            deliveryRatePctCod: 1,
            failedShippingCostCod: 0
        });
    });

    it('throws ValidationError for invalid, trailing-char, non-finite, negative, or out-of-bounds params', () => {
        const invalidCases = [
            { shippingCostPrepaid: 'abc' },
            { shippingCostPrepaid: '12abc' },
            { shippingCostPrepaid: '   ' },
            { cpaPrepaid: NaN },
            { cpaPrepaid: Infinity },
            { cpaCod: 'Infinity' },
            { desiredProfitCod: -1 },
            { failedShippingCostCod: '-500' },
            { shippingCostPrepaid: true },
            { cpaPrepaid: [100] },
            { commissionPctPrepaid: 1 },
            { commissionPctPrepaid: '1.2' },
            { commissionPctPrepaid: -0.01 },
            { deliveryRatePctCod: 0 },
            { deliveryRatePctCod: '0' },
            { deliveryRatePctCod: -0.5 },
            { deliveryRatePctCod: 1.01 },
            'not-an-object',
            []
        ];

        for (const badInput of invalidCases) {
            expect(() => parseFinancialParams(badInput)).toThrow(ValidationError);
        }
    });

    it('calculates prepaid and COD suggested prices with exact net profits', () => {
        const result = calculateSuggestedPrices(10000);
        expect(result.prepaid.suggestedPrice).toBe(32978.72);
        expect(result.prepaid.commissionAmount).toBe(1978.72);
        expect(result.prepaid.netProfit).toBe(8000);

        expect(result.cod.suggestedPrice).toBe(38571.43);
        expect(result.cod.deliveredProfit).toBe(16571.43);
        expect(result.cod.weightedProfit).toBe(8000);
    });

    it('recalculates prepaid and COD prices with custom financial parameters', () => {
        const result = calculateSuggestedPrices(10000, {
            cpaCod: 6000,
            deliveryRatePctCod: 0.8,
            desiredProfitCod: 10000
        });
        expect(result.cod.weightedProfit).toBe(10000);
        expect(result.cod.suggestedPrice).not.toBe(38571.43);
    });

    it('modifies each of the 9 canonical parameters individually with exact model isolation', () => {
        const baselinePrepaid = { suggestedPrice: 32978.72, commissionAmount: 1978.72, netProfit: 8000 };
        const baselineCod = { suggestedPrice: 38571.43, deliveredProfit: 16571.43, weightedProfit: 8000 };

        const cases = [
            {
                param: { shippingCostPrepaid: 7000 },
                prepaid: { suggestedPrice: 35106.38, commissionAmount: 2106.38, netProfit: 8000 },
                cod: baselineCod
            },
            {
                param: { cpaPrepaid: 10000 },
                prepaid: { suggestedPrice: 35106.38, commissionAmount: 2106.38, netProfit: 8000 },
                cod: baselineCod
            },
            {
                param: { desiredProfitPrepaid: 12000 },
                prepaid: { suggestedPrice: 37234.04, commissionAmount: 2234.04, netProfit: 12000 },
                cod: baselineCod
            },
            {
                param: { commissionPctPrepaid: 0.1 },
                prepaid: { suggestedPrice: 34444.44, commissionAmount: 3444.44, netProfit: 8000 },
                cod: baselineCod
            },
            {
                param: { shippingCostCod: 10000 },
                prepaid: baselinePrepaid,
                cod: { suggestedPrice: 40571.43, deliveredProfit: 16571.43, weightedProfit: 8000 }
            },
            {
                param: { cpaCod: 6000 },
                prepaid: baselinePrepaid,
                cod: { suggestedPrice: 41428.57, deliveredProfit: 17428.57, weightedProfit: 8000 }
            },
            {
                param: { desiredProfitCod: 12000 },
                prepaid: baselinePrepaid,
                cod: { suggestedPrice: 44285.71, deliveredProfit: 22285.71, weightedProfit: 12000 }
            },
            {
                param: { deliveryRatePctCod: 0.8 },
                prepaid: baselinePrepaid,
                cod: { suggestedPrice: 35000, deliveredProfit: 13000, weightedProfit: 8000 }
            },
            {
                param: { failedShippingCostCod: 12000 },
                prepaid: baselinePrepaid,
                cod: { suggestedPrice: 40285.71, deliveredProfit: 18285.71, weightedProfit: 8000 }
            }
        ];

        for (const testCase of cases) {
            const result = calculateSuggestedPrices(10000, testCase.param);
            expect(result.prepaid).toEqual(testCase.prepaid);
            expect(result.cod).toEqual(testCase.cod);
        }
    });

    it('returns correct high-ticket thresholds per country', () => {
        expect(getHighTicketThreshold('Colombia')).toBe(100000);
        expect(getHighTicketThreshold('Chile')).toBe(20000);
        expect(getHighTicketThreshold('México')).toBe(800);
        expect(getHighTicketThreshold('Perú')).toBe(150);
        expect(getHighTicketThreshold('Panamá')).toBe(40);
        expect(getHighTicketThreshold('Ecuador')).toBe(40);
        expect(getHighTicketThreshold('España')).toBe(40);
        expect(getHighTicketThreshold('')).toBe(15000);
    });
});

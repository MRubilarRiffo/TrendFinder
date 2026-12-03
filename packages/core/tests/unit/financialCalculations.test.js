import { describe, it, expect } from 'vitest';
import {
    DEFAULT_FINANCIAL_PARAMS,
    parseFinancialParams,
    calculateSuggestedPrices,
    getHighTicketThreshold
} from '../../src/domain/math/financialCalculations.js';

describe('Financial Calculations', () => {
    it('has exact production default parameters', () => {
        expect(DEFAULT_FINANCIAL_PARAMS).toEqual({
            shippingCostPrepaid: 5000,
            cpaPrepaid: 8000,
            desiredProfitPrepaid: 8000,
            commissionPctPrepaid: 0.06,
            shippingCostCod: 8000,
            cpaCod: 4000,
            desiredProfitCod: 8000,
            deliveryRatePctCod: 0.70,
            failedShippingCostCod: 8000
        });
    });

    it('parses fallback and generic parameters cleanly', () => {
        expect(parseFinancialParams({})).toEqual(DEFAULT_FINANCIAL_PARAMS);
        expect(parseFinancialParams({ shippingCostPrepaid: 'abc' }).shippingCostPrepaid).toBe(5000);
        const generic = parseFinancialParams({ cpa: 6000, desiredProfit: 10000 });
        expect(generic.cpaPrepaid).toBe(6000);
        expect(generic.cpaCod).toBe(6000);
        expect(generic.desiredProfitPrepaid).toBe(10000);
        expect(generic.desiredProfitCod).toBe(10000);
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

    it('handles zero deliveryRatePctCod without division by zero', () => {
        const result = calculateSuggestedPrices(10000, { deliveryRatePctCod: 0 });
        expect(Number.isFinite(result.cod.suggestedPrice)).toBe(true);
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

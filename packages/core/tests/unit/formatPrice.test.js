import { describe, it, expect } from 'vitest';
import { formatPrice } from '../../src/domain/math/formatPrice.js';

describe('Format Price', () => {
    it('formats COP and CLP with 0 decimals', () => {
        const co = formatPrice(15000, 'Colombia');
        expect(co).toMatch(/15\.000/);
        expect(co).not.toMatch(/,00/);

        const cl = formatPrice(12990, 'Chile');
        expect(cl).toMatch(/12\.990/);
        expect(cl).not.toMatch(/,00/);
    });

    it('formats México and Panamá with 2 decimals', () => {
        expect(formatPrice(250.5, 'México')).toMatch(/250[.,]50/);
        expect(formatPrice(19.99, 'Panamá')).toMatch(/19[.,]99/);
    });

    it('handles numeric strings and invalid inputs safely', () => {
        expect(formatPrice('15000', 'Colombia')).toMatch(/15\.000/);
        expect(formatPrice('invalid', 'Colombia')).toBeUndefined();
        expect(formatPrice(null, 'Colombia')).toBeUndefined();
        expect(formatPrice(15000, '')).toBeUndefined();
    });
});

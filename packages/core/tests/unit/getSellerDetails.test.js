import { describe, it, expect, vi } from 'vitest';
import { getSellerDetails } from '../../src/domain/useCases/getSellerDetails.js';
import { NotFoundError } from '../../src/domain/errors/NotFoundError.js';
import { ValidationError } from '../../src/domain/errors/ValidationError.js';

describe('getSellerDetails useCase (Unit - In-Memory Repo)', () => {
    it('returns seller details with resolved period window', async () => {
        const seller = {
            id: 3,
            dropiId: 2563,
            country: 'Chile',
            name: 'Jesus',
            storeName: 'glopi.cl',
            badge: 'PREMIUM',
            planName: 'SUPPLIER PREMIUM',
            productCount: 8,
            totalStock: 210,
            totalUnitsSold: 42
        };
        const sellerRepository = {
            findSellerById: vi.fn(async () => seller)
        };

        const result = await getSellerDetails(
            { sellerId: '3', startDate: '2026-06-01', endDate: '2026-06-05' },
            { sellerRepository }
        );

        expect(sellerRepository.findSellerById).toHaveBeenCalledWith({
            sellerId: 3,
            startDate: new Date('2026-06-01T00:00:00.000Z'),
            endDate: new Date('2026-06-05T23:59:59.999Z')
        });
        expect(result).toEqual({
            seller,
            periodDays: 5,
            startDate: '2026-06-01',
            endDate: '2026-06-05'
        });
    });

    it('throws NotFoundError when seller does not exist', async () => {
        const sellerRepository = {
            findSellerById: vi.fn(async () => null)
        };

        await expect(getSellerDetails({ sellerId: 999 }, { sellerRepository })).rejects.toBeInstanceOf(
            NotFoundError
        );
    });

    it('throws ValidationError on invalid sellerId or invalid period', async () => {
        const sellerRepository = { findSellerById: vi.fn() };

        await expect(getSellerDetails({ sellerId: -1 }, { sellerRepository })).rejects.toBeInstanceOf(
            ValidationError
        );
        await expect(
            getSellerDetails({ sellerId: 1, days: 99 }, { sellerRepository })
        ).rejects.toBeInstanceOf(ValidationError);
        expect(sellerRepository.findSellerById).not.toHaveBeenCalled();
    });
});

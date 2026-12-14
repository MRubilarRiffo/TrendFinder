import { describe, it, expect, vi } from 'vitest';
import { getSellers, SELLER_SORT_KEYS } from '../../src/domain/useCases/getSellers.js';
import { ValidationError } from '../../src/domain/errors/ValidationError.js';

describe('getSellers useCase (Unit - In-Memory Repo)', () => {
    it('exports expected sort keys and delegates resolved window, filters, and cursor to sellerRepository', async () => {
        expect(SELLER_SORT_KEYS).toEqual(['sales_desc', 'products_desc', 'stock_desc', 'name_asc']);

        const now = new Date('2026-06-10T15:00:00Z');
        const sellerRepository = {
            findSellers: vi.fn(async () => ({
                sellers: [
                    {
                        id: 1,
                        dropiId: 2563,
                        country: 'Chile',
                        name: 'Jesus',
                        storeName: 'glopi.cl',
                        badge: 'PREMIUM',
                        planName: 'SUPPLIER PREMIUM',
                        productCount: 12,
                        totalStock: 400,
                        totalUnitsSold: 85
                    }
                ],
                hasMore: true,
                isPrev: false
            }))
        };

        const result = await getSellers(
            {
                days: 7,
                country: 'Chile',
                badge: 'PREMIUM',
                searchTerm: 'glopi',
                sortBy: 'sales_desc',
                cursor: { value: 100, id: 5, dir: 'next' },
                limit: 100,
                now
            },
            { sellerRepository }
        );

        expect(sellerRepository.findSellers).toHaveBeenCalledTimes(1);
        const callArgs = sellerRepository.findSellers.mock.calls[0][0];
        expect(callArgs.country).toBe('Chile');
        expect(callArgs.badge).toBe('PREMIUM');
        expect(callArgs.searchTerm).toBe('glopi');
        expect(callArgs.sortBy).toBe('sales_desc');
        expect(callArgs.limit).toBe(50);
        expect(callArgs.cursor).toEqual({ value: 100, id: 5, dir: 'next' });
        expect(callArgs.startDate.toISOString()).toBe('2026-06-04T00:00:00.000Z');
        expect(callArgs.endDate.toISOString()).toBe('2026-06-10T23:59:59.999Z');

        expect(result).toEqual({
            periodDays: 7,
            startDate: null,
            endDate: null,
            orderColumn: 'totalUnitsSold',
            hasMore: true,
            isPrev: false,
            sellers: [
                {
                    id: 1,
                    dropiId: 2563,
                    country: 'Chile',
                    name: 'Jesus',
                    storeName: 'glopi.cl',
                    badge: 'PREMIUM',
                    planName: 'SUPPLIER PREMIUM',
                    productCount: 12,
                    totalStock: 400,
                    totalUnitsSold: 85
                }
            ]
        });
    });

    it('supports string cursor values when sortBy=name_asc and rejects string cursors for numeric sorts', async () => {
        const sellerRepository = {
            findSellers: vi.fn(async () => ({ sellers: [], hasMore: false, isPrev: false }))
        };

        const res = await getSellers(
            {
                days: 30,
                sortBy: 'name_asc',
                cursor: { value: 'Andes', id: 4, dir: 'next' }
            },
            { sellerRepository }
        );
        expect(res.orderColumn).toBe('name');
        expect(sellerRepository.findSellers.mock.calls[0][0].cursor).toEqual({
            value: 'Andes',
            id: 4,
            dir: 'next'
        });

        await expect(
            getSellers(
                {
                    days: 30,
                    sortBy: 'sales_desc',
                    cursor: { value: 'Andes', id: 4, dir: 'next' }
                },
                { sellerRepository }
            )
        ).rejects.toBeInstanceOf(ValidationError);
    });

    it('rejects invalid sortBy, invalid period, and invalid custom date range', async () => {
        const sellerRepository = { findSellers: vi.fn() };

        await expect(getSellers({ sortBy: 'unknown' }, { sellerRepository })).rejects.toBeInstanceOf(
            ValidationError
        );
        await expect(getSellers({ days: 14 }, { sellerRepository })).rejects.toBeInstanceOf(ValidationError);
        await expect(
            getSellers({ startDate: '2026-06-10', endDate: '2026-06-01' }, { sellerRepository })
        ).rejects.toBeInstanceOf(ValidationError);
        expect(sellerRepository.findSellers).not.toHaveBeenCalled();
    });
});

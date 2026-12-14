import { describe, it, expect, vi } from 'vitest';
import { getSellerProducts, SELLER_PRODUCT_SORT_KEYS } from '../../src/domain/useCases/getSellerProducts.js';
import { ValidationError } from '../../src/domain/errors/ValidationError.js';

describe('getSellerProducts useCase (Unit - In-Memory Repo)', () => {
    it('returns minimal product projection without financialBreakdown, dropiId, url, or addedAt', async () => {
        expect(SELLER_PRODUCT_SORT_KEYS).toEqual(['recent', 'stock_desc', 'price_asc', 'price_desc']);

        const sellerRepository = {
            findSellerProducts: vi.fn(async () => ({
                products: [
                    {
                        id: 14,
                        dropiId: 8814,
                        name: 'Lámpara Nocturna',
                        country: 'Chile',
                        image: 'lamp.jpg',
                        sale_price: '12990.00',
                        url: 'https://dropi.cl/8814',
                        createdAt: new Date('2026-06-01T00:00:00Z'),
                        Stock: { quantity: 45 },
                        Categories: [{ id: 2, name: 'Hogar' }]
                    }
                ],
                hasMore: false,
                isPrev: false
            }))
        };

        const result = await getSellerProducts(
            {
                sellerId: '7',
                sortBy: 'stock_desc',
                cursor: { value: 60, id: 10, dir: 'next' },
                limit: 80
            },
            { sellerRepository }
        );

        expect(sellerRepository.findSellerProducts).toHaveBeenCalledWith({
            sellerId: 7,
            sortBy: 'stock_desc',
            cursor: { value: 60, id: 10, dir: 'next' },
            limit: 50
        });
        expect(result).toEqual({
            sellerId: 7,
            orderColumn: 'stock',
            hasMore: false,
            isPrev: false,
            products: [
                {
                    id: 14,
                    name: 'Lámpara Nocturna',
                    country: 'Chile',
                    image: 'lamp.jpg',
                    rawPrice: 12990,
                    stock: 45,
                    categories: ['Hogar']
                }
            ]
        });
        expect(result.products[0].financialBreakdown).toBeUndefined();
        expect(result.products[0].dropiId).toBeUndefined();
        expect(result.products[0].url).toBeUndefined();
        expect(result.products[0].addedAt).toBeUndefined();
    });

    it('rejects invalid sellerId, invalid sortBy, and string cursors', async () => {
        const sellerRepository = { findSellerProducts: vi.fn() };

        await expect(getSellerProducts({ sellerId: 0 }, { sellerRepository })).rejects.toBeInstanceOf(
            ValidationError
        );
        await expect(
            getSellerProducts({ sellerId: 1, sortBy: 'name_asc' }, { sellerRepository })
        ).rejects.toBeInstanceOf(ValidationError);
        await expect(
            getSellerProducts(
                { sellerId: 1, cursor: { value: 'Lámpara', id: 1, dir: 'next' } },
                { sellerRepository }
            )
        ).rejects.toBeInstanceOf(ValidationError);
        expect(sellerRepository.findSellerProducts).not.toHaveBeenCalled();
    });
});

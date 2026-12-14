import { describe, it, expect, vi } from 'vitest';
import { getLatestProducts } from '../../src/domain/useCases/getLatestProducts.js';
import { searchProducts } from '../../src/domain/useCases/searchProducts.js';
import { ValidationError } from '../../src/domain/errors/ValidationError.js';

describe('Product Catalogue UseCases (Unit - In-Memory Repos)', () => {
    it('getLatestProducts returns minimal product DTO without financialBreakdown, dropiId, url, or addedAt', async () => {
        const productCatalogueRepository = {
            findLatestProducts: vi.fn(async () => [
                {
                    id: 1,
                    dropiId: 500,
                    name: 'Masajeador',
                    country: 'Colombia',
                    image: 'img.jpg',
                    sale_price: '20000.00',
                    url: 'https://dropi.co/500',
                    createdAt: new Date('2026-06-01T00:00:00Z'),
                    Stock: { quantity: 30 }
                }
            ])
        };

        const result = await getLatestProducts(
            { limit: 100, country: 'Colombia' },
            { productCatalogueRepository }
        );

        expect(productCatalogueRepository.findLatestProducts).toHaveBeenCalledWith({
            limit: 50,
            country: 'Colombia'
        });
        expect(result).toHaveLength(1);
        expect(result[0]).toEqual({
            id: 1,
            name: 'Masajeador',
            country: 'Colombia',
            image: 'img.jpg',
            rawPrice: 20000,
            stock: 30
        });
        expect(result[0].financialBreakdown).toBeUndefined();
        expect(result[0].dropiId).toBeUndefined();
        expect(result[0].url).toBeUndefined();
        expect(result[0].addedAt).toBeUndefined();
    });

    it('searchProducts validates financialParams, passes cursor pagination, and enriches minimal DTO with financialBreakdown', async () => {
        const productSearchRepository = {
            searchProducts: vi.fn(async () => ({
                products: [
                    {
                        id: 2,
                        dropiId: 600,
                        name: 'Cepillo Térmico',
                        country: 'Chile',
                        image: 'c.jpg',
                        sale_price: '10000.00',
                        url: 'https://dropi.cl/600',
                        createdAt: new Date('2026-06-01T00:00:00Z'),
                        Stock: { quantity: 12 }
                    }
                ],
                hasMore: true,
                isPrev: false
            }))
        };

        const res = await searchProducts(
            {
                searchTerm: '  Cepillo  ',
                country: 'Chile',
                limit: 10,
                cursor: { value: 20, id: 20, dir: 'next' },
                sortBy: 'recent',
                financialParams: { desiredProfitCod: 12000 }
            },
            { productSearchRepository }
        );

        expect(productSearchRepository.searchProducts).toHaveBeenCalledWith({
            searchTerm: 'Cepillo',
            country: 'Chile',
            limit: 10,
            cursor: { value: 20, id: 20, dir: 'next' },
            sortBy: 'recent'
        });
        expect(Object.keys(res.products[0]).sort()).toEqual([
            'country',
            'financialBreakdown',
            'id',
            'image',
            'name',
            'rawPrice',
            'stock'
        ]);
        expect(res.products[0].dropiId).toBeUndefined();
        expect(res.products[0].url).toBeUndefined();
        expect(res.products[0].addedAt).toBeUndefined();
        expect(res.products[0].financialBreakdown.cod.weightedProfit).toBe(12000);
        expect(res.orderColumn).toBe('id');
        expect(res.hasMore).toBe(true);
        expect(res.isPrev).toBe(false);
        expect(res.totalMatches).toBeUndefined();
        expect(res.totalPages).toBeUndefined();
    });

    it('searchProducts supports string cursor values when sorting alphabetically by name', async () => {
        const productSearchRepository = {
            searchProducts: vi.fn(async () => ({
                products: [],
                hasMore: false,
                isPrev: false
            }))
        };

        const res = await searchProducts(
            {
                searchTerm: 'cepillo',
                sortBy: 'name_asc',
                cursor: { value: 'Cepillo A', id: 3, dir: 'next' }
            },
            { productSearchRepository }
        );
        expect(res.orderColumn).toBe('name');
        expect(productSearchRepository.searchProducts.mock.calls[0][0].cursor).toEqual({
            value: 'Cepillo A',
            id: 3,
            dir: 'next'
        });

        await expect(
            searchProducts(
                {
                    searchTerm: 'cepillo',
                    sortBy: 'price_asc',
                    cursor: { value: 'Cepillo A', id: 3, dir: 'next' }
                },
                { productSearchRepository }
            )
        ).rejects.toBeInstanceOf(ValidationError);
    });

    it('searchProducts rejects invalid financialParams before calling repository', async () => {
        const productSearchRepository = { searchProducts: vi.fn() };
        await expect(
            searchProducts(
                { searchTerm: 'cepillo', financialParams: { deliveryRatePctCod: 0 } },
                { productSearchRepository }
            )
        ).rejects.toBeInstanceOf(ValidationError);
        expect(productSearchRepository.searchProducts).not.toHaveBeenCalled();
    });

    it('searchProducts rejects wildcard-only or too-short terms and invalid sortBy', async () => {
        const productSearchRepository = { searchProducts: vi.fn() };
        await expect(
            searchProducts({ searchTerm: '%%%' }, { productSearchRepository })
        ).rejects.toBeInstanceOf(ValidationError);
        await expect(searchProducts({ searchTerm: 'a' }, { productSearchRepository })).rejects.toBeInstanceOf(
            ValidationError
        );
        await expect(
            searchProducts({ searchTerm: 'cepillo', sortBy: 'bad' }, { productSearchRepository })
        ).rejects.toBeInstanceOf(ValidationError);
    });
});

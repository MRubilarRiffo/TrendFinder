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

    it('searchProducts validates financialParams, paginates, and enriches minimal DTO with financialBreakdown', async () => {
        const productSearchRepository = {
            searchProducts: vi.fn(async ({ limit, page }) => ({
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
                totalMatches: 1,
                totalPages: 1,
                page,
                limit,
                hasNextPage: false,
                hasPrevPage: false
            }))
        };

        const res = await searchProducts(
            {
                searchTerm: '  Cepillo  ',
                country: 'Chile',
                limit: 10,
                page: 1,
                sortBy: 'recent',
                financialParams: { desiredProfitCod: 12000 }
            },
            { productSearchRepository }
        );

        expect(productSearchRepository.searchProducts).toHaveBeenCalledWith({
            searchTerm: 'Cepillo',
            country: 'Chile',
            limit: 10,
            page: 1,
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
        expect(res.totalMatches).toBe(1);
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

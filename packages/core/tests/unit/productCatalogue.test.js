import { describe, it, expect, vi } from 'vitest';
import { getLatestProducts } from '../../src/domain/useCases/getLatestProducts.js';
import { searchProducts } from '../../src/domain/useCases/searchProducts.js';
import { ValidationError } from '../../src/domain/errors/ValidationError.js';

describe('Product Catalogue UseCases (Unit - In-Memory Repos)', () => {
    it('getLatestProducts returns products with financialBreakdown and clamped limit', async () => {
        const productCatalogueRepository = {
            findLatestProducts: vi.fn(async ({ limit }) => [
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
        expect(result[0].rawPrice).toBe(20000);
        expect(result[0].stock).toBe(30);
        expect(result[0].financialBreakdown.cod.weightedProfit).toBe(8000);
    });

    it('searchProducts validates query & pagination and enriches with financialBreakdown', async () => {
        const productSearchRepository = {
            searchProducts: vi.fn(async ({ searchTerm, limit, page, sortBy }) => ({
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
            { searchTerm: '  Cepillo  ', country: 'Chile', limit: 10, page: 1, sortBy: 'recent' },
            { productSearchRepository }
        );

        expect(productSearchRepository.searchProducts).toHaveBeenCalledWith({
            searchTerm: 'Cepillo',
            country: 'Chile',
            limit: 10,
            page: 1,
            sortBy: 'recent'
        });
        expect(res.products[0].financialBreakdown.cod.suggestedPrice).toBe(38571.43);
        expect(res.totalMatches).toBe(1);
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

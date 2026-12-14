import { describe, it, expect } from 'vitest';
import {
    DEFAULT_CATEGORY_NAME,
    DEFAULT_DROPI_IMG_URL,
    DEFAULT_SELLER_NAME,
    buildGalleryImageList,
    buildSellerFingerprint,
    extractDropiCategories,
    extractDropiProductData,
    extractDropiSeller,
    extractDropiTotalStock,
    extractDropiVariations,
    normalizeCategoryName,
    resolveCanonicalSalePrice,
    slugifyProductName
} from '../../src/domain/useCases/shared/dropiNormalization.js';

describe('dropiNormalization (Unit)', () => {
    it('slugifies product names preserving accents as ASCII and collapsing repeated hyphens', () => {
        expect(slugifyProductName('Lámpara Solar LED -- Edición Especial!')).toBe(
            'lampara-solar-led-edicion-especial'
        );
        expect(slugifyProductName('  ---Ñoño & Más---  ')).toBe('nono-mas');
        expect(slugifyProductName(null)).toBe('');
    });

    it('builds gallery image list supporting both full http(s) URLs and relative urlS3 paths safely', () => {
        const gallery = [
            { urlS3: 'https://cdn.external.com/a.jpg' },
            { urlS3: 'http://cdn.external.com/b.jpg' },
            { urlS3: '/products/c.jpg' },
            { urlS3: 'products/d.jpg' },
            { urlS3: '   ' },
            null
        ];
        expect(buildGalleryImageList(gallery, 'https://d39ru7awumhhs2.cloudfront.net///')).toBe(
            'https://cdn.external.com/a.jpg,http://cdn.external.com/b.jpg,https://d39ru7awumhhs2.cloudfront.net/products/c.jpg,https://d39ru7awumhhs2.cloudfront.net/products/d.jpg'
        );
        expect(buildGalleryImageList([], DEFAULT_DROPI_IMG_URL)).toBe('');
    });

    it('normalizes real Dropi categories and uses Otros ONLY when none are provided', () => {
        expect(normalizeCategoryName('  Salud   y   Belleza  ')).toBe('Salud y Belleza');
        expect(
            extractDropiCategories([
                { name: '  Tecnología  ' },
                { name: 'tecnología' },
                { name: 'Hogar y Cocina' }
            ])
        ).toEqual(['Tecnología', 'Hogar y Cocina']);

        expect(extractDropiCategories([])).toEqual([DEFAULT_CATEGORY_NAME]);
        expect(extractDropiCategories(null)).toEqual(['Otros']);
        expect(extractDropiCategories([{ name: '   ' }])).toEqual(['Otros']);
    });

    it('avoids double-counting stock + warehouse_product on simple products and creates 1 variation', () => {
        const simple = {
            id: 10,
            name: 'Producto Simple',
            sku: 'SIM-10',
            sale_price: '24500',
            stock: 15,
            warehouse_product: [{ stock: 10 }, { stock: 5 }]
        };

        const variations = extractDropiVariations(simple);
        expect(variations).toEqual([
            {
                dropiVariationId: null,
                sku: 'SIM-10',
                sale_price: 24500,
                stock: 15,
                attributes: []
            }
        ]);
        expect(extractDropiTotalStock(simple)).toBe(15);
    });

    it('extracts variable product variations, canonical min positive sale_price, and total stock without suggested_price', () => {
        const variable = {
            id: 20,
            name: 'Zapatilla Pro',
            sale_price: '40000',
            suggested_price: '1.00',
            stock: 999,
            gallery: [{ urlS3: 'zapatilla.jpg' }],
            categories: [{ name: 'Calzado Deportivo' }],
            variations: [
                {
                    id: 201,
                    sku: 'ZAP-40',
                    sale_price: '35000',
                    stock: 12,
                    warehouse_product_variation: [{ stock: 7 }, { stock: 5 }],
                    attribute_values: [{ attribute: { description: 'Talla' }, value: '40' }]
                },
                {
                    id: 202,
                    sku: 'ZAP-41',
                    sale_price: '32000',
                    stock: 8,
                    attribute_values: [{ attribute: { description: 'Talla' }, value: '41' }]
                }
            ]
        };

        const extracted = extractDropiProductData(variable, {
            dropiDetailsBaseUrl: 'https://dropi.co/product/',
            country: 'Colombia'
        });

        expect(extracted.sale_price).toBe(32000);
        expect(extracted.stock).toBe(20);
        expect(extracted.suggested_price).toBeUndefined();
        expect(extracted.categories).toEqual(['Calzado Deportivo']);
        expect(extracted.url).toBe('https://dropi.co/product/20/zapatilla-pro');
        expect(extracted.variations).toHaveLength(2);
        expect(extracted.variations[0].attributes).toEqual([{ name: 'Talla', value: '40' }]);
        expect(extracted.seller).toBeNull();
        expect(resolveCanonicalSalePrice([{ sale_price: 0 }, { sale_price: 15000 }], 20000)).toBe(15000);
    });

    it('extracts Dropi seller ignoring category_user.user_id, normalizing \\u00a0 whitespace, and computing deterministic fingerprint', () => {
        const rawUser = {
            id: 2563,
            name: 'Jesus\u00a0  Alberto\u00a0',
            store_name: '  glopi.cl  ',
            plan: { name: '  SUPPLIER   PREMIUM ' },
            category_user: {
                name: ' PREMIUM ',
                user_id: 2592
            }
        };

        const seller = extractDropiSeller(rawUser, 'Chile');
        expect(seller).toEqual({
            dropiId: 2563,
            country: 'Chile',
            name: 'Jesus Alberto',
            storeName: 'glopi.cl',
            badge: 'PREMIUM',
            planName: 'SUPPLIER PREMIUM',
            fingerprint: buildSellerFingerprint({
                name: 'Jesus Alberto',
                storeName: 'glopi.cl',
                badge: 'PREMIUM',
                planName: 'SUPPLIER PREMIUM'
            })
        });
        expect(seller.dropiId).not.toBe(2592);
        expect(seller.fingerprint).toBe('Jesus Alberto|glopi.cl|PREMIUM|SUPPLIER PREMIUM');
    });

    it('handles missing/blank seller fields with fallback name and returns null when rawUser or id is invalid', () => {
        const minimal = extractDropiSeller({ id: 77, name: '\u00a0  ', store_name: null }, 'Colombia');
        expect(minimal).toEqual({
            dropiId: 77,
            country: 'Colombia',
            name: DEFAULT_SELLER_NAME,
            storeName: null,
            badge: null,
            planName: null,
            fingerprint: `${DEFAULT_SELLER_NAME}|||`
        });

        expect(extractDropiSeller(null, 'Chile')).toBeNull();
        expect(extractDropiSeller(undefined, 'Chile')).toBeNull();
        expect(extractDropiSeller({ category_user: { user_id: 999 } }, 'Chile')).toBeNull();
        expect(extractDropiSeller({ id: 0, name: 'Test' }, 'Chile')).toBeNull();
        expect(extractDropiSeller({ id: -5, name: 'Test' }, 'Chile')).toBeNull();
        expect(extractDropiSeller({ id: 'abc', name: 'Test' }, 'Chile')).toBeNull();

        const withSeller = extractDropiProductData(
            {
                id: 55,
                name: 'Producto Con Vendedor',
                sale_price: 10000,
                stock: 5,
                user: { id: 2563, name: 'Proveedor\u00a0Uno', store_name: 'uno.cl' }
            },
            { country: 'Chile' }
        );
        expect(withSeller.seller.dropiId).toBe(2563);
        expect(withSeller.seller.name).toBe('Proveedor Uno');
    });
});

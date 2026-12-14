import { ValidationError } from '../../errors/ValidationError.js';

export const DEFAULT_DROPI_IMG_URL = 'https://d39ru7awumhhs2.cloudfront.net/';
export const DEFAULT_CATEGORY_NAME = 'Otros';
export const DEFAULT_SELLER_NAME = 'Proveedor Dropi';

const HTTP_URL_REGEX = /^https?:\/\//i;

const normalizeSellerText = (rawText) => {
    if (typeof rawText !== 'string') return '';
    return rawText.replace(/[\u00a0\s]+/g, ' ').trim();
};

/**
 * Construye una huella determinística para detectar cambios de metadatos del vendedor en O(1).
 *
 * @param {{ name: string, storeName?: string|null, badge?: string|null, planName?: string|null }} seller
 * @returns {string}
 */
export const buildSellerFingerprint = ({ name, storeName = null, badge = null, planName = null }) =>
    `${name}|${storeName ?? ''}|${badge ?? ''}|${planName ?? ''}`;

const parseOptionalNonNegativeInt = (value) => {
    if (value === null || value === undefined || value === '') return null;
    const parsed = parseInt(value, 10);
    if (Number.isNaN(parsed)) return null;
    return Math.max(0, parsed);
};

const parseNonNegativePrice = (value) => {
    if (value === null || value === undefined || value === '') return 0;
    const parsed = parseFloat(value);
    if (!Number.isFinite(parsed) || parsed < 0) return 0;
    return Math.round(parsed * 100) / 100;
};

const resolveUnitStock = (directStock, warehouses) => {
    if (Array.isArray(warehouses) && warehouses.length > 0) {
        let hasNumericWarehouse = false;
        let warehouseSum = 0;

        for (const warehouse of warehouses) {
            const parsed = parseOptionalNonNegativeInt(warehouse?.stock);
            if (parsed !== null) {
                hasNumericWarehouse = true;
                warehouseSum += parsed;
            }
        }

        if (hasNumericWarehouse) {
            return warehouseSum;
        }
    }

    return parseOptionalNonNegativeInt(directStock) ?? 0;
};

const normalizeVariationAttributes = (variation) => {
    if (Array.isArray(variation?.attribute_values)) {
        return variation.attribute_values
            .map((entry) => ({
                name: String(
                    entry?.attribute?.description ?? entry?.attribute_name ?? entry?.name ?? ''
                ).trim(),
                value: String(entry?.value ?? '').trim()
            }))
            .filter((entry) => entry.name !== '' || entry.value !== '');
    }

    if (Array.isArray(variation?.attributes)) {
        return variation.attributes
            .map((entry) => {
                if (entry && typeof entry === 'object') {
                    return {
                        name: String(entry.name ?? entry.attribute ?? '').trim(),
                        value: String(entry.value ?? '').trim()
                    };
                }
                return { name: '', value: String(entry ?? '').trim() };
            })
            .filter((entry) => entry.name !== '' || entry.value !== '');
    }

    if (variation?.attributes && typeof variation.attributes === 'object') {
        return Object.entries(variation.attributes)
            .map(([name, value]) => ({
                name: String(name).trim(),
                value: String(value ?? '').trim()
            }))
            .filter((entry) => entry.name !== '' || entry.value !== '');
    }

    return [];
};

/**
 * Normaliza un nombre de categoría recortando extremos y colapsando espacios repetidos.
 */
export const normalizeCategoryName = (rawName) => {
    if (typeof rawName !== 'string') return '';
    return rawName.trim().replace(/\s+/g, ' ');
};

/**
 * Extrae y deduplica los nombres reales de categorías enviadas por Dropi.
 * Retorna ['Otros'] únicamente cuando Dropi no envía ninguna categoría válida.
 *
 * @param {Array<object|string>} rawCategories - Lista cruda de categorías de Dropi.
 * @returns {string[]} Lista no vacía de nombres de categorías normalizados.
 */
export const extractDropiCategories = (rawCategories) => {
    if (!Array.isArray(rawCategories) || rawCategories.length === 0) {
        return [DEFAULT_CATEGORY_NAME];
    }

    const seen = new Map();
    for (const item of rawCategories) {
        const rawName = typeof item === 'string' ? item : item?.name;
        const normalized = normalizeCategoryName(rawName);
        if (!normalized) continue;

        const key = normalized.toLowerCase();
        if (!seen.has(key)) {
            seen.set(key, normalized);
        }
    }

    return seen.size > 0 ? Array.from(seen.values()) : [DEFAULT_CATEGORY_NAME];
};

/**
 * Construye una lista de URLs de galería separadas por comas.
 * Soporta tanto URLs absolutas http(s) como rutas relativas contra imgBaseUrl sin duplicar barras.
 *
 * @param {Array<object>} gallery - Galería cruda de Dropi.
 * @param {string} [imgBaseUrl=DEFAULT_DROPI_IMG_URL] - Prefijo base del CDN de imágenes.
 * @returns {string} Lista separada por comas de URLs válidas.
 */
export const buildGalleryImageList = (gallery, imgBaseUrl = DEFAULT_DROPI_IMG_URL) => {
    if (!Array.isArray(gallery)) return '';

    const normalizedBase = String(imgBaseUrl || DEFAULT_DROPI_IMG_URL)
        .trim()
        .replace(/\/+$/, '');
    const urls = [];

    for (const item of gallery) {
        const rawUrl = typeof item?.urlS3 === 'string' ? item.urlS3.trim() : '';
        if (!rawUrl) continue;

        if (HTTP_URL_REGEX.test(rawUrl)) {
            urls.push(rawUrl);
        } else {
            const cleanPath = rawUrl.replace(/^\/+/, '');
            urls.push(normalizedBase ? `${normalizedBase}/${cleanPath}` : cleanPath);
        }
    }

    return urls.join(',');
};

/**
 * Genera un slug URL-safe preservando letras acentuadas en ASCII (NFD) y colapsando guiones repetidos.
 *
 * @param {string} inputString - Nombre del producto.
 * @returns {string} Slug normalizado.
 */
export const slugifyProductName = (inputString) => {
    if (typeof inputString !== 'string') return '';
    return inputString
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-+|-+$/g, '');
};

const collectIdAndStockErrors = (id, stock, errors = {}) => {
    if (id === undefined || id === null || id === '') {
        errors.id = 'id is required';
    }
    if (typeof stock !== 'number' || Number.isNaN(stock) || stock < 0) {
        errors.stock = 'stock must be a non-negative number';
    }
    return errors;
};

/**
 * Valida identificador y stock no negativo para actualizaciones de inventario existente.
 */
export const validateStockUpdate = (id, stock) => {
    const errors = collectIdAndStockErrors(id, stock);
    if (Object.keys(errors).length > 0) {
        throw new ValidationError(
            `Dropi stock update validation failed: id=${id ?? 'null'}, stock=${stock ?? 'null'}`,
            errors
        );
    }
};

/**
 * Valida los campos obligatorios de un producto proveniente de Dropi.
 *
 * @param {number|string} id - Identificador del producto.
 * @param {string} name - Nombre del producto.
 * @param {number} stock - Stock numérico no negativo.
 */
export const validateDropiProduct = (id, name, stock) => {
    const errors = collectIdAndStockErrors(id, stock);
    if (name === undefined || name === null || String(name).trim() === '') {
        errors.name = 'name is required';
    }

    if (Object.keys(errors).length > 0) {
        throw new ValidationError(
            `Dropi product validation failed: id=${id ?? 'null'}, name=${name ?? 'null'}, stock=${stock ?? 'null'}`,
            errors
        );
    }
};

/**
 * Extrae la lista normalizada de variaciones de un producto Dropi (siempre >= 1 variación).
 * Para productos simples sin variaciones crea una única variación con sku, sale_price y stock del producto.
 * Evita el doble conteo entre stock directo y bodegas (warehouse_product).
 *
 * @param {object} rawProduct - Registro crudo de Dropi.
 * @returns {Array<{ dropiVariationId: number|null, sku: string|null, sale_price: number, stock: number, attributes: Array }>}
 */
export const extractDropiVariations = (rawProduct = {}) => {
    const rawVariations = Array.isArray(rawProduct.variations) ? rawProduct.variations : [];

    if (rawVariations.length > 0) {
        return rawVariations.map((variation) => {
            const rawVarId = variation?.id;
            const parsedVarId =
                rawVarId !== null && rawVarId !== undefined && rawVarId !== '' ? Number(rawVarId) : null;
            const dropiVariationId = Number.isInteger(parsedVarId) ? parsedVarId : null;
            const sku =
                typeof variation?.sku === 'string' && variation.sku.trim() !== ''
                    ? variation.sku.trim()
                    : null;

            return {
                dropiVariationId,
                sku,
                sale_price: parseNonNegativePrice(variation?.sale_price ?? rawProduct.sale_price),
                stock: resolveUnitStock(variation?.stock, variation?.warehouse_product_variation),
                attributes: normalizeVariationAttributes(variation)
            };
        });
    }

    const simpleSku =
        typeof rawProduct.sku === 'string' && rawProduct.sku.trim() !== '' ? rawProduct.sku.trim() : null;

    return [
        {
            dropiVariationId: null,
            sku: simpleSku,
            sale_price: parseNonNegativePrice(rawProduct.sale_price),
            stock: resolveUnitStock(rawProduct.stock, rawProduct.warehouse_product),
            attributes: []
        }
    ];
};

/**
 * Calcula el stock total efectivo sumando las variaciones normalizadas sin doble conteo.
 *
 * @param {object} rawProduct - Registro crudo de Dropi.
 * @returns {number} Stock total efectivo.
 */
export const extractDropiTotalStock = (rawProduct = {}) =>
    extractDropiVariations(rawProduct).reduce((total, variation) => total + variation.stock, 0);

/**
 * Determina el precio de costo canónico del producto (mínimo sale_price positivo entre variaciones).
 *
 * @param {Array<{ sale_price: number }>} variations - Variaciones normalizadas.
 * @param {number|string} [fallbackRawPrice=0] - Precio base del producto crudo si ninguna variación tiene precio positivo.
 * @returns {number} Costo canónico no negativo.
 */
export const resolveCanonicalSalePrice = (variations, fallbackRawPrice = 0) => {
    const positivePrices = variations
        .map((variation) => parseNonNegativePrice(variation.sale_price))
        .filter((price) => price > 0);

    if (positivePrices.length > 0) {
        return Math.min(...positivePrices);
    }

    return parseNonNegativePrice(fallbackRawPrice);
};

/**
 * Extrae y normaliza la información del vendedor (proveedor) embebida en `rawProduct.user` de Dropi.
 * Nunca utiliza `category_user.user_id` como identificador del vendedor.
 *
 * @param {object|null|undefined} rawUser - Objeto `user` recibido en el payload de Dropi.
 * @param {string|null} [country=null] - País asociado al catálogo consultado.
 * @returns {{ dropiId: number, country: string|null, name: string, storeName: string|null, badge: string|null, planName: string|null, fingerprint: string }|null}
 */
export const extractDropiSeller = (rawUser, country = null) => {
    if (!rawUser || typeof rawUser !== 'object') return null;

    const rawId = rawUser.id;
    if (rawId === null || rawId === undefined || rawId === '' || typeof rawId === 'boolean') {
        return null;
    }

    const dropiId = Number(rawId);
    if (!Number.isInteger(dropiId) || dropiId <= 0) {
        return null;
    }

    const name = normalizeSellerText(rawUser.name) || DEFAULT_SELLER_NAME;
    const storeName = normalizeSellerText(rawUser.store_name) || null;
    const badge = normalizeSellerText(rawUser.category_user?.name) || null;
    const planName = normalizeSellerText(rawUser.plan?.name) || null;
    const fingerprint = buildSellerFingerprint({ name, storeName, badge, planName });

    return {
        dropiId,
        country: country ?? null,
        name,
        storeName,
        badge,
        planName,
        fingerprint
    };
};

/**
 * Normaliza un producto crudo de Dropi en el DTO canónico de dominio listo para persistencia.
 *
 * @param {object} rawProduct - Producto crudo recibido desde la API de Dropi.
 * @param {object} [context={}] - Contexto del scraper (URL base, país e imágenes).
 * @returns {object} Producto normalizado con variaciones, categorías reales y vendedor.
 */
export const extractDropiProductData = (
    rawProduct,
    { dropiDetailsBaseUrl = '', country = null, imgBaseUrl = DEFAULT_DROPI_IMG_URL } = {}
) => {
    const variations = extractDropiVariations(rawProduct);
    const stock = variations.reduce((total, variation) => total + variation.stock, 0);
    const salePrice = resolveCanonicalSalePrice(variations, rawProduct?.sale_price);
    const name = typeof rawProduct?.name === 'string' ? rawProduct.name.trim() : '';

    return {
        dropiId: rawProduct?.id,
        name,
        stock,
        sale_price: salePrice,
        image: buildGalleryImageList(rawProduct?.gallery, imgBaseUrl),
        url: `${dropiDetailsBaseUrl}${rawProduct?.id}/${slugifyProductName(name)}`,
        country,
        variations,
        categories: extractDropiCategories(rawProduct?.categories),
        seller: extractDropiSeller(rawProduct?.user, country)
    };
};

import { ValidationError } from '../../errors/ValidationError.js';

export const DEFAULT_DROPI_IMG_URL = 'https://d39ru7awumhhs2.cloudfront.net/';

const CATEGORY_KEYWORDS = {
    moda: ['bolsos', 'ropa', 'accesorios moda', 'moda', 'ropa deportiva', 'bisuteria'],
    'salud y belleza': [
        'tobilleras',
        'salud y belleza',
        'corporal',
        'capilar',
        'belleza y cuidado personal',
        'cuidado personal',
        'belleza',
        'bienestar',
        'salud',
        'salud y bienestar',
        'cuidado personal y salud'
    ],
    hogar: [
        'hogar y accesorios',
        'aseo',
        'hogar',
        'cocina',
        'natural home',
        'electrodomestico',
        'electrodomesticos',
        'limpieza y aseo'
    ],
    'deportes y fitness': ['deportes', 'deporte', 'fitness', 'deportes y fitness'],
    juguetes: ['jugueteria', 'juguetes', 'pinateria'],
    automoviles: ['vehiculo', 'vehiculos', 'accesorios para vehiculos (carro, moto, bicicleta)'],
    'defensa personal': ['defensa personal'],
    mascotas: ['mascotas'],
    tecnologia: ['tecnologia', 'vaporizadores', 'gadgets', 'electronica'],
    otros: ['casual', 'otro', 'combo', 'otra', 'mad', 'novedades'],
    'entretenimiento adulto': [
        'sex shop',
        'lubricantes',
        'cosmetologia erotica',
        'dildos',
        'vibradores',
        'aceites para masajes',
        'bienestar sexual'
    ],
    'audio y video': ['audio y video'],
    'smartphones y celulares': ['smartphone y celulares'],
    calzado: ['sandalias', 'tenis', 'calzado'],
    'ferreteria y cacharro': ['ferreteria y cacharro', 'herramientas', 'herramienta'],
    'ninos y bebes': ['bebe', 'bebes y materno'],
    'camping y pesca': ['camping', 'pesca'],
    'accesorios y joyeria': ['manillas', 'cadenas', 'accesorios']
};

export const buildGalleryImageList = (gallery, imgBaseUrl = DEFAULT_DROPI_IMG_URL) => {
    if (!Array.isArray(gallery)) return '';
    return gallery
        .reduce((acc, item) => {
            if (item && item.urlS3) acc.push(`${imgBaseUrl}${item.urlS3}`);
            return acc;
        }, [])
        .join(',');
};

export const slugifyProductName = (inputString) => {
    if (typeof inputString !== 'string') return '';
    return inputString
        .toLowerCase()
        .replace(/ /g, '-')
        .replace(/[^a-zA-Z0-9-]/g, '');
};

const normalizeText = (str) =>
    String(str || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');

export const compareCategories = (cat1, cat2) => {
    const normalizedTarget = normalizeText(cat1);
    const normalizedSource = normalizeText(cat2);
    const keywords = CATEGORY_KEYWORDS[normalizedTarget];

    if (!keywords) return false;
    return keywords.some((keyword) => normalizedSource.includes(keyword));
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
 * Valida los campos obligatorios de un producto nuevo proveniente de Dropi.
 *
 * @param {number|string} id - Identificador Dropi del producto.
 * @param {string} name - Nombre del producto.
 * @param {number} stock - Stock numérico no negativo.
 */
export const validateDropiProduct = (id, name, stock) => {
    const errors = collectIdAndStockErrors(id, stock);
    if (name === undefined || name === null || name === '') {
        errors.name = 'name is required';
    }

    if (Object.keys(errors).length > 0) {
        throw new ValidationError(
            `Dropi product validation failed: id=${id ?? 'null'}, name=${name ?? 'null'}, stock=${stock ?? 'null'}`,
            errors
        );
    }
};

const parseStockInt = (value) => {
    if (value === null || value === undefined) return 0;
    const parsed = parseInt(value, 10);
    return Number.isNaN(parsed) ? 0 : parsed;
};

const sumVariationStock = (variations) => {
    let totalVariationsStock = 0;

    for (const variation of variations) {
        const directStock =
            variation?.stock !== null && variation?.stock !== undefined
                ? parseInt(variation.stock, 10)
                : Number.NaN;

        if (!Number.isNaN(directStock)) {
            totalVariationsStock += directStock;
            continue;
        }

        if (Array.isArray(variation?.warehouse_product_variation)) {
            for (const warehouse of variation.warehouse_product_variation) {
                totalVariationsStock += parseStockInt(warehouse?.stock);
            }
        }
    }

    return totalVariationsStock;
};

/**
 * Calcula el stock total efectivo considerando stock base, bodegas y variaciones.
 *
 * @param {object} product - Registro crudo de Dropi.
 * @returns {number} Stock total efectivo.
 */
export const extractDropiTotalStock = ({ stock, warehouse_product: warehouses, variations }) => {
    let totalStock = parseStockInt(stock);

    if (Array.isArray(warehouses) && warehouses.length > 0) {
        totalStock = warehouses.reduce((acc, curr) => acc + parseStockInt(curr?.stock), totalStock);
    }

    if (Array.isArray(variations) && variations.length > 0) {
        const totalVariationsStock = sumVariationStock(variations);
        if (totalStock < totalVariationsStock || totalStock === 0) {
            totalStock = totalVariationsStock;
        }
    }

    return totalStock;
};

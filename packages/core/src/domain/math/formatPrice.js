const COUNTRY_CURRENCY_MAP = {
    COLOMBIA: { currency: 'COP', locale: 'es-CO', decimals: 0 },
    CHILE: { currency: 'CLP', locale: 'es-CL', decimals: 0 },
    MÉXICO: { currency: 'MXN', locale: 'es-MX', decimals: 2 },
    PANAMÁ: { currency: 'PAB', locale: 'es-PA', decimals: 2 },
    ECUADOR: { currency: 'USD', locale: 'es-EC', decimals: 2 },
    PERÚ: { currency: 'PEN', locale: 'es-PE', decimals: 0 },
    ESPAÑA: { currency: 'EUR', locale: 'es-ES', decimals: 2 }
};

const DEFAULT_CURRENCY_META = {
    currency: 'USD',
    locale: 'en-US',
    decimals: 2
};

/**
 * Formatea un precio numérico según la moneda y configuración regional del país destino.
 *
 * @param {number|string} price - Valor numérico o cadena numérica a formatear.
 * @param {string} country - Nombre del país destino.
 * @returns {string|undefined} Precio formateado o undefined si el precio no es numérico o falta el país.
 */
export const formatPrice = (price, country) => {
    if (price === null || price === undefined || price === '' || !country) return undefined;

    const num = typeof price === 'number' ? price : parseFloat(price);
    if (Number.isNaN(num)) return undefined;

    const meta = COUNTRY_CURRENCY_MAP[String(country).toUpperCase()] || DEFAULT_CURRENCY_META;

    return new Intl.NumberFormat(meta.locale, {
        style: 'currency',
        currency: meta.currency,
        minimumFractionDigits: meta.decimals,
        useGrouping: true
    }).format(num);
};

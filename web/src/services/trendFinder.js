import axios from 'axios';

const apiBaseUrl = import.meta.env.VITE_API_URL?.trim();

if (!apiBaseUrl) {
    throw new Error('Falta la variable de entorno obligatoria VITE_API_URL.');
}

const api = axios.create({
    baseURL: apiBaseUrl,
    headers: {
        'Content-Type': 'application/json'
    }
});

/**
 * Agrega los parámetros financieros válidos al query string de la petición.
 * @param {URLSearchParams} params - Instancia de parámetros de consulta.
 * @param {Object|null} financialParams - Parámetros financieros personalizados.
 */
const appendFinancialParams = (params, financialParams) => {
    if (!financialParams) return;
    Object.keys(financialParams).forEach((key) => {
        if (financialParams[key] !== undefined && financialParams[key] !== null) {
            params.append(key, financialParams[key]);
        }
    });
};

/**
 * Obtiene los valores financieros por defecto canónicos desde la API.
 * @param {Object} [options] - Opciones adicionales de la solicitud (signal).
 * @returns {Promise<Object>} Configuración financiera por defecto o fallback controlado.
 */
export const getFinancialDefaults = async (options = {}) => {
    try {
        const requestConfig = options.signal ? { signal: options.signal } : undefined;
        const { data } = await api.get('config/financial-defaults', requestConfig);
        return data;
    } catch (error) {
        if (!axios.isCancel(error)) {
            console.error('Error al obtener parámetros financieros por defecto:', error);
        }
        return { success: false, data: null };
    }
};

/**
 * Obtiene la lista paginada de productos en tendencia para una ventana de días o rango de fechas personalizado.
 * @param {number|string|null} days - Ventana temporal (1, 7, 15 o 30 días), omitida cuando se usa rango personalizado.
 * @param {string|null} country - País de Dropi a filtrar.
 * @param {string|null} sortBy - Criterio de ordenamiento.
 * @param {string|null} cursor - Cursor de paginación Base64.
 * @param {Object|null} financialParams - Parámetros financieros para recalcular márgenes.
 * @param {Object} [options] - Opciones adicionales de la solicitud (startDate, endDate, limit, signal).
 * @returns {Promise<Object>} Respuesta de la API con datos y paginación.
 */
export const getTrendingProducts = async (
    days,
    country,
    sortBy,
    cursor,
    financialParams = null,
    options = {}
) => {
    try {
        const params = new URLSearchParams();

        if (options.startDate && options.endDate) {
            params.append('startDate', options.startDate);
            params.append('endDate', options.endDate);
        } else if (days) {
            params.append('days', days);
        }

        if (country) params.append('country', country);
        if (sortBy) params.append('sortBy', sortBy);
        if (cursor) params.append('cursor', cursor);

        appendFinancialParams(params, financialParams);
        params.append('limit', String(options.limit ?? 10));

        const requestConfig = options.signal ? { signal: options.signal } : undefined;
        const { data } = await api.get(`sales?${params.toString()}`, requestConfig);
        return data;
    } catch (error) {
        if (!axios.isCancel(error)) {
            console.error('Error al obtener productos en tendencia:', error);
        }
        return { success: false, data: [] };
    }
};

/**
 * Obtiene los productos añadidos recientemente al catálogo.
 * @param {Object} [options] - Opciones adicionales (limit, country, signal).
 * @returns {Promise<Object>} Respuesta de la API con el listado de últimos productos.
 */
export const getLatestProducts = async (options = {}) => {
    try {
        const params = new URLSearchParams();
        params.append('limit', String(options.limit ?? 20));
        if (options.country) params.append('country', options.country);

        const requestConfig = options.signal ? { signal: options.signal } : undefined;
        const { data } = await api.get(`products/latest?${params.toString()}`, requestConfig);
        return data;
    } catch (error) {
        if (!axios.isCancel(error)) {
            console.error('Error al obtener últimos productos:', error);
        }
        return { success: false, data: [] };
    }
};

/**
 * Obtiene métricas detalladas e historial diario de ventas para un producto por ID.
 * @param {string|number} productId - Identificador interno o de Dropi del producto.
 * @param {string} [startDate] - Fecha inicial en formato YYYY-MM-DD.
 * @param {string} [endDate] - Fecha final en formato YYYY-MM-DD.
 * @param {string|null} [country] - País de referencia.
 * @param {Object|null} [financialParams] - Parámetros financieros personalizados.
 * @param {Object} [options] - Opciones adicionales de red (signal).
 * @returns {Promise<Object>} Estadísticas del producto o fallback seguro.
 */
export const getProductStats = async (
    productId,
    startDate,
    endDate,
    country,
    financialParams = null,
    options = {}
) => {
    try {
        const params = new URLSearchParams();
        if (startDate) params.append('startDate', startDate);
        if (endDate) params.append('endDate', endDate);
        if (country) params.append('country', country);

        appendFinancialParams(params, financialParams);

        const qs = params.toString();
        const requestConfig = options.signal ? { signal: options.signal } : undefined;
        const { data } = await api.get(`products/stats/${productId}${qs ? `?${qs}` : ''}`, requestConfig);
        return data;
    } catch (error) {
        if (!axios.isCancel(error)) {
            console.error('Error al obtener estadísticas del producto:', error);
        }
        return { success: false, data: null };
    }
};

/**
 * Busca productos por nombre o Dropi ID con filtros y paginación.
 * @param {string} query - Término de búsqueda.
 * @param {Object} [options] - Parámetros de filtrado y paginación.
 * @returns {Promise<Object>} Coincidencias encontradas y metadatos de paginación.
 */
export const searchProducts = async (
    query,
    { country, page, limit, sortBy, financialParams, signal } = {}
) => {
    try {
        const params = new URLSearchParams();
        if (query) params.append('q', query);
        if (country) params.append('country', country);
        if (page) params.append('page', page);
        if (limit) params.append('limit', limit);
        if (sortBy) params.append('sortBy', sortBy);

        appendFinancialParams(params, financialParams);

        const requestConfig = signal ? { signal } : undefined;
        const { data } = await api.get(`products/search?${params.toString()}`, requestConfig);
        return data;
    } catch (error) {
        if (!axios.isCancel(error)) {
            console.error('Error al buscar productos:', error);
        }
        return { success: false, data: [], pagination: { totalMatches: 0, totalPages: 0 } };
    }
};

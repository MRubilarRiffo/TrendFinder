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
 * Busca productos por nombre o Dropi ID con filtros y paginación por cursor.
 * @param {string} query - Término de búsqueda.
 * @param {Object} [options] - Parámetros de filtrado y paginación por cursor.
 * @returns {Promise<Object>} Coincidencias encontradas y metadatos de paginación por cursor.
 */
export const searchProducts = async (
    query,
    { country, cursor, limit, sortBy, financialParams, signal } = {}
) => {
    try {
        const params = new URLSearchParams();
        if (query) params.append('q', query);
        if (country) params.append('country', country);
        if (cursor) params.append('cursor', cursor);
        if (limit) params.append('limit', String(limit));
        if (sortBy) params.append('sortBy', sortBy);

        appendFinancialParams(params, financialParams);

        const requestConfig = signal ? { signal } : undefined;
        const { data } = await api.get(`products/search?${params.toString()}`, requestConfig);
        return data;
    } catch (error) {
        if (!axios.isCancel(error)) {
            console.error('Error al buscar productos:', error);
        }
        return {
            success: false,
            data: [],
            pagination: { nextCursor: null, prevCursor: null, hasMore: false, limit: limit ?? 12 }
        };
    }
};

/**
 * Obtiene el listado paginado por cursor de vendedores con métricas agregadas por periodo.
 * @param {Object} [options] - Filtros de periodo, país, insignia, búsqueda, ordenamiento, cursor y señal.
 * @returns {Promise<Object>} Lista de vendedores y metadatos de paginación por cursor.
 */
export const getSellers = async ({
    days,
    startDate,
    endDate,
    country,
    badge,
    q,
    sortBy,
    cursor,
    limit,
    signal
} = {}) => {
    try {
        const params = new URLSearchParams();

        if (startDate && endDate) {
            params.append('startDate', startDate);
            params.append('endDate', endDate);
        } else if (days) {
            params.append('days', String(days));
        }

        if (country) params.append('country', country);
        if (badge) params.append('badge', badge);
        if (q) params.append('q', q);
        if (sortBy) params.append('sortBy', sortBy);
        if (cursor) params.append('cursor', cursor);
        params.append('limit', String(limit ?? 10));

        const requestConfig = signal ? { signal } : undefined;
        const { data } = await api.get(`sellers?${params.toString()}`, requestConfig);
        return data;
    } catch (error) {
        if (!axios.isCancel(error)) {
            console.error('Error al obtener vendedores:', error);
        }
        return {
            success: false,
            data: [],
            pagination: { nextCursor: null, prevCursor: null, hasMore: false, limit: limit ?? 10 }
        };
    }
};

/**
 * Obtiene la ficha detallada de un vendedor y sus métricas agregadas para la ventana temporal indicada.
 * @param {string|number} id - Identificador interno del vendedor.
 * @param {Object} [options] - Ventana temporal (days o startDate/endDate) y signal.
 * @returns {Promise<Object>} Ficha del vendedor o fallback controlado.
 */
export const getSellerDetails = async (id, { days, startDate, endDate, signal } = {}) => {
    try {
        const params = new URLSearchParams();

        if (startDate && endDate) {
            params.append('startDate', startDate);
            params.append('endDate', endDate);
        } else if (days) {
            params.append('days', String(days));
        }

        const qs = params.toString();
        const requestConfig = signal ? { signal } : undefined;
        const { data } = await api.get(`sellers/${id}${qs ? `?${qs}` : ''}`, requestConfig);
        return data;
    } catch (error) {
        if (!axios.isCancel(error)) {
            console.error('Error al obtener detalle del vendedor:', error);
        }
        return { success: false, data: null };
    }
};

/**
 * Obtiene los productos de un vendedor paginados por cursor (sin parámetros financieros).
 * @param {string|number} id - Identificador interno del vendedor.
 * @param {Object} [options] - Criterio de ordenamiento, cursor, límite y signal.
 * @returns {Promise<Object>} Productos del vendedor y metadatos de paginación por cursor.
 */
export const getSellerProducts = async (id, { cursor, limit, sortBy, signal } = {}) => {
    try {
        const params = new URLSearchParams();
        if (sortBy) params.append('sortBy', sortBy);
        if (cursor) params.append('cursor', cursor);
        params.append('limit', String(limit ?? 12));

        const requestConfig = signal ? { signal } : undefined;
        const { data } = await api.get(`sellers/${id}/products?${params.toString()}`, requestConfig);
        return data;
    } catch (error) {
        if (!axios.isCancel(error)) {
            console.error('Error al obtener productos del vendedor:', error);
        }
        return {
            success: false,
            data: [],
            pagination: { nextCursor: null, prevCursor: null, hasMore: false, limit: limit ?? 12 }
        };
    }
};

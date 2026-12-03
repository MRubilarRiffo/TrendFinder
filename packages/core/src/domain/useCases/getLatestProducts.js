import { mapCatalogueProduct } from './shared/productMapper.js';
import { assertDependencyMethod, clampLimit } from './shared/validators.js';

/**
 * Obtiene los productos más recientes del catálogo enriquecidos con su desglose financiero COD y Prepago.
 *
 * @param {object} [params={}] - Parámetros de consulta.
 * @param {number} [params.limit=10] - Límite máximo de registros (1 a 50).
 * @param {string|null} [params.country=null] - País opcional de filtrado.
 * @param {object} deps - Repositorios inyectados.
 * @returns {Promise<Array>} Lista de productos mapeados para catálogo.
 */
export const getLatestProducts = async (
    { limit = 10, country = null } = {},
    { productCatalogueRepository } = {}
) => {
    assertDependencyMethod(productCatalogueRepository, 'findLatestProducts', 'productCatalogueRepository');

    const limitInt = clampLimit(limit, 10, 50);
    const products = await productCatalogueRepository.findLatestProducts({
        limit: limitInt,
        country
    });

    return products.map(mapCatalogueProduct);
};

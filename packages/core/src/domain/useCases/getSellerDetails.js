import { NotFoundError } from '../errors/NotFoundError.js';
import { resolveSalesWindow } from './shared/dateWindow.js';
import { assertDependencyMethod, validatePositiveInteger } from './shared/validators.js';

/**
 * Obtiene la ficha detallada de un vendedor junto con sus métricas agregadas
 * de catálogo, stock y ventas en el periodo evaluado.
 *
 * @param {object} [params={}] - Identificador del vendedor y ventana temporal.
 * @param {object} deps - Repositorios inyectados (`sellerRepository`).
 * @returns {Promise<object>} Detalle del vendedor y metadatos del periodo.
 */
export const getSellerDetails = async (
    { sellerId, days = 7, startDate = undefined, endDate = undefined, now = new Date() } = {},
    { sellerRepository } = {}
) => {
    const validSellerId = validatePositiveInteger(sellerId, 'sellerId');
    const window = resolveSalesWindow({ days, startDate, endDate, now });

    assertDependencyMethod(sellerRepository, 'findSellerById', 'sellerRepository');

    const seller = await sellerRepository.findSellerById({
        sellerId: validSellerId,
        startDate: window.start,
        endDate: window.end
    });

    if (!seller) {
        throw new NotFoundError('Vendedor no encontrado');
    }

    return {
        seller,
        periodDays: window.periodDays,
        startDate: window.startDate,
        endDate: window.endDate
    };
};

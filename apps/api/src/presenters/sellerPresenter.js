const formatSellerItem = (seller) => ({
    id: seller.id,
    dropiId: seller.dropiId,
    country: seller.country,
    name: seller.name,
    storeName: seller.storeName ?? null,
    badge: seller.badge ?? null,
    planName: seller.planName ?? null,
    productCount: seller.productCount,
    totalStock: seller.totalStock,
    totalUnitsSold: seller.totalUnitsSold
});

/**
 * Formatea el listado paginado por cursor de vendedores para GET /api/sellers.
 *
 * @param {object} sellersResult - Resultado devuelto por getSellers.
 * @param {{ nextCursor: string|null, prevCursor: string|null }} [pagination] - Cursores Base64 HTTP.
 * @param {number} [limit=10] - Límite aplicado en la consulta.
 * @returns {object} Carga útil JSON para GET /api/sellers.
 */
export const formatSellersResponse = (
    sellersResult,
    pagination = { nextCursor: null, prevCursor: null },
    limit = 10
) => {
    const response = {
        success: true,
        periodDays: sellersResult.periodDays,
        pagination: {
            nextCursor: pagination.nextCursor ?? null,
            prevCursor: pagination.prevCursor ?? null,
            hasMore: Boolean(sellersResult.hasMore),
            limit
        },
        data: (sellersResult.sellers || []).map(formatSellerItem)
    };

    if (sellersResult.startDate && sellersResult.endDate) {
        response.startDate = sellersResult.startDate;
        response.endDate = sellersResult.endDate;
    }

    return response;
};

/**
 * Formatea la ficha detallada de un vendedor para GET /api/sellers/:id.
 *
 * @param {object} detailsResult - Resultado devuelto por getSellerDetails.
 * @returns {object} Carga útil JSON para GET /api/sellers/:id.
 */
export const formatSellerDetailsResponse = (detailsResult) => {
    const response = {
        success: true,
        periodDays: detailsResult.periodDays,
        data: formatSellerItem(detailsResult.seller)
    };

    if (detailsResult.startDate && detailsResult.endDate) {
        response.startDate = detailsResult.startDate;
        response.endDate = detailsResult.endDate;
    }

    return response;
};

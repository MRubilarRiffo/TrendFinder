import { Router } from 'express';
import { createConfigRouter } from './configRoute.js';
import { createSalesRouter } from './salesRoute.js';
import { createProductsRouter } from './productsRoute.js';
import { createSellersRouter } from './sellersRoute.js';

/**
 * Compone los enrutadores de dominio bajo /api aplicando el limitador de peticiones.
 *
 * @param {object} options
 * @param {object} options.repositories
 * @param {import('express').RequestHandler} options.limiter
 * @returns {import('express').Router}
 */
export const createApiRouter = ({ repositories, limiter }) => {
    const router = Router();

    router.use('/config', createConfigRouter({ limiter }));
    router.use('/sales', createSalesRouter({ repositories, limiter }));
    router.use('/products', createProductsRouter({ repositories, limiter }));
    router.use('/sellers', createSellersRouter({ repositories, limiter }));

    return router;
};

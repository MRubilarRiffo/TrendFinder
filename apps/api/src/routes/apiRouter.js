import { Router } from 'express';
import { createSalesRouter } from './salesRoute.js';
import { createProductsRouter } from './productsRoute.js';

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

    router.use('/sales', createSalesRouter({ repositories, limiter }));
    router.use('/products', createProductsRouter({ repositories, limiter }));

    return router;
};

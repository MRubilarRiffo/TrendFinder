import { Router } from 'express';
import { createSellersController } from '../controllers/sellersController.js';

/**
 * Registra las rutas de /api/sellers.
 *
 * @param {object} options
 * @param {object} options.repositories
 * @param {import('express').RequestHandler} options.limiter
 * @returns {import('express').Router}
 */
export const createSellersRouter = ({ repositories, limiter }) => {
    const router = Router();
    const { getSellers, getSellerById, getSellerProducts } = createSellersController(repositories);

    router.get('/', limiter, getSellers);
    router.get('/:id/products', limiter, getSellerProducts);
    router.get('/:id', limiter, getSellerById);

    return router;
};

import { Router } from 'express';
import { createProductsController } from '../controllers/productsController.js';

/**
 * Registra las rutas de /api/products (las estáticas preceden a la ruta parametrizada :id).
 *
 * @param {object} options
 * @param {object} options.repositories
 * @param {import('express').RequestHandler} options.limiter
 * @returns {import('express').Router}
 */
export const createProductsRouter = ({ repositories, limiter }) => {
    const router = Router();
    const { search, getLatest, getStats } = createProductsController(repositories);

    router.get('/search', limiter, search);
    router.get('/latest', limiter, getLatest);
    router.get('/stats/:id', limiter, getStats);

    return router;
};

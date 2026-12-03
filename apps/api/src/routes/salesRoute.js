import { Router } from 'express';
import { createSalesController } from '../controllers/salesController.js';

/**
 * Registra las rutas de /api/sales.
 *
 * @param {object} options
 * @param {object} options.repositories
 * @param {import('express').RequestHandler} options.limiter
 * @returns {import('express').Router}
 */
export const createSalesRouter = ({ repositories, limiter }) => {
    const router = Router();
    const { getSalesStats } = createSalesController(repositories);

    router.get('/', limiter, getSalesStats);

    return router;
};

import { Router } from 'express';
import { createConfigController } from '../controllers/configController.js';

/**
 * Registra las rutas de /api/config.
 *
 * @param {object} options
 * @param {import('express').RequestHandler} options.limiter
 * @returns {import('express').Router}
 */
export const createConfigRouter = ({ limiter }) => {
    const router = Router();
    const { getFinancialDefaultsConfig } = createConfigController();

    router.get('/financial-defaults', limiter, getFinancialDefaultsConfig);

    return router;
};

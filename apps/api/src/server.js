import express from 'express';
import morgan from 'morgan';
import cors from 'cors';
import helmet from 'helmet';
import { createApiRouter } from './routes/apiRouter.js';
import { createErrorMiddleware } from './middleware/errorMiddleware.js';
import { createLimiterMiddleware } from './middleware/limiterMiddleware.js';

const HELMET_CONFIG = {
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    hsts: {
        maxAge: 31536000,
        includeSubDomains: true,
        preload: true
    }
};

/**
 * Crea la aplicación Express 5 configurada con middlewares de seguridad,
 * rutas bajo /api, respuesta 404 en JSON y manejo sanitizado de errores.
 *
 * @param {object} options
 * @param {object} options.repositories
 * @param {string} [options.nodeEnv]
 * @param {Function} [options.logger]
 * @param {import('express').RequestHandler} [options.limiter]
 * @returns {import('express').Express}
 */
export const createServer = ({ repositories, nodeEnv, logger, limiter } = {}) => {
    if (!repositories) {
        throw new Error('repositories are required to create server');
    }

    const app = express();
    const effectiveEnv = nodeEnv ?? process.env.NODE_ENV;
    const rateLimiter =
        limiter ??
        createLimiterMiddleware({
            enabled: effectiveEnv !== 'test'
        });

    app.set('trust proxy', 1);

    app.use(morgan('dev', { skip: () => effectiveEnv === 'test' }));
    app.use(express.json());
    app.use(cors());
    app.use(helmet(HELMET_CONFIG));

    app.use('/api', createApiRouter({ repositories, limiter: rateLimiter }));

    app.use((_req, res) => {
        res.status(404).json({ success: false, error: 'Ruta no encontrada' });
    });

    app.use(createErrorMiddleware({ nodeEnv, logger }));

    return app;
};

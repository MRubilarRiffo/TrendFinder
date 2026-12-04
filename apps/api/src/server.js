import express from 'express';
import morgan from 'morgan';
import cors from 'cors';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { openApiSpec } from './docs/openApiSpec.js';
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
 * @param {boolean} [options.enableSwagger]
 * @returns {import('express').Express}
 */
export const createServer = ({ repositories, nodeEnv, logger, limiter, enableSwagger } = {}) => {
    if (!repositories) {
        throw new Error('repositories are required to create server');
    }

    const app = express();
    const effectiveEnv = nodeEnv ?? process.env.NODE_ENV;
    const shouldEnableSwagger =
        enableSwagger ?? (effectiveEnv !== 'production' || process.env.ENABLE_SWAGGER === 'true');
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

    if (shouldEnableSwagger) {
        app.get('/api/docs.json', (_req, res) => {
            res.status(200).json(openApiSpec);
        });
        app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));
    }

    app.use('/api', createApiRouter({ repositories, limiter: rateLimiter }));

    app.use((_req, res) => {
        res.status(404).json({ success: false, error: 'Ruta no encontrada' });
    });

    app.use(createErrorMiddleware({ nodeEnv, logger }));

    return app;
};

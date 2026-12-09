import express from 'express';
import morgan from 'morgan';
import cors from 'cors';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { createDatabase } from '@trendfinder/core/infra/database.js';
import { createRepositories } from '@trendfinder/core/infra/repositories/createRepositories.js';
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

/**
 * Crea un handler HTTP serverless que inicializa la base de datos y los repositorios
 * una sola vez de forma perezosa por instancia, compatible con Vercel Express.
 *
 * @param {object} [options]
 * @param {Function} [options.createDb]
 * @param {Function} [options.createRepos]
 * @param {NodeJS.ProcessEnv} [options.env]
 * @returns {(req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse) => Promise<void>}
 */
export const createServerlessHandler = ({
    createDb = createDatabase,
    createRepos = createRepositories,
    env = process.env
} = {}) => {
    let cachedAppPromise;

    const getApp = () => {
        if (!cachedAppPromise) {
            cachedAppPromise = Promise.resolve().then(() => {
                const db = createDb(env);
                const repositories = createRepos(db);
                return createServer({ repositories, nodeEnv: env.NODE_ENV });
            });
        }
        return cachedAppPromise;
    };

    return async (req, res) => {
        let app;
        try {
            app = await getApp();
        } catch (error) {
            cachedAppPromise = undefined;
            throw error;
        }

        await new Promise((resolve, reject) => {
            res.once('finish', resolve);
            res.once('close', resolve);
            app(req, res, (err) => {
                if (err) reject(err);
            });
        });
    };
};

export default createServerlessHandler();

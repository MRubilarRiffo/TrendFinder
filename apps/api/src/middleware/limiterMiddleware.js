import rateLimit from 'express-rate-limit';

const DEFAULT_WINDOW_MS = 15 * 60 * 1000;
const DEFAULT_MAX_REQUESTS = 50;

/**
 * Crea un middleware limitador de peticiones, omitido automáticamente cuando NODE_ENV === 'test'.
 *
 * @param {object} [options]
 * @param {boolean} [options.enabled]
 * @param {number} [options.windowMs=900000]
 * @param {number} [options.max=50]
 * @returns {import('express').RequestHandler}
 */
export const createLimiterMiddleware = ({
    enabled = process.env.NODE_ENV !== 'test',
    windowMs = DEFAULT_WINDOW_MS,
    max = DEFAULT_MAX_REQUESTS
} = {}) => {
    if (!enabled) {
        return (_req, _res, next) => next();
    }

    return rateLimit({
        windowMs,
        max,
        message: {
            status: 'failed',
            message: 'Demasiadas solicitudes desde esta IP, por favor inténtelo de nuevo más tarde.'
        },
        standardHeaders: true,
        legacyHeaders: false
    });
};

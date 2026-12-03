const resolveStatusCode = (error) => {
    if (Number.isInteger(error?.statusCode)) return error.statusCode;
    if (Number.isInteger(error?.status)) return error.status;
    return 500;
};

/**
 * Crea un middleware de errores para Express que preserva el statusCode de DomainError
 * y sanitiza los mensajes de error 5xx en producción.
 *
 * @param {object} [options]
 * @param {string} [options.nodeEnv]
 * @param {Function} [options.logger]
 * @returns {import('express').ErrorRequestHandler}
 */
export const createErrorMiddleware = ({ nodeEnv, logger } = {}) => {
    const log =
        logger ||
        ((message) => {
            if ((nodeEnv ?? process.env.NODE_ENV) !== 'test') {
                console.error(message);
            }
        });

    return (error, _req, res, _next) => {
        const currentEnv = nodeEnv ?? process.env.NODE_ENV;
        const statusCode = resolveStatusCode(error);

        log(`[API Error] ${statusCode}: ${error?.message || 'Unknown error'}`);

        const errorMessage =
            statusCode >= 500 && currentEnv === 'production'
                ? 'Error interno del servidor'
                : error?.message || 'Error interno del servidor';

        if (error?.validationErrors && statusCode < 500) {
            return res.status(statusCode).json({
                success: false,
                error: errorMessage,
                validationErrors: error.validationErrors
            });
        }

        return res.status(statusCode).json({
            success: false,
            error: errorMessage
        });
    };
};

import { describe, it, expect, vi } from 'vitest';
import { ValidationError } from '@trendfinder/core/domain/errors/ValidationError.js';
import { NotFoundError } from '@trendfinder/core/domain/errors/NotFoundError.js';
import { DomainError } from '@trendfinder/core/domain/errors/DomainError.js';
import { createErrorMiddleware } from '../../src/middleware/errorMiddleware.js';

const createMockRes = () => {
    const res = {
        statusCode: null,
        body: null,
        status(code) {
            this.statusCode = code;
            return this;
        },
        json(payload) {
            this.body = payload;
            return this;
        }
    };
    return res;
};

describe('errorMiddleware', () => {
    it('maps ValidationError (400) and NotFoundError (404) statusCodes cleanly', () => {
        const middleware = createErrorMiddleware({ nodeEnv: 'production', logger: vi.fn() });

        const res400 = createMockRes();
        middleware(new ValidationError('Campo inválido'), {}, res400, vi.fn());
        expect(res400.statusCode).toBe(400);
        expect(res400.body).toEqual({ success: false, error: 'Campo inválido' });

        const res404 = createMockRes();
        middleware(new NotFoundError('Producto no encontrado'), {}, res404, vi.fn());
        expect(res404.statusCode).toBe(404);
        expect(res404.body).toEqual({ success: false, error: 'Producto no encontrado' });
    });

    it('sanitizes 500 error messages in production to prevent internal/DB leaks', () => {
        const logger = vi.fn();
        const middleware = createErrorMiddleware({ nodeEnv: 'production', logger });
        const res = createMockRes();

        middleware(new Error('ER_ACCESS_DENIED_ERROR: secret password'), {}, res, vi.fn());

        expect(res.statusCode).toBe(500);
        expect(res.body).toEqual({ success: false, error: 'Error interno del servidor' });
        expect(logger).toHaveBeenCalledOnce();
    });

    it('exposes error message for 500 in non-production while still handling DomainError statusCode', () => {
        const middleware = createErrorMiddleware({ nodeEnv: 'development', logger: vi.fn() });

        const resDomain = createMockRes();
        middleware(new DomainError('Missing dependency', 503), {}, resDomain, vi.fn());
        expect(resDomain.statusCode).toBe(503);
        expect(resDomain.body).toEqual({ success: false, error: 'Missing dependency' });

        const res500 = createMockRes();
        middleware(new Error('Detailed dev error'), {}, res500, vi.fn());
        expect(res500.statusCode).toBe(500);
        expect(res500.body).toEqual({ success: false, error: 'Detailed dev error' });
    });

    it('includes validationErrors for 4xx errors and supports error.status fallback', () => {
        const middleware = createErrorMiddleware({ nodeEnv: 'production', logger: vi.fn() });
        const res = createMockRes();
        const errorWithStatus = Object.assign(new Error('Datos inválidos'), {
            status: 422,
            validationErrors: [{ field: 'limit', message: 'Debe ser positivo' }]
        });

        middleware(errorWithStatus, {}, res, vi.fn());

        expect(res.statusCode).toBe(422);
        expect(res.body).toEqual({
            success: false,
            error: 'Datos inválidos',
            validationErrors: [{ field: 'limit', message: 'Debe ser positivo' }]
        });
    });
});

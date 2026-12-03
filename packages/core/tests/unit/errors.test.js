import { describe, it, expect } from 'vitest';
import { DomainError } from '../../src/domain/errors/DomainError.js';
import { ValidationError } from '../../src/domain/errors/ValidationError.js';
import { NotFoundError } from '../../src/domain/errors/NotFoundError.js';

describe('Domain Errors', () => {
    it('DomainError extends Error with default statusCode 500 and optional details', () => {
        const err = new DomainError('Something broke', 503, { reason: 'timeout' });
        expect(err).toBeInstanceOf(Error);
        expect(err).toBeInstanceOf(DomainError);
        expect(err.name).toBe('DomainError');
        expect(err.message).toBe('Something broke');
        expect(err.statusCode).toBe(503);
        expect(err.details).toEqual({ reason: 'timeout' });
    });

    it('ValidationError sets statusCode = 400', () => {
        const err = new ValidationError('Invalid input', { field: 'days' });
        expect(err).toBeInstanceOf(Error);
        expect(err).toBeInstanceOf(DomainError);
        expect(err).toBeInstanceOf(ValidationError);
        expect(err.name).toBe('ValidationError');
        expect(err.statusCode).toBe(400);
        expect(err.details).toEqual({ field: 'days' });
    });

    it('NotFoundError sets statusCode = 404', () => {
        const err = new NotFoundError('Product not found');
        expect(err).toBeInstanceOf(Error);
        expect(err).toBeInstanceOf(DomainError);
        expect(err).toBeInstanceOf(NotFoundError);
        expect(err.name).toBe('NotFoundError');
        expect(err.statusCode).toBe(404);
    });
});

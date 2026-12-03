import { DomainError } from './DomainError.js';

/**
 * Error lanzado cuando no se encuentra una entidad de dominio solicitada (equivalente HTTP 404).
 */
export class NotFoundError extends DomainError {
    constructor(message = 'Resource not found', details = null) {
        super(message, 404, details);
    }
}

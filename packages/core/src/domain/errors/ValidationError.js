import { DomainError } from './DomainError.js';

/**
 * Error lanzado cuando falla la validación de entradas o invariantes de dominio (equivalente HTTP 400).
 */
export class ValidationError extends DomainError {
    constructor(message = 'Validation failed', details = null) {
        super(message, 400, details);
    }
}

/**
 * Error base para todas las excepciones de nivel de dominio.
 */
export class DomainError extends Error {
    constructor(message, statusCode = 500, details = null) {
        super(message);
        this.name = this.constructor.name;
        this.statusCode = statusCode;
        if (details !== null && details !== undefined) {
            this.details = details;
        }
    }
}

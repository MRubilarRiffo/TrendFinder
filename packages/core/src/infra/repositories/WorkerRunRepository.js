/**
 * Adaptador de persistencia para registrar y consultar ejecuciones de workers en WorkerRuns.
 */
export class WorkerRunRepository {
    constructor({ WorkerRun }) {
        this.WorkerRun = WorkerRun;
    }

    /**
     * Crea un registro de ejecución en estado running.
     * @param {string} workerName Nombre identificador del worker.
     * @param {Date} [startedAt=new Date()] Marca temporal de inicio.
     * @returns {Promise<object>}
     */
    async startRun(workerName, startedAt = new Date()) {
        return this.WorkerRun.create({
            workerName,
            status: 'running',
            startedAt
        });
    }

    /**
     * Marca una ejecución como finalizada exitosamente.
     * @param {number} runId Identificador de la ejecución.
     * @param {Date} [finishedAt=new Date()] Marca temporal de cierre.
     * @returns {Promise<object|null>}
     */
    async finishRun(runId, finishedAt = new Date()) {
        await this.WorkerRun.update(
            { status: 'finished', finishedAt, errorMessage: null },
            { where: { id: runId } }
        );
        return this.WorkerRun.findByPk(runId);
    }

    /**
     * Marca una ejecución como fallida registrando el mensaje de error.
     * @param {number} runId Identificador de la ejecución.
     * @param {string} errorMessage Detalle del fallo ocurrido.
     * @param {Date} [finishedAt=new Date()] Marca temporal de cierre.
     * @returns {Promise<object|null>}
     */
    async failRun(runId, errorMessage, finishedAt = new Date()) {
        await this.WorkerRun.update(
            {
                status: 'failed',
                finishedAt,
                errorMessage: errorMessage ? String(errorMessage) : 'Unknown error'
            },
            { where: { id: runId } }
        );
        return this.WorkerRun.findByPk(runId);
    }

    async getLastFinishedRun(workerName) {
        return this.WorkerRun.findOne({
            where: {
                workerName,
                status: 'finished'
            },
            order: [
                ['finishedAt', 'DESC'],
                ['id', 'DESC']
            ]
        });
    }
}

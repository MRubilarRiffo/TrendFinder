import { DataTypes } from 'sequelize';

/**
 * Define el modelo Sequelize para WorkerRuns, persistiendo el historial de ejecuciones de workers.
 */
export const defineWorkerRun = (sequelize) =>
    sequelize.define(
        'WorkerRun',
        {
            id: {
                type: DataTypes.INTEGER,
                primaryKey: true,
                autoIncrement: true
            },
            workerName: {
                type: DataTypes.STRING,
                allowNull: false
            },
            status: {
                type: DataTypes.ENUM('running', 'finished', 'failed'),
                allowNull: false,
                defaultValue: 'running'
            },
            startedAt: {
                type: DataTypes.DATE,
                allowNull: false,
                defaultValue: DataTypes.NOW
            },
            finishedAt: {
                type: DataTypes.DATE,
                allowNull: true
            },
            errorMessage: {
                type: DataTypes.TEXT,
                allowNull: true
            }
        },
        {
            timestamps: true,
            indexes: [
                { fields: ['workerName', 'status', 'finishedAt'] }
            ]
        }
    );

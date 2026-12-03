import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { executeTrackedWorker, isMainModule, runCliMain, sleep } from '../../src/shared/workerLifecycle.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WORKERS_SRC_DIR = path.resolve(__dirname, '../../src');

const listFilesRecursively = (dirPath) => {
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    return entries.flatMap((entry) => {
        const fullPath = path.join(dirPath, entry.name);
        return entry.isDirectory() ? listFilesRecursively(fullPath) : [fullPath];
    });
};

const createMockDb = ({ runId = 42, createImpl, updateImpl } = {}) => ({
    conn: {
        close: vi.fn().mockResolvedValue()
    },
    WorkerRun: {
        create: createImpl ?? vi.fn().mockResolvedValue({ id: runId }),
        update: updateImpl ?? vi.fn().mockResolvedValue([1]),
        findByPk: vi.fn().mockResolvedValue({ id: runId, status: 'finished' })
    }
});

describe('workerLifecycle (WorkerRuns lifecycle, CLI helpers y guardrails)', () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    it('executeTrackedWorker registra inicio/fin, retorna resultado y cierra db.conn en finally', async () => {
        const mockDb = createMockDb({ runId: 101 });
        const createDb = vi.fn(() => mockDb);
        const now = new Date('2026-04-01T12:00:00.000Z');
        const task = vi.fn().mockResolvedValue({ synced: 15 });

        const result = await executeTrackedWorker({
            env: { DB_NAME: 'trendfinder_test' },
            createDb,
            workerName: 'scraper',
            now,
            tag: 'SCRAPER',
            logger: { info: vi.fn(), error: vi.fn() },
            task
        });

        expect(createDb).toHaveBeenCalledWith({ DB_NAME: 'trendfinder_test' });
        expect(mockDb.WorkerRun.create).toHaveBeenCalledWith({
            workerName: 'scraper',
            status: 'running',
            startedAt: now
        });
        expect(task).toHaveBeenCalledWith(
            expect.objectContaining({
                db: mockDb,
                repositories: expect.objectContaining({
                    workerRunRepository: expect.any(Object)
                })
            })
        );
        expect(mockDb.WorkerRun.update).toHaveBeenCalledWith(
            { status: 'finished', finishedAt: expect.any(Date), errorMessage: null },
            { where: { id: 101 } }
        );
        expect(mockDb.conn.close).toHaveBeenCalledTimes(1);
        expect(result).toEqual({
            runId: 101,
            status: 'finished',
            synced: 15
        });
    });

    it('executeTrackedWorker no cierra injectedDb por defecto cuando closeDb es falso', async () => {
        const injectedDb = createMockDb({ runId: 55 });

        await executeTrackedWorker({
            injectedDb,
            workerName: 'snapshots',
            tag: 'SNAPSHOTS',
            task: async () => ({ processed: 3 })
        });

        expect(injectedDb.conn.close).not.toHaveBeenCalled();
    });

    it('executeTrackedWorker persiste failRun y cierra db.conn en finally cuando task falla', async () => {
        const mockDb = createMockDb({ runId: 77 });
        const createDb = vi.fn(() => mockDb);

        await expect(
            executeTrackedWorker({
                createDb,
                workerName: 'scraper',
                tag: 'SCRAPER',
                logger: { info: vi.fn(), error: vi.fn() },
                task: async () => {
                    throw new Error('Dropi network timeout');
                }
            })
        ).rejects.toThrow('Dropi network timeout');

        expect(mockDb.WorkerRun.update).toHaveBeenCalledWith(
            expect.objectContaining({
                status: 'failed',
                finishedAt: expect.any(Date),
                errorMessage: 'Dropi network timeout'
            }),
            { where: { id: 77 } }
        );
        expect(mockDb.conn.close).toHaveBeenCalledTimes(1);
    });

    it('executeTrackedWorker registra error secundario si failRun falla y aún así cierra db.conn', async () => {
        const mockDb = createMockDb({
            runId: 88,
            updateImpl: vi.fn().mockRejectedValue(new Error('DB connection lost'))
        });
        const logger = { info: vi.fn(), error: vi.fn() };

        await expect(
            executeTrackedWorker({
                injectedDb: mockDb,
                closeDb: true,
                workerName: 'scraper',
                tag: 'SCRAPER',
                logger,
                task: async () => {
                    throw new Error('Primary task failure');
                }
            })
        ).rejects.toThrow('Primary task failure');

        expect(logger.error).toHaveBeenCalledWith(
            '[SCRAPER] Unable to persist WorkerRun failure: DB connection lost'
        );
        expect(mockDb.conn.close).toHaveBeenCalledTimes(1);
    });

    it('isMainModule detecta coincidencia exacta entre import.meta.url y argv1', () => {
        expect(isMainModule(import.meta.url, __filename)).toBe(true);
        expect(isMainModule(import.meta.url, path.join(__dirname, 'other.test.js'))).toBe(false);
        expect(isMainModule(import.meta.url, undefined)).toBe(false);
    });

    it('runCliMain invoca exitFn(0) en éxito y exitFn(1) en fallo', async () => {
        const logger = { info: vi.fn(), error: vi.fn() };
        const exitSuccess = vi.fn();
        const runnerOk = vi.fn().mockResolvedValue({ runId: 12 });

        await runCliMain({
            tag: 'SCRAPER',
            runner: runnerOk,
            exitFn: exitSuccess,
            logger,
            options: { dryRun: true }
        });

        expect(runnerOk).toHaveBeenCalledWith({ logger, dryRun: true });
        expect(logger.info).toHaveBeenCalledWith('[SCRAPER] Completed run #12 successfully.');
        expect(exitSuccess).toHaveBeenCalledWith(0);

        const exitFailure = vi.fn();
        const runnerFail = vi.fn().mockRejectedValue(new Error('Boom'));

        await runCliMain({
            tag: 'SNAPSHOTS',
            runner: runnerFail,
            exitFn: exitFailure,
            logger
        });

        expect(logger.error).toHaveBeenCalledWith('[SNAPSHOTS] Fatal error: Boom');
        expect(exitFailure).toHaveBeenCalledWith(1);
    });

    it('sleep resuelve tras esperar los milisegundos indicados', async () => {
        vi.useFakeTimers();
        const resolved = vi.fn();

        const promise = sleep(250).then(resolved);
        await vi.advanceTimersByTimeAsync(249);
        expect(resolved).not.toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(1);
        await promise;
        expect(resolved).toHaveBeenCalledTimes(1);
    });

    it('guardrail: cero archivos index.js y cero referencias prohibidas en apps/workers/src/', () => {
        const srcFiles = listFilesRecursively(WORKERS_SRC_DIR);
        const indexFiles = srcFiles.filter((filePath) => path.basename(filePath) === 'index.js');
        expect(indexFiles).toEqual([]);

        const forbiddenPatterns = [/\bdotenv\b/i, /\blockManager\b/i, /\bbot_state\b/i, /\.lock\b/i];

        for (const filePath of srcFiles) {
            if (!filePath.endsWith('.js')) continue;
            const content = fs.readFileSync(filePath, 'utf-8');
            for (const pattern of forbiddenPatterns) {
                expect(content, `Forbidden reference ${pattern} found in ${filePath}`).not.toMatch(pattern);
            }
        }
    });
});

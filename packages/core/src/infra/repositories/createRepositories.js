import { SalesRepository } from './SalesRepository.js';
import { SalesSnapshotRepository } from './SalesSnapshotRepository.js';
import { ProductPerformanceRepository } from './ProductPerformanceRepository.js';
import { ProductCatalogueRepository } from './ProductCatalogueRepository.js';
import { ProductSearchRepository } from './ProductSearchRepository.js';
import { InventoryRepository } from './InventoryRepository.js';
import { WorkerRunRepository } from './WorkerRunRepository.js';

/**
 * Instancia todos los repositorios vinculados al contexto de base de datos dado.
 * @param {object} db Contexto de base de datos devuelto por createDatabase.
 * @returns {object} Repositorios listos para inyectar en casos de uso.
 */
export const createRepositories = (db) => ({
    salesRepository: new SalesRepository(db),
    salesSnapshotRepository: new SalesSnapshotRepository(db),
    productPerformanceRepository: new ProductPerformanceRepository(db),
    productCatalogueRepository: new ProductCatalogueRepository(db),
    productSearchRepository: new ProductSearchRepository(db),
    inventoryRepository: new InventoryRepository(db),
    workerRunRepository: new WorkerRunRepository(db)
});

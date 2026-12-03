# `@trendfinder/core`

Paquete central del monorepo **TrendFinder**. Implementa la lógica de negocio pura (algoritmo **DropScore**, cálculos financieros COD/prepago, casos de uso de analítica e ingesta) y los adaptadores de persistencia con **Sequelize v6** bajo **Clean Architecture / Arquitectura Hexagonal**.

---

## Stack y Requisitos

- **Node.js**: `>= 24.x` (ESM nativo `"type": "module"`, sin `dotenv`)
- **ORM**: `sequelize` (`^6.37.8`) + `pg` / `pg-hstore` (PostgreSQL 19 como única base de datos)
- **Testing**: `vitest` (unitarios en memoria + integración contra PostgreSQL 19 vía `.env.test`)

---

## Estructura del Paquete

```text
packages/core/
├── AGENTS.md                        # Reglas del agente para este paquete
├── package.json                     # Subpath exports (./domain/*, ./infra/*)
├── vitest.config.js                 # Configuración Vitest (environment: node)
├── src/
│   ├── domain/                      # Núcleo puro sin archivos barrel (index.js)
│   │   ├── errors/                  # DomainError, ValidationError, NotFoundError
│   │   ├── math/                    # salesCalculations, financialCalculations, formatPrice
│   │   └── useCases/                # Casos de uso puros y helpers internos (shared/)
│   └── infra/                       # Adaptadores Sequelize sin archivos barrel (index.js)
│       ├── config/dbConfig.js       # Carga fail-fast de DB_* desde process.env
│       ├── database.js              # Inicialización de Sequelize, modelos y relaciones
│       ├── models/                  # Product, Stock, Category, ProductSale, SalesSnapshot, WorkerRun
│       ├── repositories/            # Repositorios Sequelize + fábrica createRepositories.js
│       └── seeders/                 # seedDatabase() y runSeed.js (carga masiva optimizada)
└── tests/
    ├── unit/                        # Tests puros sin base de datos + domainPurity.test.js
    └── integration/                 # Tests contra PostgreSQL 19 (.env.test) + publicExports.test.js
```

---

## Subpath Exports (`package.json`)

El paquete elimina los archivos barrel (`index.js`) y expone únicamente rutas explícitas por submódulo con extensión `.js`:

```json
"exports": {
  "./domain/*": "./src/domain/*",
  "./infra/*": "./src/infra/*"
}
```

1. **`@trendfinder/core/domain/*`**:
   - **Errores**: `@trendfinder/core/domain/errors/{DomainError,ValidationError,NotFoundError}.js`.
   - **Matemáticas**: `@trendfinder/core/domain/math/{salesCalculations,financialCalculations,formatPrice}.js`.
   - **Casos de uso**: `@trendfinder/core/domain/useCases/{getSalesPerformance,getProductPerformance,getLatestProducts,searchProducts,syncInventoryBatch,buildSalesSnapshots}.js`.
   - **Compartidos**: `@trendfinder/core/domain/useCases/shared/{utcDate,validators,dropiNormalization,productMapper}.js`.
2. **`@trendfinder/core/infra/*`**:
   - **BD y configuración**: `@trendfinder/core/infra/config/dbConfig.js` (`loadDbConfig`), `@trendfinder/core/infra/database.js` (`createDatabase`). Las transacciones se gestionan directamente con `db.sequelize.transaction(...)` (sin `transactionHelper.js`).
   - **Modelos**: `@trendfinder/core/infra/models/{Product,Stock,Category,ProductSale,SalesSnapshot,WorkerRun}.js`.
   - **Repositorios y fábrica**: `@trendfinder/core/infra/repositories/createRepositories.js` (`createRepositories`) y cada repositorio individual (`SalesRepository` sin `createBulkSales`, `SalesSnapshotRepository`, `ProductPerformanceRepository`, `ProductCatalogueRepository`, `ProductSearchRepository`, `InventoryRepository`, `WorkerRunRepository`).
   - **Seeders**: `@trendfinder/core/infra/seeders/{seedDatabase,runSeed}.js`.

---

## Base de Datos (PostgreSQL 19) y Modelos

- **Única Fuente de Verdad (`PostgreSQL 19`)**: Conecta a PostgreSQL 19 usando `DB_HOST`, `DB_PORT` (defecto `5432`), `DB_NAME`, `DB_USER`, `DB_PASSWORD` y `DB_SSL=true` opcional. Falla inmediatamente (*fail-fast*) al arrancar si falta alguna variable obligatoria en cualquier entorno (incluyendo `test` vía `.env.test`).
- **Tablas**:
  - 6 tablas compatibles con el esquema histórico de Dropi: `Products`, `Stocks`, `Categories`, `ProductCategory` (tabla pivote), `ProductSales`, `SalesSnapshots`.
  - Nueva tabla `WorkerRuns`: registra `workerName`, `status` (`running` | `finished` | `failed`), `startedAt`, `finishedAt` y `errorMessage`, reemplazando por completo el antiguo archivo local `bot_state.json`.

---

## Uso Básico

```javascript
import { createDatabase } from '@trendfinder/core/infra/database.js';
import { createRepositories } from '@trendfinder/core/infra/repositories/createRepositories.js';
import { getSalesPerformance } from '@trendfinder/core/domain/useCases/getSalesPerformance.js';

const db = createDatabase(process.env);
const repositories = createRepositories(db);

const result = await getSalesPerformance(
    { days: 7, sortBy: 'profit', limit: 10 },
    repositories
);
```

---

## Seeder Masivo Optimizado

Genera datos realistas (productos en los 7 países, stock, categorías, historial diario de ventas, snapshots 1/7/30d pre-calculados con Winsorización y `WorkerRuns`) en **una sola transacción** e inserciones por lotes (`validate: false`, `hooks: false`):

```powershell
# Windows PowerShell (desde la raíz)
npm.cmd run seed
npm.cmd run seed -- --products=5000 --days=30 --batch=5000 --reset
```

```bash
# Linux / macOS
npm run seed -- --products=5000 --days=30 --batch=5000 --reset
```

Variables opcionales: `SEED_PRODUCTS` (`2000`), `SEED_DAYS` (`30`), `SEED_BATCH_SIZE` (`5000`), `SEED_RESET` (`false`), `SEED_RANDOM_SEED` (`42`).

---

## Ejecutar Pruebas

Desde la raíz del monorepo:

```powershell
# Windows PowerShell
npm.cmd run test:core
```

```bash
# Linux / macOS
npm run test:core
```

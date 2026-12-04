# Guía del Agente — `@trendfinder/core` (`packages/core/`)

Este archivo define las reglas arquitectónicas, fronteras hexagonales y estándares de calidad para el paquete compartido `@trendfinder/core`.

---

## 📌 Propósito y Alcance

`@trendfinder/core` concentra el núcleo de negocio y la capa de persistencia compartida entre `@trendfinder/api` (`apps/api`) y `@trendfinder/workers` (`apps/workers`).

- **Entorno**: Node.js `24+` en **JavaScript ESM** (`"type": "module"`).
- **Carga de entorno**: Variables leídas directamente desde `process.env` (soporte nativo de Node 24 con `--env-file=.env` / `--env-file-if-exists=.env`). **PROHIBIDO** importar `dotenv`.
- **Testing**: **Vitest** (`npm.cmd run test:core` en Windows PowerShell o `npm run test:core` en Linux).

---

## 🏛️ Arquitectura Hexagonal y Fronteras Estrictas

```text
packages/core/src/
├── domain/                            # NÚCLEO PURO (0 dependencias de frameworks o I/O, sin index.js)
│   ├── errors/                        # DomainError, ValidationError (400), NotFoundError (404)
│   ├── math/                          # salesCalculations (DropScore, calculatePerformanceRate), financialCalculations (FINANCIAL_PARAM_KEYS, DEFAULT_FINANCIAL_PARAMS, parseFinancialParams), formatPrice
│   └── useCases/                      # Casos de uso (incl. getFinancialDefaults.js) y shared/ (utcDate, validators, dropiNormalization, productMapper)
└── infra/                             # DRIVEN ADAPTERS (Sequelize v6 + PostgreSQL 19, sin index.js)
    ├── config/dbConfig.js             # loadDbConfig() con fail-fast en todos los entornos
    ├── database.js                    # createDatabase() con registro explícito de modelos y asociaciones
    ├── models/                        # 6 tablas Dropi + WorkerRun (reemplazo de bot_state.json)
    ├── repositories/                  # Adaptadores SQL con proyección mínima + sqlProjections.js + createRepositories.js
    └── seeders/                       # seedDatabase() y runSeed.js (carga masiva por lotes)
```

### Reglas Inquebrantables de `src/domain/`
Verificadas automáticamente por `tests/unit/domainPurity.test.js`:
1. **Pureza Total**: **PROHIBIDO** importar `sequelize`, `express`, `axios`, `fs`/`node:fs`, `path`/`node:path`, `dotenv`, `pg`, `pg-hstore`, `sqlite3` o cualquier módulo de `src/infra/`.
2. **Sin CommonJS ni Barrels `index.js`**: **PROHIBIDO** usar `require()` o archivos `index.js` bajo `src/`. Todo el código usa `import`/`export` ESM con extensiones `.js` explícitas.
3. **Sin Transporte HTTP ni Cursores Base64**:
   - Los casos de uso reciben objetos limpios y dependencias inyectadas (repositorios), y retornan DTOs de dominio o lanzan `DomainError` / `ValidationError` / `NotFoundError`.
   - La codificación/decodificación Base64 de cursores pertenece exclusivamente a la capa HTTP (`apps/api`).
4. **Separación Estricta de Fuentes en `getSalesPerformance`**:
   - Periodos estándar (`VALID_SALES_PERIODS = [1, 7, 30]`): leen **únicamente** desde `SalesSnapshotRepository`.
   - Rangos personalizados (`startDate`, `endDate`): leen **únicamente** desde `SalesRepository` (`ProductSale`).
   - **PROHIBIDO** hacer fallback silencioso entre ambas fuentes.
5. **Parámetros Financieros Canónicos y Validación Estricta**:
   - `financialCalculations.js` exporta las 9 claves canónicas `FINANCIAL_PARAM_KEYS` y `DEFAULT_FINANCIAL_PARAMS` congelado (`Object.freeze`).
   - `parseFinancialParams` rechaza con `ValidationError` valores no numéricos, con caracteres residuales, no finitos, negativos, `commissionPctPrepaid >= 1` o `deliveryRatePctCod <= 0 || deliveryRatePctCod > 1` (cero alias heredados, cero fallback silencioso).
   - `getFinancialDefaults.js` expone `{ ...DEFAULT_FINANCIAL_PARAMS }` como única fuente de verdad.
   - `productMapper.js` separa `mapLatestProduct` (catálogo mínimo sin cálculo financiero), `mapSearchProduct` y `buildSalesPerformanceRow`.
6. **Sin Candados ni Estado en Disco**:
   - **PROHIBIDO** referenciar `lockManager`, archivos `*.lock` o `bot_state.json`.
   - `syncInventoryBatch` usa `WorkerRunRepository.getLastFinishedRun(workerName)` en base de datos para la redistribución retroactiva tras inactividad.

### Reglas de `src/infra/`
1. **Fail-Fast en `loadDbConfig` (Única Verdad PostgreSQL 19)**:
   - Exige `DB_HOST`, `DB_NAME`, `DB_USER` y `DB_PASSWORD` (y valida `DB_PORT`, defecto `5432`, más `DB_SSL` opcional) en todos los entornos, lanzando un `Error` explícito si faltan. Sin SQLite ni condicionales de dialecto.
2. **Registro Explícito de Modelos (`createDatabase`)**:
   - No usar escaneos dinámicos de sistema de archivos (`fs.readdirSync`). Todos los modelos (`Product`, `Stock`, `Category`, `ProductSale`, `SalesSnapshot`, `WorkerRun`) y sus relaciones se registran explícitamente en `database.js`.
   - Las transacciones se ejecutan directamente con `db.sequelize.transaction(...)` (sin módulo `transactionHelper.js`).
3. **Repositorios, Proyecciones Mínimas y Queries Nativas PostgreSQL 19**:
   - Usar `DataTypes.JSONB` en `SalesSnapshot.dailySales`, `Op.iLike` en búsquedas, `TO_CHAR("saleDate" AT TIME ZONE 'UTC', 'YYYY-MM-DD')` en agregación diaria e identificadores camelCase entre comillas dobles.
   - Todos los repositorios de lectura (`ProductCatalogueRepository`, `ProductSearchRepository`, `ProductPerformanceRepository`, `SalesSnapshotRepository`, `SalesRepository`) seleccionan únicamente columnas mínimas requeridas y extraen solo la primera imagen mediante `primaryImageAttribute(this.sequelize, 'Product')` (`src/infra/repositories/sqlProjections.js`: `NULLIF(BTRIM(SPLIT_PART("<alias>"."image", ',', 1)), '')`).
   - `createRepositories(db)` vive en `src/infra/repositories/createRepositories.js` e inyecta `sequelize` en todos los repositorios que requieren proyecciones SQL.
   - `SalesRepository` expone ingesta individual (`createSale`) y consultas analíticas (sin `createBulkSales`; usar `db.ProductSale.bulkCreate` directamente para inserciones masivas).

---

## 📦 Subpath Exports (`package.json`)

`@trendfinder/core` no expone barrels raíz ni `index.js`. Toda importación debe usar subpath exports explícitos con extensión `.js`:

- **`@trendfinder/core/domain/*`** (`./src/domain/*`):
  - Errores: `domain/errors/DomainError.js`, `domain/errors/ValidationError.js`, `domain/errors/NotFoundError.js`
  - Matemáticas: `domain/math/salesCalculations.js`, `domain/math/financialCalculations.js`, `domain/math/formatPrice.js`
  - Casos de uso: `domain/useCases/getFinancialDefaults.js`, `domain/useCases/getSalesPerformance.js`, `domain/useCases/getProductPerformance.js`, `domain/useCases/getLatestProducts.js`, `domain/useCases/searchProducts.js`, `domain/useCases/syncInventoryBatch.js`, `domain/useCases/buildSalesSnapshots.js`
  - Utilidades compartidas: `domain/useCases/shared/utcDate.js`, `domain/useCases/shared/validators.js`, `domain/useCases/shared/dropiNormalization.js`, `domain/useCases/shared/productMapper.js`
- **`@trendfinder/core/infra/*`** (`./src/infra/*`):
  - Configuración y BD: `infra/config/dbConfig.js` (`loadDbConfig`), `infra/database.js` (`createDatabase`)
  - Modelos: `infra/models/Product.js`, `infra/models/Stock.js`, `infra/models/Category.js`, `infra/models/ProductSale.js`, `infra/models/SalesSnapshot.js`, `infra/models/WorkerRun.js`
  - Repositorios y fábrica: `infra/repositories/sqlProjections.js` (`primaryImageAttribute`), `infra/repositories/createRepositories.js` (`createRepositories`), `infra/repositories/SalesRepository.js`, `infra/repositories/SalesSnapshotRepository.js`, `infra/repositories/ProductPerformanceRepository.js`, `infra/repositories/ProductCatalogueRepository.js`, `infra/repositories/ProductSearchRepository.js`, `infra/repositories/InventoryRepository.js`, `infra/repositories/WorkerRunRepository.js`
  - Seeders: `infra/seeders/seedDatabase.js`, `infra/seeders/runSeed.js`

---

## 🧪 Flujo TDD y Verificación

- **Pruebas unitarias (`tests/unit/`)**: Prueban matemáticas, pureza de dominio y casos de uso con repositorios en memoria (0 acceso a BD).
- **Pruebas de integración (`tests/integration/`)**: Prueban `dbConfig`, `database`, repositorios, seeder, casos de uso reales contra PostgreSQL 19 (`trendfinder_test` configurado en `.env.test` en la raíz) e higiene de subpath exports (`publicExports.test.js`).
- **Ejecución**:
  - Windows PowerShell: `npm.cmd run test:core` (desde la raíz) o `npm.cmd test` (en `packages/core/`).
  - Linux / macOS: `npm run test:core` o `npm test`.

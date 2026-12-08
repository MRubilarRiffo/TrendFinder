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
    ├── models/                        # Product, ProductVariation, Stock, Category, ProductSale, WorkerRun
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
4. **Única Fuente de Verdad en `getSalesPerformance`**:
   - Tanto los periodos estándar (`VALID_SALES_PERIODS = [1, 7, 15, 30]`) como los rangos personalizados (`startDate`, `endDate`) leen **únicamente** desde `SalesRepository` (`ProductSales`), agregando en PostgreSQL.
   - `SalesSnapshots` fue eliminado por completo.
5. **Parámetros Financieros Canónicos y Validación Estricta**:
   - `financialCalculations.js` exporta las 9 claves canónicas `FINANCIAL_PARAM_KEYS` y `DEFAULT_FINANCIAL_PARAMS` congelado (`Object.freeze`).
   - `Product` no almacena precios sugeridos de Dropi: todos los precios sugeridos, `totalRevenue`, `totalProfit`, `performanceRate` y `DropScore` se calculan exclusivamente desde `Product.sale_price` (costo) + `financialParams`.
   - `parseFinancialParams` rechaza con `ValidationError` valores no numéricos, con caracteres residuales, no finitos, negativos, `commissionPctPrepaid >= 1` o `deliveryRatePctCod <= 0 || deliveryRatePctCod > 1`.
   - `getFinancialDefaults.js` expone `{ ...DEFAULT_FINANCIAL_PARAMS }` como única fuente de verdad.
6. **Variaciones Obligatorias y Categorías Reales de Dropi**:
   - Todo producto tiene siempre `>= 1` `ProductVariation` (simple o variable). `Product.sale_price` guarda el mínimo precio de venta positivo entre variaciones y `Stock.quantity` la suma de stock sin doble conteo de `warehouse_product`.
   - Categorías reales de Dropi sincronizadas en BD; `'Otros'` se usa únicamente cuando Dropi no envía categorías.
7. **Sin Candados ni Estado en Disco**:
   - **PROHIBIDO** referenciar `lockManager`, archivos `*.lock` o `bot_state.json`.
   - `syncInventoryBatch` acepta `lastFinishedRun` pre-cargado o consulta `WorkerRunRepository.getLastFinishedRun(workerName)` para redistribución retroactiva.

### Reglas de `src/infra/`
1. **Fail-Fast en `loadDbConfig` (Única Verdad PostgreSQL 19)**:
   - Exige `DB_HOST`, `DB_NAME`, `DB_USER` y `DB_PASSWORD` (y valida `DB_PORT`, defecto `5432`, más `DB_SSL` opcional) en todos los entornos.
2. **Registro Explícito de Modelos (`createDatabase`)**:
   - Registra explícitamente `Product` (con índice único compuesto `['dropiId', 'country']` y `url: TEXT`), `ProductVariation` (`attributes: JSONB`), `Stock`, `Category` (`name: unique`), `ProductSale` (índices en `saleDate` y `['ProductId', 'saleDate']`) y `WorkerRun`.
3. **Repositorios, Proyecciones Mínimas y Operaciones por Lotes**:
   - Todos los repositorios de lectura seleccionan columnas mínimas y extraen la primera imagen vía `primaryImageAttribute(this.sequelize, 'Product')`.
   - `InventoryRepository` ejecuta todas las mutaciones de sincronización en operaciones por lotes dentro de transacciones (cero N+1).

---

## 📦 Subpath Exports (`package.json`)

- **`@trendfinder/core/domain/*`** (`./src/domain/*`):
  - Errores: `domain/errors/DomainError.js`, `domain/errors/ValidationError.js`, `domain/errors/NotFoundError.js`
  - Matemáticas: `domain/math/salesCalculations.js`, `domain/math/financialCalculations.js`, `domain/math/formatPrice.js`
  - Casos de uso: `domain/useCases/getFinancialDefaults.js`, `domain/useCases/getSalesPerformance.js`, `domain/useCases/getProductPerformance.js`, `domain/useCases/getLatestProducts.js`, `domain/useCases/searchProducts.js`, `domain/useCases/syncInventoryBatch.js`
  - Utilidades compartidas: `domain/useCases/shared/utcDate.js`, `domain/useCases/shared/validators.js`, `domain/useCases/shared/dropiNormalization.js`, `domain/useCases/shared/productMapper.js`
- **`@trendfinder/core/infra/*`** (`./src/infra/*`):
  - Configuración y BD: `infra/config/dbConfig.js`, `infra/database.js`
  - Modelos: `infra/models/Product.js`, `infra/models/ProductVariation.js`, `infra/models/Stock.js`, `infra/models/Category.js`, `infra/models/ProductSale.js`, `infra/models/WorkerRun.js`
  - Repositorios y fábrica: `infra/repositories/sqlProjections.js`, `infra/repositories/createRepositories.js`, `infra/repositories/SalesRepository.js`, `infra/repositories/ProductPerformanceRepository.js`, `infra/repositories/ProductCatalogueRepository.js`, `infra/repositories/ProductSearchRepository.js`, `infra/repositories/InventoryRepository.js`, `infra/repositories/WorkerRunRepository.js`
  - Seeders: `infra/seeders/seedDatabase.js`, `infra/seeders/runSeed.js`

---

## 🧪 Verificación

- Windows PowerShell: `npm.cmd run test:core`
- Linux / macOS: `npm run test:core`

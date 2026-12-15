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
packages/core/
├── .sequelizerc                       # Rutas de config y migrations para sequelize-cli
└── src/
    ├── domain/                        # NÚCLEO PURO (0 dependencias de frameworks o I/O, sin index.js)
    │   ├── errors/                    # DomainError, ValidationError (400), NotFoundError (404)
    │   ├── math/                      # salesCalculations, financialCalculations, formatPrice
    │   └── useCases/                  # Casos de uso (incl. getFinancialDefaults, getSalesPerformance con sellerId y 8 sortBy, getSellers, getSellerDetails, searchProducts por cursor) y shared/ (utcDate, dateWindow, validators, dropiNormalization, productMapper)
    └── infra/                         # DRIVEN ADAPTERS (Sequelize v6 + PostgreSQL 19, sin index.js)
        ├── config/
        │   ├── dbConfig.js            # loadDbConfig() con fail-fast en todos los entornos
        │   └── sequelizeCliConfig.cjs # Configuración CJS fail-fast para sequelize-cli
        ├── migrations/                # Migraciones versionadas sequelize-cli (.cjs)
        ├── database.js                # createDatabase() con registro explícito de 7 modelos y asociaciones
        ├── models/                    # Product, Seller, ProductVariation, Stock, Category, ProductSale, WorkerRun
        ├── repositories/              # Adaptadores SQL con proyección mínima + sqlProjections.js + sqlSearch.js + SellerRepository.js + createRepositories.js
        └── seeders/                   # seedDatabase() y runSeed.js (carga masiva por lotes con vendedores sintéticos)
```

### Reglas Inquebrantables de `src/domain/`

Verificadas automáticamente por `tests/unit/domainPurity.test.js`:

1. **Pureza Total**: **PROHIBIDO** importar `sequelize`, `express`, `axios`, `fs`/`node:fs`, `path`/`node:path`, `dotenv`, `pg`, `pg-hstore`, `sqlite3` o cualquier módulo de `src/infra/`.
2. **Sin CommonJS ni Barrels `index.js`**: **PROHIBIDO** usar `require()` o archivos `index.js` bajo `src/`. Todo el código usa `import`/`export` ESM con extensiones `.js` explícitas.
3. **Sin Transporte HTTP ni Cursores Base64**:
    - Los casos de uso reciben objetos limpios y dependencias inyectadas (repositorios), y retornan DTOs de dominio o lanzan `DomainError` / `ValidationError` / `NotFoundError`.
    - `validators.js` valida cursores ya decodificados mediante `validateDecodedCursor(cursor, { allowStringValue })` (admitiendo strings acotados de `1..255` caracteres para ordenamientos alfabéticos como `name_asc`/`name_desc`). La codificación/decodificación Base64 pertenece exclusivamente a la capa HTTP (`apps/api`).
4. **Única Fuente de Verdad en `ProductSales` y Ventana Temporal Compartida (`dateWindow.js`)**:
    - `shared/dateWindow.js` centraliza `VALID_SALES_PERIODS = [1, 7, 15, 30]` y `resolveSalesWindow`, reutilizado por `getSalesPerformance`, `getSellers` y `getSellerDetails`.
    - Tanto los periodos estándar como los rangos personalizados (`startDate`, `endDate`) leen **únicamente** desde `SalesRepository` y `SellerRepository` (`ProductSales`), agregando en PostgreSQL.
    - `SalesSnapshots` fue eliminado por completo.
5. **Parámetros Financieros Canónicos y Validación Estricta**:
    - `financialCalculations.js` exporta las 9 claves canónicas `FINANCIAL_PARAM_KEYS` y `DEFAULT_FINANCIAL_PARAMS` congelado (`Object.freeze`).
    - `Product` no almacena precios sugeridos de Dropi: todos los precios sugeridos, `totalRevenue`, `totalProfit`, `performanceRate` y `DropScore` se calculan exclusivamente desde `Product.sale_price` (costo) + `financialParams`.
    - `parseFinancialParams` rechaza con `ValidationError` valores no numéricos, con caracteres residuales, no finitos, negativos, `commissionPctPrepaid >= 1` o `deliveryRatePctCod <= 0 || deliveryRatePctCod > 1`.
    - `getFinancialDefaults.js` expone `{ ...DEFAULT_FINANCIAL_PARAMS }` como única fuente de verdad.
    - `getSalesPerformance.js` soporta los **8 criterios** de `SALES_SORT_CONFIG` (`profit`, `sales`, `sales_asc`, `revenue`, `performance`, `trend`, `breakout`, `dropScore`), paginación bidireccional por cursor (`dir: 'desc' | 'asc'`) y filtro opcional `sellerId` (validado estrictamente en rango PostgreSQL `int4` `1..2147483647`), incluyendo productos con `0` ventas únicamente cuando `sellerId` está presente.
6. **Vendedores (`Seller`), Variaciones Obligatorias y Categorías Reales de Dropi**:
    - `dropiNormalization.js` extrae el vendedor real desde `rawProduct.user` (`extractDropiSeller`, tomando `user.id` y nunca `category_user.user_id`) y genera `buildSellerFingerprint` para detectar cambios de metadatos sin upserts redundantes.
    - Todo producto tiene siempre `>= 1` `ProductVariation` (simple o variable). `Product.sale_price` guarda el mínimo precio de venta positivo entre variaciones y `Stock.quantity` la suma de stock sin doble conteo de `warehouse_product`.
    - Categorías reales de Dropi sincronizadas en BD; `'Otros'` se usa únicamente cuando Dropi no envía categorías.
7. **Búsqueda y Listados 100% por Cursor (Cero `page` / `offset`)**:
    - `searchProducts.js`, `getSellers.js` y `getSalesPerformance.js` operan exclusivamente por paginación keyset/cursor (`LIMIT limit + 1`, `hasMore`, `isPrev`). No existe paginación por número de página (`page`/`offset`/`totalMatches`/`totalPages`).
8. **Sin Candados ni Estado en Disco**:
    - **PROHIBIDO** referenciar `lockManager`, archivos `*.lock` o `bot_state.json`.
    - `syncInventoryBatch` acepta `lastFinishedRun` pre-cargado o consulta `WorkerRunRepository.getLastFinishedRun(workerName)` para redistribución retroactiva, y `sellerIdCache` para evitar `Seller.bulkCreate` repetidos entre lotes.

### Reglas de `src/infra/`

1. **Fail-Fast en `loadDbConfig` y `sequelizeCliConfig.cjs` (Única Verdad PostgreSQL 19)**:
    - Exigen `DB_HOST`, `DB_NAME`, `DB_USER` y `DB_PASSWORD` (y validan `DB_PORT`, defecto `5432`, más `DB_SSL` opcional) en todos los entornos.
    - Las migraciones de esquema se gestionan con `sequelize-cli` (`npm.cmd run migrate`, `migrate:undo`, `migrate:status` usando `--env-file-if-exists=../../.env`, sin `dotenv`).
2. **Registro Explícito de los 7 Modelos (`createDatabase`)**:
    - Registra explícitamente `Product` (índice único compuesto `['dropiId', 'country']`, `url: TEXT`, FK nullable `SellerId` con índice), `Seller` (índice único compuesto `['dropiId', 'country']` e índices en `country`, `badge`, `name`), `ProductVariation` (`attributes: JSONB`), `Stock`, `Category` (`name: unique`), `ProductSale` (índices en `saleDate` y `['ProductId', 'saleDate']`) y `WorkerRun` (más tabla pivote `ProductCategory`).
3. **Repositorios, Proyecciones Mínimas y Operaciones por Lotes**:
    - Todos los repositorios de lectura seleccionan columnas mínimas y extraen la primera imagen vía `primaryImageAttribute(this.sequelize, 'Product')`.
    - `sqlSearch.js` centraliza `extractSearchTokens` y `buildKeysetClause` para `ProductSearchRepository` y `SellerRepository`.
    - `SalesRepository` mantiene `INNER JOIN` desde `ProductSales` en consultas globales (`sellerId === null`) y usa `LEFT JOIN` desde `Products` filtrado por `SellerId` cuando `sellerId !== null` para incluir productos con `0` ventas del vendedor.
    - `SellerRepository` utiliza dos CTEs independientes (`catalog_stats` y `sales_stats`) para evitar fan-out entre `Stocks` (1:1) y `ProductSales` (1:N), y rechaza criterios `sortBy` inválidos con `ValidationError` (cero fallback silencioso).
    - `ProductPerformanceRepository` incluye `Seller` (opcional, `required: false`) junto con `Stock`, `ProductVariation` y `ProductSale`.
    - `InventoryRepository` ejecuta todas las mutaciones de sincronización en operaciones por lotes dentro de transacciones (incluyendo `ensureSellers`, `conflictAttributes: ['dropiId', 'country']`, cero N+1).

---

## 📦 Subpath Exports (`package.json`)

- **`@trendfinder/core/domain/*`** (`./src/domain/*`):
    - Errores: `domain/errors/DomainError.js`, `domain/errors/ValidationError.js`, `domain/errors/NotFoundError.js`
    - Matemáticas: `domain/math/salesCalculations.js`, `domain/math/financialCalculations.js`, `domain/math/formatPrice.js`
    - Casos de uso: `domain/useCases/getFinancialDefaults.js`, `domain/useCases/getSalesPerformance.js`, `domain/useCases/getProductPerformance.js`, `domain/useCases/getLatestProducts.js`, `domain/useCases/searchProducts.js`, `domain/useCases/getSellers.js`, `domain/useCases/getSellerDetails.js`, `domain/useCases/syncInventoryBatch.js`
    - Utilidades compartidas: `domain/useCases/shared/utcDate.js`, `domain/useCases/shared/dateWindow.js`, `domain/useCases/shared/validators.js`, `domain/useCases/shared/dropiNormalization.js`, `domain/useCases/shared/productMapper.js`
- **`@trendfinder/core/infra/*`** (`./src/infra/*`):
    - Configuración, BD y migraciones: `infra/config/dbConfig.js`, `infra/config/sequelizeCliConfig.cjs`, `infra/database.js`, `infra/migrations/*.cjs`
    - Modelos: `infra/models/Product.js`, `infra/models/Seller.js`, `infra/models/ProductVariation.js`, `infra/models/Stock.js`, `infra/models/Category.js`, `infra/models/ProductSale.js`, `infra/models/WorkerRun.js`
    - Repositorios y fábrica: `infra/repositories/sqlProjections.js`, `infra/repositories/sqlSearch.js`, `infra/repositories/createRepositories.js`, `infra/repositories/SalesRepository.js`, `infra/repositories/ProductPerformanceRepository.js`, `infra/repositories/ProductCatalogueRepository.js`, `infra/repositories/ProductSearchRepository.js`, `infra/repositories/SellerRepository.js`, `infra/repositories/InventoryRepository.js`, `infra/repositories/WorkerRunRepository.js`
    - Seeders: `infra/seeders/seedDatabase.js`, `infra/seeders/runSeed.js`

---

## 🧪 Verificación y Migraciones

- Tests Windows PowerShell: `npm.cmd run test:core`
- Tests Linux / macOS: `npm run test:core`
- Migraciones (`sequelize-cli`): `npm.cmd run migrate`, `npm.cmd run migrate:undo`, `npm.cmd --workspace=@trendfinder/core run migrate:status`

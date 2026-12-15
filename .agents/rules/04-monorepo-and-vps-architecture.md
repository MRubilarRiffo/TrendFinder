---
trigger: always_on
description: Topología del monorepo npm workspaces, fronteras Clean Architecture / Hexagonal y despliegue VPS (Node 24 ESM, Express 5, flock, WorkerRuns).
---

# Regla: Arquitectura del Monorepo y Despliegue en VPS

Esta regla define los límites arquitectónicos obligatorios del monorepo **TrendFinder** y su modelo operativo en producción (VPS Linux).

---

## 1. Topología del Monorepo y Runtime

- **Workspaces npm** (definidos en el `package.json` raíz):
    - `packages/core` (`@trendfinder/core`): Dominio puro + adaptadores Sequelize.
    - `apps/api` (`@trendfinder/api`): Driving Adapter HTTP REST (Express 5).
    - `apps/workers` (`@trendfinder/workers`): Driving Adapters CLI / Cron para VPS.
- **Frontend**: `web/` (SPA React 19 + Vite, independiente en raíz).
- **Runtime**: **Node.js 24+** en **JavaScript ESM** (`"type": "module"`). Carga de variables de entorno nativa (`--env-file=.env` / `--env-file-if-exists=.env` / `process.loadEnvFile`), con **CERO `dotenv`**.

---

## 2. Fronteras Hexagonales y Clean Architecture

1. **Núcleo Puro (`packages/core/src/domain/`)**:
    - Contiene únicamente `errors/`, `math/` y `useCases/`.
    - **PROHIBIDO** importar `sequelize`, `express`, `axios`, `fs`, `path`, `dotenv`, `pg`, `pg-hstore` o cualquier módulo de `infra/`.
    - **PROHIBIDO** codificar/decodificar cursores Base64 o manipular objetos HTTP (`req`, `res`).
2. **Infraestructura / Driven Adapters (`packages/core/src/infra/`)**:
    - **Única base de datos**: Sequelize v6 + **PostgreSQL 19** (`pg` + `pg-hstore`, puerto `5432`, pool `max: 10, min: 0`, `DB_SSL` opcional) en todos los entornos (producción, desarrollo y tests de integración vía `.env.test` con `trendfinder_test`). Sin SQLite ni dualidad de dialectos.
    - **Migraciones con `sequelize-cli`**: `packages/core/.sequelizerc`, `packages/core/src/infra/config/sequelizeCliConfig.cjs` (fail-fast sobre `DB_*`, cero `dotenv`) y `packages/core/src/infra/migrations/*.cjs`, ejecutadas con `npm.cmd run migrate` / `migrate:undo` / `migrate:status` (`--env-file-if-exists=../../.env`).
    - **7 modelos Sequelize** (`Product`, `Seller`, `ProductVariation`, `Stock`, `Category`, `ProductSale`, `WorkerRun`) más la tabla pivote `ProductCategory`. Todo producto tiene siempre `>= 1` `ProductVariation`, `SellerId` nullable (`SET NULL` hacia `Sellers`), categorías reales de Dropi (`'Otros'` únicamente cuando Dropi no envía categorías) y **nunca** almacena `suggested_price` de Dropi.
    - **Proyección mínima DB/API**: Los repositorios de consulta (`ProductCatalogueRepository`, `ProductSearchRepository`, `ProductPerformanceRepository`, `SalesRepository`, `SellerRepository`) seleccionan únicamente las columnas requeridas y extraen la imagen principal única desde SQL mediante `primaryImageAttribute` (`packages/core/src/infra/repositories/sqlProjections.js` usando `NULLIF(BTRIM(SPLIT_PART("<alias>"."image", ',', 1)), '')`). `sqlSearch.js` centraliza `extractSearchTokens` y `buildKeysetClause` para búsquedas y paginación keyset por cursor SQL.
    - Registro explícito de modelos y relaciones en `database.js` (sin `fs.readdirSync`).
3. **Driving Adapter HTTP (`apps/api/`)**:
    - Expone exactamente `GET /api/config/financial-defaults`, `GET /api/sales`, `GET /api/products/search`, `GET /api/products/latest`, `GET /api/products/stats/:id`, `GET /api/sellers` y `GET /api/sellers/:id`.
    - **Documentación OpenAPI / Swagger**: `apps/api/src/docs/openApiSpec.js` (OpenAPI `3.1.0`, v4.0.0) servido en `/api/docs` (Swagger UI) y `/api/docs.json` (sin rate limiter; habilitado fuera de producción o cuando `ENABLE_SWAGGER=true` / `enableSwagger`).
    - **Recarga en desarrollo**: `apps/api/nodemon.json` observa `src` y `../../packages/core/src` para `npm --workspace=@trendfinder/api run dev`.
    - **Paginación 100% por Cursor y Fuente Única `ProductSales`**:
        - Todos los listados paginados (`/api/sales`, `/api/products/search`, `/api/sellers`) operan exclusivamente con cursores Base64 (`encodeCursor`/`decodeCursor` en `apps/api/src/pagination/cursorPagination.js`, con `allowStringValue` acotado `1..255` chars para ordenamientos alfabéticos). `GET /api/products/search` rechaza cualquier `?page=` con `400 ValidationError`.
        - En `GET /api/sales` y `GET /api/sellers*`, tanto `days` $\in \{1, 7, 15, 30\}$ como rangos personalizados (`startDate` + `endDate`) consultan **estrictamente** `ProductSales` agregando en PostgreSQL (`source: 'product_sale'` en `/api/sales`, CTEs independientes `catalog_stats`/`sales_stats` sin fan-out en `SellerRepository`).
        - `GET /api/sales` soporta filtro opcional `sellerId` (`1..2147483647`, incluyendo productos con `0` ventas del vendedor mediante `LEFT JOIN`), 8 criterios `sortBy` (`profit`, `sales`, `sales_asc`, `revenue`, `performance`, `trend`, `breakout`, `dropScore`) y expone `stock` en cada ítem.
        - `GET /api/products/stats/:id` expone `seller` (`{ id, dropiId, name, storeName, badge, planName } | null`).
4. **Driving Adapter Worker (`apps/workers/`)**:
    - Entrypoint único `scraperRunner.js` (foco actual en Chile `CL`, estructurado para escalar a más países), instanciando `categoryIdCache` y `sellerIdCache` por ejecución para sincronizar `Sellers` y `Product.SellerId` con 0 peticiones HTTP extra a Dropi.
    - **Fail-fast total**: `loadWorkerEnv` valida variables de entorno Dropi al arrancar (incluyendo `DROPI_PAGE_SIZE` en `1..40`) y `createRotationStore` exige `accounts.txt` existente, no vacío y en formato estricto 1:1 `<proxy>|<token>` (**cero fallback** a IP local ni a token único).
    - **Túneles TCP `CONNECT`**: `dropiClient.js` usa `Axios` + `HttpsProxyAgent` cacheado por proxy con `keepAlive: true` y `proxy: false` para evitar errores `HTTP 405`.

---

## 3. Concurrencia y Despliegue en VPS (Cero `lockManager` / Cero cPanel)

- **PROHIBIDO** reintroducir `lockManager.js`, archivos `*.lock` gestionados desde JavaScript o `bot_state.json`.
- **API (`@trendfinder/api`)**: Proceso persistente gestionado con **PM2** o **systemd** detrás de Nginx (`trust proxy`), con apagado elegante (`SIGINT`/`SIGTERM` $\to$ `serverInstance.close()` + `db.conn.close()`).
- **Workers (`@trendfinder/workers`)**: Tarea programada en **crontab de Linux** usando **`flock -n`** (`/tmp/trendfinder-scraper.lock`) para prevenir ejecuciones solapadas a nivel del kernel, e invocando `node --env-file=.env` (ver `apps/workers/ops/crontab.example` y `docs/workers/vps-cron.md`).

---

## 4. Estándares de Módulos, Idioma y Documentación

- **Cero `index.js` Barrel**: **PROHIBIDO** crear archivos `index.js` de re-exportación o entrypoints genéricos en `packages/core/src/`, `apps/api/src/` o `apps/workers/src/` (usar nombres descriptivos como `main.js`, `apiRouter.js`, `createRepositories.js`).
- **Exports Explícitos por Subruta**: `@trendfinder/core` expone `./domain/*` y `./infra/*`; todo consumidor debe importar la ruta exacta con extensión `.js`.
- **Idioma y JSDoc**: Código, identificadores y nombres de símbolos en inglés; comentarios inline, JSDoc y documentación en español. Agregar JSDoc (`@param`/`@returns`) solo donde aclare contratos de objetos o múltiples parámetros, evitando comentarios triviales.

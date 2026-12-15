# Arquitectura del Monorepo — TrendFinder

Este documento describe la arquitectura técnica del monorepo **TrendFinder**: sus espacios de trabajo (`npm workspaces`), las fronteras de **Clean Architecture / Arquitectura Hexagonal**, el modelo de datos en **Sequelize v6** y el despliegue en **VPS Linux**.

---

## 1. Estructura del Monorepo

El repositorio utiliza **npm workspaces** (`packages/*`, `apps/*`) sobre **Node.js 24+** en **JavaScript ESM** (`"type": "module"`), con carga nativa de variables de entorno (`--env-file=.env` / `--env-file-if-exists=.env`):

```text
TrendFinder/
├── package.json                 # Workspaces (packages/*, apps/*) y scripts test / test:*
├── packages/
│   └── core/                    # @trendfinder/core: Dominio puro + Driven Adapters Sequelize
├── apps/
│   ├── api/                     # @trendfinder/api: Driving Adapter HTTP (Express 5)
│   └── workers/                 # @trendfinder/workers: Driving Adapter CLI / Cron (Dropi Scraper)
├── web/                         # Frontend SPA (React 19 + Vite + CSS Modules)
├── docs/                        # Documentación técnica y operativa
└── .env.test.example            # Plantilla PostgreSQL 19 (trendfinder_test) para Vitest
```

---

## 2. Arquitectura Hexagonal y Flujo de Dependencias

Las aplicaciones (`apps/api` y `apps/workers`) actúan como **Driving Adapters** que dependen del núcleo `@trendfinder/core`, nunca a la inversa.

```mermaid
flowchart TD
    subgraph Driving["Driving Adapters"]
        Web["web/ SPA React 19"]
        API["apps/api Express 5 HTTP"]
        Scraper["apps/workers scraperRunner.js"]
    end

    subgraph Core["@trendfinder/core (packages/core)"]
        Domain["src/domain/ (100% JS Puro: errors, math, useCases)"]
        Infra["src/infra/ (Sequelize v6: models, repositories, dbConfig)"]
    end

    subgraph External["Sistemas Externos y Persistencia"]
        Dropi["Dropi REST API (via HttpsProxyAgent keepAlive)"]
        DB[("PostgreSQL 19 (Única Verdad: Prod, Dev y Tests)")]
    end

    Web -->|HTTP REST /api/*| API
    API -->|Casos de uso| Domain
    API -->|createDatabase / createRepositories| Infra
    Scraper -->|syncInventoryBatch| Domain
    Scraper -->|createDatabase / WorkerRun| Infra
    Scraper -->|POST + TCP CONNECT| Dropi
    Domain -->|Puertos / Repositorios inyectados| Infra
    Infra --> DB
```

### Fronteras por Capa

| Capa / Paquete                  | Qué Contiene                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Qué Está Prohibido                                                                                                                                              |
| :------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`packages/core/src/domain/`** | `DomainError`, `ValidationError`, `NotFoundError`; matemáticas puras (`calculateDropScore`, `calculateSuggestedPrices`, `DEFAULT_FINANCIAL_PARAMS`, `FINANCIAL_PARAM_KEYS`, `parseFinancialParams`, `formatPrice`); utilidades (`dateWindow.js`, `utcDate.js`, `validators.js` con cota `MAX_PG_INT = 2147483647`, `dropiNormalization.js`, `productMapper.js`); casos de uso (`getFinancialDefaults`, `getSalesPerformance` con `sellerId` opcional y 8 criterios `sortBy`, `getProductPerformance`, `getLatestProducts`, `searchProducts`, `getSellers`, `getSellerDetails`, `syncInventoryBatch`).                                                                                        | Importar `sequelize`, `express`, `axios`, `fs`, `path`, `pg`, `pg-hstore`, `require()` o módulos de `infra/`. Codificar cursores Base64 o realizar I/O directo. |
| **`packages/core/src/infra/`**  | `loadDbConfig` (fail-fast PostgreSQL 19 en todos los entornos), `sequelizeCliConfig.cjs` + migraciones `sequelize-cli`, `createDatabase`, `seedDatabase`, 7 modelos Sequelize (`Product`, `Seller`, `ProductVariation`, `Stock`, `Category`, `ProductSale`, `WorkerRun`), 7 repositorios nativos PostgreSQL (`createRepositories`, incluyendo `SellerRepository` con validación estricta de `sortBy` y `sqlSearch.js`) con proyección mínima de columnas, operaciones por lotes y extracción SQL de imagen principal (`sqlProjections.js` -> `primaryImageAttribute` vía `SPLIT_PART`).                                                                                                      | Lógica de transporte HTTP (`req`/`res`), cursores Base64, consultas N+1 o escaneos dinámicos con `fs.readdirSync`.                                              |
| **`apps/api/`**                 | `server.js` (`createServer`), `main.js` (`startServer`, `createGracefulShutdown`), `nodemon.json`, `docs/openApiSpec.js` (OpenAPI 3.1.0 v5.0.0 en `/api/docs` y `/api/docs.json`), `routes/apiRouter.js`, rutas `/api/config/financial-defaults`, `/api/sales` (con `sellerId` opcional incluyendo productos con `0` ventas, 8 criterios `sortBy` y `stock`), `/api/products/*` (búsqueda 100% por cursor, `seller` en `stats/:id`) y `/api/sellers*` (`GET /api/sellers`, `GET /api/sellers/:id`), `queryValidators.js` (`validateFinancialParams`, `validateOptionalPositiveInt`, `parsePeriodQuery`), `cursorPagination.js`, `presenters/`, `limiterMiddleware.js`, `errorMiddleware.js`. | Consultas SQL directas, importar `sequelize`, aceptar alias financieros heredados o paginación `?page=`.                                                        |
| **`apps/workers/`**             | `workerEnv.js` (fail-fast, foco actual Chile `CL`, `DROPI_PAGE_SIZE` en `1..40`), `rotationStore.js` (fail-fast para `accounts.txt` 1:1 `<proxy>\|<token>`), `dropiClient.js` (`HttpsProxyAgent` cacheado con `keepAlive` + `proxy: false`), `scraperRunner.js` (con `categoryIdCache` y `sellerIdCache` por ejecución), `ops/crontab.example`.                                                                                                                                                                                                                                                                                                                                              | Crear archivos de candado o estado en disco desde JS, o usar fallbacks a IP local / token único en `.env`.                                                      |
| **`web/`**                      | SPA React 19.3.1 + Vite (`FinancialInputsPanel` alimentado por `GET /api/config/financial-defaults`, `PeriodFilter` con soporte controlado, `SearchBar`, `ProductCard`, búsqueda 100% por cursor, rutas reales `/`, `/products` con `?sellerId=` y 8 criterios `sortBy`, `/sellers` y `/product/:id` con enlace a `/products?sellerId=` y tabla de `variations`).                                                                                                                                                                                                                                                                                                                            | Hardcodear defaults financieros (`DEFAULT_FINANCIAL_INPUTS`), usar `axios`/`fetch` fuera de `src/services/trendFinder.js` o usar `React.forwardRef`.            |

---

## 3. Modelo de Persistencia (Sequelize v6 y Migraciones `sequelize-cli`)

`createDatabase` registra explícitamente 7 modelos Sequelize (más la tabla pivote `ProductCategory`) y el esquema versionado se gestiona con `sequelize-cli` (`packages/core/.sequelizerc` y `packages/core/src/infra/migrations/*.cjs`):

```mermaid
erDiagram
    Seller ||--o{ Product : "publica"
    Product ||--o| Stock : "tiene"
    Product ||--|{ ProductVariation : "posee"
    Product ||--o{ ProductSale : "registra"
    Product }|--|{ Category : "pertenece"

    Seller {
        int id PK
        int dropiId
        enum country
        string name
        string storeName
        string badge
        string planName
    }
    Product {
        int id PK
        int dropiId
        int SellerId FK
        string name
        text image
        decimal sale_price
        text url
        enum country
    }
    ProductVariation {
        int id PK
        int ProductId FK
        int dropiVariationId
        string sku
        decimal sale_price
        int stock
        jsonb attributes
    }
    Stock {
        int id PK
        int ProductId FK
        int quantity
    }
    Category {
        int id PK
        string name UK
    }
    ProductSale {
        int id PK
        int ProductId FK
        int quantitySold
        datetime saleDate
    }
    WorkerRun {
        int id PK
        string workerName
        enum status
        datetime startedAt
        datetime finishedAt
        text errorMessage
    }
```

- **`Sellers`** almacena los proveedores de Dropi con índice único compuesto `['dropiId', 'country']` e índices en `country`, `badge` y `name`. Sus métricas (`productCount`, `totalStock`, `totalUnitsSold`) se calculan dinámicamente en `SellerRepository` mediante 2 CTEs independientes (`catalog_stats` y `sales_stats`) sin fan-out.
- **`Products`** cuenta con índice único compuesto `['dropiId', 'country']`, columna `url` tipo `TEXT`, FK nullable `SellerId` (`ON DELETE SET NULL`, indexado) y **no almacena precios sugeridos de Dropi**: todos los precios sugeridos, ingresos, utilidades y DropScore se calculan desde `Product.sale_price` (costo canónico) + `financialParams`.
- **`ProductVariations`** garantiza que todo producto tenga siempre `>= 1` variación (simple o variable).
- **`Categories`** persiste los nombres reales de categorías de Dropi (`unique`), usando `'Otros'` únicamente cuando Dropi no envía categorías.
- **`ProductSales`** incluye índices en `saleDate` y `['ProductId', 'saleDate']` para agregaciones SQL directas.
- **`WorkerRuns`** persiste el historial de corridas del scraper en PostgreSQL 19 (`startRun`, `finishRun`, `failRun`), permitiendo a `syncInventoryBatch` redistribuir ventas tras cortes > 25 horas.

---

## 4. Contrato Único de `GET /api/sales`

En `apps/api/src/controllers/salesController.js` y `packages/core/src/domain/useCases/getSalesPerformance.js`:

1. **Única fuente de verdad (`ProductSales`)**: Tanto los periodos estándar (`days` $\in \{1, 7, 15, 30\}$) como los rangos personalizados (`startDate` y `endDate`) agregan directamente en PostgreSQL sobre `ProductSales` (`source: 'product_sale'`).
2. **Finanzas en tiempo real**: `totalRevenue`, `totalProfit`, `performanceRate`, precios sugeridos y `DropScore` se calculan exclusivamente desde `Product.sale_price` + `financialParams`.
3. **Sparklines optimizadas**: Las ventas diarias reales (`dailySales`) desde `ProductSales` se consultan únicamente para los `<= 50` productos de la página activa.

---

## 5. Despliegue en Producción (VPS Linux)

- **API REST (`@trendfinder/api`)**: Proceso persistente ejecutado con Node 24 (`node --env-file=.env src/main.js`) y gestionado por **PM2** o **systemd** detrás de Nginx (`trust proxy` activado).
- **Worker (`@trendfinder/workers`)**: Tarea efímera (_run-and-exit_) ejecutada desde **crontab** con **`flock -n`** para garantizar exclusión mutua a nivel del kernel Linux. Ver detalle completo en [`docs/workers/vps-cron.md`](workers/vps-cron.md).

---

## 6. Verificación del Monorepo

- **Windows PowerShell**: `npm.cmd test` (ejecuta `@trendfinder/core`, `@trendfinder/api` y `@trendfinder/workers`), o individualmente `npm.cmd run test:core`, `npm.cmd run test:api`, `npm.cmd run test:workers`.
- **Linux / macOS**: `npm test`.
- **Frontend (`web/`)**: `npm.cmd test`, `npm.cmd run test:e2e`, `npm.cmd run lint`.

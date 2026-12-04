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
│   └── workers/                 # @trendfinder/workers: Driving Adapters CLI / Cron (Dropi + Snapshots)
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
        Snapshots["apps/workers salesSnapshotRunner.js"]
    end

    subgraph Core["@trendfinder/core (packages/core)"]
        Domain["src/domain/ (100% JS Puro: errors, math, useCases)"]
        Infra["src/infra/ (Sequelize v6: models, repositories, dbConfig)"]
    end

    subgraph External["Sistemas Externos y Persistencia"]
        Dropi["Dropi REST API (via HttpsProxyAgent)"]
        DB[("PostgreSQL 19 (Única Verdad: Prod, Dev y Tests)")]
    end

    Web -->|HTTP REST /api/*| API
    API -->|Casos de uso| Domain
    API -->|createDatabase / createRepositories| Infra
    Scraper -->|syncInventoryBatch| Domain
    Scraper -->|createDatabase / WorkerRun| Infra
    Scraper -->|POST + TCP CONNECT| Dropi
    Snapshots -->|buildSalesSnapshots| Domain
    Snapshots -->|createDatabase / WorkerRun| Infra
    Domain -->|Puertos / Repositorios inyectados| Infra
    Infra --> DB
```

### Fronteras por Capa

| Capa / Paquete | Qué Contiene | Qué Está Prohibido |
| :--- | :--- | :--- |
| **`packages/core/src/domain/`** | `DomainError`, `ValidationError`, `NotFoundError`; matemáticas puras (`calculateDropScore`, `calculateSuggestedPrices`, `DEFAULT_FINANCIAL_PARAMS`, `FINANCIAL_PARAM_KEYS`, `parseFinancialParams`, `winsorizeDailySales`, `formatPrice`); casos de uso (`getFinancialDefaults`, `getSalesPerformance`, `getProductPerformance`, `getLatestProducts`, `searchProducts`, `syncInventoryBatch`, `buildSalesSnapshots`). | Importar `sequelize`, `express`, `axios`, `fs`, `path`, `pg`, `pg-hstore`, `require()` o módulos de `infra/`. Codificar cursores Base64 o realizar I/O directo. |
| **`packages/core/src/infra/`** | `loadDbConfig` (fail-fast PostgreSQL 19 en todos los entornos), `createDatabase`, `seedDatabase`, 6 modelos Sequelize, 7 repositorios nativos PostgreSQL (`createRepositories`) con proyección mínima de columnas y extracción SQL de imagen principal (`sqlProjections.js` -> `primaryImageAttribute` vía `SPLIT_PART`). | Lógica de transporte HTTP (`req`/`res`), cursores Base64 o escaneos dinámicos con `fs.readdirSync`. |
| **`apps/api/`** | `server.js` (`createServer`), `main.js` (`startServer`, `createGracefulShutdown`), `nodemon.json`, `docs/openApiSpec.js` (Swagger `/api/docs` y `/api/docs.json`), `routes/apiRouter.js`, rutas `/api/config/financial-defaults`, `/api/sales` y `/api/products/*`, `queryValidators.js` (`validateFinancialParams`), `cursorPagination.js`, `presenters/`, `limiterMiddleware.js`, `errorMiddleware.js`. | Consultas SQL directas, importar `sequelize`, aceptar alias financieros heredados o mezclar fuentes entre `SalesSnapshots` y `ProductSales`. |
| **`apps/workers/`** | `workerEnv.js` (fail-fast), `rotationStore.js` (fail-fast para `proxies.txt` y `tokens.txt`), `dropiClient.js` (`HttpsProxyAgent` + `proxy: false`), `scraperRunner.js`, `salesSnapshotRunner.js`, `ops/crontab.example`. | Crear archivos de candado o estado en disco desde JS, o usar fallbacks a IP local / token único en `.env`. |
| **`web/`** | SPA React 19.3.1 + Vite (`FinancialInputsPanel` alimentado por `GET /api/config/financial-defaults`, `ProductSearch`, `Home`, `ProductDetails`). | Hardcodear defaults financieros (`DEFAULT_FINANCIAL_INPUTS`), usar `axios`/`fetch` fuera de `src/services/trendFinder.js` o usar `React.forwardRef`. |

---

## 3. Modelo de Persistencia (Sequelize v6)

`createDatabase` registra explícitamente 6 tablas compatibles con el esquema histórico de Dropi más la tabla `WorkerRuns`:

```mermaid
erDiagram
    Product ||--o| Stock : "tiene"
    Product ||--o{ ProductSale : "registra"
    Product ||--o{ SalesSnapshot : "agrega"
    Product }|--|{ Category : "pertenece"

    Product {
        int id PK
        int dropiId
        string name
        text image
        decimal sale_price
        decimal suggested_price
        string url
        enum country
    }
    Stock {
        int id PK
        int ProductId FK
        int quantity
    }
    Category {
        int id PK
        string name
    }
    ProductSale {
        int id PK
        int ProductId FK
        int quantitySold
        datetime saleDate
    }
    SalesSnapshot {
        int id PK
        int ProductId FK
        int periodDays
        int totalQuantitySold
        decimal totalProfit
        decimal totalRevenue
        decimal performanceRate
        decimal trendGrowth
        decimal breakoutScore
        boolean isBreakout
        datetime calculatedAt
        json dailySales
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

- **`WorkerRuns`** persiste el historial de corridas en PostgreSQL 19: `scraperRunner.js` y `salesSnapshotRunner.js` llaman `workerRunRepository.startRun`, `finishRun` o `failRun`, permitiendo a `syncInventoryBatch` consultar `getLastFinishedRun(workerName)` para redistribuir ventas tras cortes > 25 horas.

---

## 4. Contrato Estricto de `GET /api/sales`

En `apps/api/src/controllers/salesController.js` y `packages/core/src/domain/useCases/getSalesPerformance.js`:

1. **Periodos estándar (`days` $\in \{1, 7, 30\}$)**: Leen **estrictamente** desde `SalesSnapshotRepository` (`SalesSnapshots`).
2. **Rangos personalizados (`startDate` y `endDate`)**: Leen **estrictamente** desde `SalesRepository` (`ProductSales`), agregando en memoria con winsorización de Tukey.
3. **Cero fallback silencioso**: Nunca se redirige de `SalesSnapshots` a `ProductSales` ni viceversa ante ausencia de datos.

---

## 5. Despliegue en Producción (VPS Linux)

- **API REST (`@trendfinder/api`)**: Proceso persistente ejecutado con Node 24 (`node --env-file=.env src/main.js`) y gestionado por **PM2** o **systemd** detrás de Nginx (`trust proxy` activado).
- **Workers (`@trendfinder/workers`)**: Tareas efímeras (*run-and-exit*) ejecutadas desde **crontab** con **`flock -n`** para garantizar exclusión mutua a nivel del kernel Linux. Ver detalle completo en [`docs/workers/vps-cron.md`](workers/vps-cron.md).

---

## 6. Verificación del Monorepo

- **Windows PowerShell**: `npm.cmd test` (ejecuta `@trendfinder/core`, `@trendfinder/api` y `@trendfinder/workers`), o individualmente `npm.cmd run test:core`, `npm.cmd run test:api`, `npm.cmd run test:workers`.
- **Linux / macOS**: `npm test`.
- **Frontend (`web/`)**: `npm.cmd test`, `npm.cmd run test:e2e`, `npm.cmd run lint`.

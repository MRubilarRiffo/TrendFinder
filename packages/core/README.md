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
│       ├── models/                  # Product, ProductVariation, Stock, Category, ProductSale, WorkerRun
│       ├── repositories/            # Repositorios Sequelize + fábrica createRepositories.js
│       └── seeders/                 # seedDatabase() y runSeed.js (carga masiva optimizada)
└── tests/
    ├── unit/                        # Tests puros sin base de datos + domainPurity.test.js
    └── integration/                 # Tests contra PostgreSQL 19 (.env.test) + publicExports.test.js
```

---

## Subpath Exports (`package.json`)

El paquete elimina los archivos barrel (`index.js`) y expone únicamente rutas explícitas por submódulo con extensión `.js`:

1. **`@trendfinder/core/domain/*`**:
   - **Errores**: `@trendfinder/core/domain/errors/{DomainError,ValidationError,NotFoundError}.js`.
   - **Matemáticas**: `@trendfinder/core/domain/math/{salesCalculations,financialCalculations,formatPrice}.js`.
   - **Casos de uso**: `@trendfinder/core/domain/useCases/{getFinancialDefaults,getSalesPerformance,getProductPerformance,getLatestProducts,searchProducts,syncInventoryBatch}.js`.
   - **Compartidos**: `@trendfinder/core/domain/useCases/shared/{utcDate,validators,dropiNormalization,productMapper}.js`.
2. **`@trendfinder/core/infra/*`**:
   - **BD y configuración**: `@trendfinder/core/infra/config/dbConfig.js` (`loadDbConfig`), `@trendfinder/core/infra/database.js` (`createDatabase`).
   - **Modelos**: `@trendfinder/core/infra/models/{Product,ProductVariation,Stock,Category,ProductSale,WorkerRun}.js`.
   - **Repositorios y fábrica**: `@trendfinder/core/infra/repositories/createRepositories.js` (`createRepositories`) y repositorios individuales (`SalesRepository`, `ProductPerformanceRepository`, `ProductCatalogueRepository`, `ProductSearchRepository`, `InventoryRepository`, `WorkerRunRepository`).
   - **Seeders**: `@trendfinder/core/infra/seeders/{seedDatabase,runSeed}.js`.

---

## Base de Datos (PostgreSQL 19) y Modelos

- **Única Fuente de Verdad (`PostgreSQL 19`)**: Conecta a PostgreSQL 19 usando `DB_HOST`, `DB_PORT` (defecto `5432`), `DB_NAME`, `DB_USER`, `DB_PASSWORD` y `DB_SSL=true` opcional.
- **Tablas**: `Products` (con índice único `['dropiId', 'country']` y `url` tipo `TEXT`), `ProductVariations` (`attributes` `JSONB`), `Stocks`, `Categories` (`name` único), `ProductCategory`, `ProductSales` (índices en `saleDate` y `['ProductId', 'saleDate']`) y `WorkerRuns`.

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

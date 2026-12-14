# Documentación Técnica — API REST (`@trendfinder/api`)

Esta sección reúne las especificaciones técnicas de los endpoints REST, la configuración financiera canónica, la especificación OpenAPI/Swagger, el flujo hexagonal hacia `@trendfinder/core` y la estrategia de pruebas sobre PostgreSQL 19.

---

## 📌 Índice de Endpoints y Especificaciones

| Endpoint                         | Método | Descripción                                                                                                                                                        | Especificación                                   |
| :------------------------------- | :----: | :----------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------- |
| `/api/config/financial-defaults` | `GET` | Devuelve los 9 parámetros financieros canónicos por defecto (`DEFAULT_FINANCIAL_PARAMS`). | [`financial-defaults.md`](financial-defaults.md) |
| `/api/sales` | `GET` | Tendencias de ventas desde `ProductSales` como fuente única (`days` `1/7/15/30` o `startDate`+`endDate`), agregando en PostgreSQL con cálculo financiero dinámico. | [`sales-stats.md`](sales-stats.md) |
| `/api/products/stats/:id` | `GET` | Ficha analítica de producto, `seller`, `variations`, DropScore dinámico, desglose financiero COD/Prepago e historial diario real de ventas. | [`product-stats.md`](product-stats.md) |
| `/api/products/search` | `GET` | Búsqueda tokenizada case-insensitive (`Op.iLike`) por país, ordenamiento, paginación 100% por cursor (`?page=` devuelve `400`) y recálculo financiero opcional. | [`product-search.md`](product-search.md) |
| `/api/products/latest` | `GET` | Últimos productos añadidos al catálogo con proyección mínima pura (sin cálculo financiero). | [`latest-products.md`](latest-products.md) |
| `/api/sellers` | `GET` | Directorio de vendedores paginado por cursor con métricas agregadas por periodo (`productCount`, `totalStock`, `totalUnitsSold`). | [`sellers.md`](sellers.md) |
| `/api/sellers/:id` | `GET` | Ficha detallada de un vendedor con métricas dinámicas para `days` o `startDate`+`endDate`. | [`sellers.md`](sellers.md) |
| `/api/sellers/:id/products` | `GET` | Productos de un vendedor paginados por cursor con categorías y proyección mínima (sin `financialParams`). | [`sellers.md`](sellers.md) |

---

## 📖 Swagger / OpenAPI 3.1 y Desarrollo Local (`nodemon`)

- **OpenAPI 3.1.0 (`apps/api/src/docs/openApiSpec.js`, v4.0.0)**:
    - `GET /api/docs` — Interfaz interactiva **Swagger UI** (`swagger-ui-express`).
    - `GET /api/docs.json` — Esquema OpenAPI `3.1.0` en JSON crudo.
    - Se montan en `apps/api/src/server.js` **antes** del enrutador `/api` (sin rate limiting) y permanecen activos fuera de `NODE_ENV=production` o cuando `ENABLE_SWAGGER=true` / `enableSwagger: true`.
- **Recarga en caliente con `nodemon` (`apps/api/nodemon.json`)**:
    - `npm.cmd --workspace=@trendfinder/api run dev` (Windows) o `npm --workspace=@trendfinder/api run dev` (Linux) ejecuta `nodemon`, observando `apps/api/src` y `packages/core/src` (`ext: js,json`, ignorando `tests/**` y `**/*.test.js`) con `node --env-file-if-exists=.env src/main.js`.

---

## 🏛️ Clean Architecture y Flujo de Dependencias

`apps/api` actúa exclusivamente como **Driving Adapter HTTP (Express 5)** y delega dominio y persistencia en `@trendfinder/core`:

```mermaid
flowchart LR
    Client([Cliente HTTP / SPA]) --> Routes["Routes & Middlewares\n(apps/api/src/routes, middleware)"]
    Routes --> Controllers["Controllers, Validators & Presenters\n(apps/api/src/controllers, validators, presenters)"]
    Controllers --> UseCases["Domain UseCases & Math\n(packages/core/src/domain)"]
    UseCases --> Repos["Sequelize Repositories\n(packages/core/src/infra/repositories)"]
    Repos --> DB[("PostgreSQL 19")]
```

### Reglas de Capas

1. **Rutas y Middlewares (`apps/api/src/routes/`, `apps/api/src/middleware/`)**:
    - `apiRouter.js` monta `/config`, `/sales`, `/products` y `/sellers` bajo `/api` aplicando `createLimiterMiddleware` (`50 req / 15 min`).
    - Las rutas estáticas (`/search`, `/latest`) y subrutas específicas (`/:id/products`) se registran **antes** de rutas parametrizadas (`/stats/:id`, `/:id`).
2. **Validadores, Paginación y Presenters (`apps/api/src/validators/`, `pagination/`, `presenters/`)**:
    - Validan exhaustivamente `req.query` y `req.params` lanzando `ValidationError` (`400 Bad Request`).
    - `validateFinancialParams` extrae exclusivamente las 9 claves canónicas (`FINANCIAL_PARAM_KEYS`), sin alias heredados ni fallback silencioso.
    - `parsePeriodQuery` unifica la validación temporal (`days` o `startDate`+`endDate`) en `/api/sales`, `/api/sellers` y `/api/sellers/:id`.
    - Serializan cursores Base64 (`cursorPagination.js`, incluyendo soporte `allowStringValue` acotado `1..255` chars para ordenamientos alfabéticos) exclusivamente en la capa HTTP. `GET /api/products/search` rechaza `?page=` con `400`.
    - Formatean precios por país mediante `formatSuggestedPricing` (`pricingFormatter.js`) y `formatPrice` de `@trendfinder/core/domain/math/formatPrice.js`, entregando contratos JSON mínimos sin campos redundantes (`sellerPresenter.js`, `productPresenter.js`, `salesPresenter.js`).
3. **Dominio (`packages/core/src/domain/`)**:
    - Lógica de negocio 100% pura sin Express, Sequelize ni HTTP.
4. **Repositorios (`packages/core/src/infra/repositories/`)**:
    - Consultas nativas para PostgreSQL 19 (`Op.iLike`, `JSONB`, `TO_CHAR`) con proyección mínima de columnas y extracción SQL de la imagen principal única mediante `primaryImageAttribute` (`sqlProjections.js`).

---

## 🧪 Estrategia de Testing (Vitest + Supertest + PostgreSQL 19)

- **Unitarias (`apps/api/tests/unit/`)**: `queryValidators`, `cursorPagination`, `presenters` y `errorMiddleware` sin base de datos.
- **Integración (`apps/api/tests/integration/`)**: `configRoutes`, `salesRoutes`, `productsRoutes`, `sellersRoutes` y `serverMiddleware` ejecutados con **Supertest** contra la base `trendfinder_test` en **PostgreSQL 19** configurada en `.env.test` (`fileParallelism: false` + limpieza vía `TRUNCATE ... RESTART IDENTITY CASCADE`).
- **Ejecución**:
    - Windows PowerShell: `npm.cmd run test:api`
    - Linux / macOS: `npm run test:api`

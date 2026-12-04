# Guía del Agente — `@trendfinder/api` (`apps/api/`)

Este archivo define las directrices arquitectónicas, fronteras de transporte HTTP, validación, seguridad y pruebas para el servicio HTTP REST ubicado en `apps/api/`.

---

## 📌 Visión General

`@trendfinder/api` es el **Driving Adapter HTTP** de TrendFinder:

- **Runtime**: Node.js `24+` en **JavaScript ESM** (`"type": "module"`).
- **Carga de entorno**: Nativa (`node --env-file-if-exists=.env src/main.js`). **PROHIBIDO** importar `dotenv`.
- **Framework**: **Express 5** (`^5.3.0`) con middlewares de seguridad (`helmet`, `cors`, `express-rate-limit`, `morgan`), documentación OpenAPI 3.1 (`swagger-ui-express`) y recarga en desarrollo (`nodemon`).
- **Núcleo**: Delega toda lógica de negocio, casos de uso y acceso a BD en `@trendfinder/core` mediante exports explícitos por subruta (`@trendfinder/core/domain/*` y `@trendfinder/core/infra/*`).
- **Testing**: **Vitest** + **Supertest** sobre PostgreSQL 19 (`.env.test` -> `trendfinder_test`, `npm.cmd run test:api` en Windows PowerShell o `npm run test:api` en Linux).

---

## 🏛️ Estructura y Reglas de Capas (`src/`)

```text
apps/api/
├── nodemon.json                 # Observa src/ y ../../packages/core/src para npm run dev
└── src/
    ├── main.js                  # Arranque HTTP (startServer) y apagado elegante (createGracefulShutdown)
    ├── server.js                # Fábrica Express 5 (createServer): Swagger (/api/docs, /api/docs.json), /api, 404 y errores
    ├── docs/
    │   └── openApiSpec.js       # Especificación OpenAPI 3.1.0 completa (5 endpoints, 9 parámetros financieros, esquemas mínimos)
    ├── routes/
    │   ├── apiRouter.js         # createApiRouter: monta /config, /sales y /products
    │   ├── configRoute.js       # createConfigRouter: GET /api/config/financial-defaults
    │   ├── salesRoute.js        # createSalesRouter: GET /api/sales
    │   └── productsRoute.js     # createProductsRouter: /search, /latest, /stats/:id
    ├── controllers/
    │   ├── configController.js  # createConfigController (getFinancialDefaultsConfig)
    │   ├── salesController.js   # createSalesController (parseo, validación, delegación al core)
    │   └── productsController.js# createProductsController (getLatest, search, getStats)
    ├── validators/
    │   └── queryValidators.js   # Validación estricta HTTP (incl. validateFinancialParams para 9 claves canónicas -> 400)
    ├── pagination/
    │   └── cursorPagination.js  # encodeCursor, decodeCursor, buildPaginationCursors (Base64 HTTP)
    ├── presenters/
    │   ├── pricingFormatter.js  # formatSuggestedPricing (sin campos raw* ni alias genéricos)
    │   ├── salesPresenter.js    # formatSalesPerformanceResponse
    │   └── productPresenter.js  # formatLatestProductsResponse, formatSearchProductsResponse, formatProductStatsResponse
    └── middleware/
        ├── limiterMiddleware.js # createLimiterMiddleware (50 req / 15 min; desactivado en test)
        └── errorMiddleware.js   # createErrorMiddleware (statusCode de DomainError, sanitización 5xx)
```

### Reglas Estrictas del Adaptador HTTP:
1. **Sin Lógica de Dominio ni SQL Directo**:
   - **PROHIBIDO** importar `sequelize` o definir modelos/consultas SQL en `apps/api/`. Toda persistencia entra vía `repositories` creados con `createRepositories(db)` (`@trendfinder/core/infra/repositories/createRepositories.js`).
   - **PROHIBIDO** duplicar fórmulas de DropScore, márgenes COD/prepago o winsorización; invocar los casos de uso de `@trendfinder/core/domain/useCases/*` (`getFinancialDefaults`, `getSalesPerformance`, `getProductPerformance`, `getLatestProducts`, `searchProducts`).
2. **Separación Estricta en `GET /api/sales`**:
   - Si se envían `startDate` y `endDate`, el controlador consulta **exclusivamente** `ProductSales` (a través de `salesRepository`).
   - En caso contrario, valida `days` en `VALID_SALES_PERIODS` (`[1, 7, 30]`) y consulta **exclusivamente** `SalesSnapshots` (a través de `salesSnapshotRepository`).
   - **PROHIBIDO** implementar fallbacks silenciosos entre `SalesSnapshots` y `ProductSales`.
3. **Validación Financiera Canónica (`validateFinancialParams`)**:
   - Extrae únicamente las 9 claves canónicas (`FINANCIAL_PARAM_KEYS`) de `req.query` y delega en `parseFinancialParams` (cero alias heredados, `ValidationError` `400` ante valores inválidos).
   - `GET /api/products/latest` no acepta ni calcula parámetros financieros (proyección mínima pura).
4. **Cursores Base64 Exclusivos de HTTP**:
   - Toda codificación/decodificación de cursores (`encodeCursor`, `decodeCursor`, `buildPaginationCursors`) vive en `src/pagination/cursorPagination.js`. Nunca pasar cursores Base64 opacos al dominio ni a los repositorios.
5. **Orden de Rutas en Express 5**:
   - En `src/routes/productsRoute.js`, las rutas estáticas (`/search`, `/latest`) deben registrarse **antes** de rutas parametrizadas (`/stats/:id`).
6. **Presentación Mínima y Formato de Moneda**:
   - Los controladores no formatean precios manualmente; delegan en `src/presenters/` usando `formatSuggestedPricing` y `formatPrice` (`@trendfinder/core/domain/math/formatPrice.js`).
   - Las respuestas HTTP emiten únicamente contratos mínimos (sin campos heredados `raw*`, `suggestedPrice`, `unitProfit`, `addedAt`, `financialBreakdown` en `stats/:id`, ni `salesAverage`/`breakoutScore`/`totalProfit` en `stats/:id`).
7. **Swagger / OpenAPI 3.1 y Seguridad**:
   - `GET /api/docs.json` y `GET /api/docs` (Swagger UI) se montan antes de `/api` (sin rate limiting) y permanecen activos fuera de `NODE_ENV=production` (o en producción únicamente si `ENABLE_SWAGGER=true` / `enableSwagger: true`).
   - Toda ruta `/api/*` bajo `apiRouter` debe usar el limitador de `createLimiterMiddleware`.
   - Rutas desconocidas deben responder `404` JSON (`{ success: false, error: 'Ruta no encontrada' }`).
   - En `NODE_ENV === 'production'`, `createErrorMiddleware` debe sanitizar cualquier error `>= 500` devolviendo `'Error interno del servidor'`.
   - `startServer` en `src/main.js` debe registrar `SIGINT` y `SIGTERM` para cerrar `serverInstance` y `db.conn.close()` limpiamente.

---

## 🧪 Pruebas Automatizadas (TDD)

- **Unitarias (`tests/unit/`)**: `queryValidators.test.js`, `cursorPagination.test.js`, `presenters.test.js`, `errorMiddleware.test.js`.
- **Integración (`tests/integration/`)**: `salesRoutes.test.js`, `productsRoutes.test.js`, `serverMiddleware.test.js` usando Supertest + `@trendfinder/core/infra/*` contra PostgreSQL 19 (`trendfinder_test`).
- **Ejecución**:
  - Windows PowerShell: `npm.cmd run test:api`
  - Linux / macOS: `npm run test:api`

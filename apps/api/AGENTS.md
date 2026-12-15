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
    │   └── openApiSpec.js       # Especificación OpenAPI 3.1.0 (v5.0.0: Config, Sales, Products, Sellers)
    ├── routes/
    │   ├── apiRouter.js         # createApiRouter: monta /config, /sales, /products y /sellers
    │   ├── configRoute.js       # createConfigRouter: GET /api/config/financial-defaults
    │   ├── salesRoute.js        # createSalesRouter: GET /api/sales
    │   ├── productsRoute.js     # createProductsRouter: /search, /latest, /stats/:id
    │   └── sellersRoute.js      # createSellersRouter: /, /:id
    ├── controllers/
    │   ├── configController.js  # createConfigController (getFinancialDefaultsConfig)
    │   ├── salesController.js   # createSalesController (parseo, validación incl. sellerId, delegación al core)
    │   ├── productsController.js# createProductsController (getLatest, search por cursor, getStats)
    │   └── sellersController.js # createSellersController (getSellers, getSellerById)
    ├── validators/
    │   └── queryValidators.js   # Validación estricta HTTP (parsePeriodQuery, validateFinancialParams, validateOptionalPositiveInt, validateOptionalSearchTerm, validateOptionalBadge, etc.)
    ├── pagination/
    │   └── cursorPagination.js  # encodeCursor, decodeCursor (soporta allowStringValue), buildPaginationCursors
    ├── presenters/
    │   ├── pricingFormatter.js  # formatSuggestedPricing (sin campos raw* ni alias genéricos)
    │   ├── salesPresenter.js    # formatSalesPerformanceResponse (incl. stock)
    │   ├── productPresenter.js  # formatMinimalProductItem, formatLatestProductsResponse, formatSearchProductsResponse, formatProductStatsResponse (incl. seller)
    │   └── sellerPresenter.js   # formatSellersResponse, formatSellerDetailsResponse
    └── middleware/
        ├── limiterMiddleware.js # createLimiterMiddleware (50 req / 15 min; desactivado en test)
        └── errorMiddleware.js   # createErrorMiddleware (statusCode de DomainError, sanitización 5xx)
```

### Reglas Estrictas del Adaptador HTTP:
1. **Sin Lógica de Dominio ni SQL Directo**:
   - **PROHIBIDO** importar `sequelize` o definir modelos/consultas SQL en `apps/api/`. Toda persistencia entra vía `repositories` creados con `createRepositories(db)` (`@trendfinder/core/infra/repositories/createRepositories.js`).
   - **PROHIBIDO** duplicar fórmulas de DropScore o márgenes COD/prepago; invocar los casos de uso de `@trendfinder/core/domain/useCases/*` (`getFinancialDefaults`, `getSalesPerformance`, `getProductPerformance`, `getLatestProducts`, `searchProducts`, `getSellers`, `getSellerDetails`).
2. **Fuente Única de Verdad en `GET /api/sales` y `GET /api/sellers`**:
   - Si se envían `startDate` y `endDate`, consulta `ProductSales` en ese rango personalizado.
   - En caso contrario, valida `days` en `VALID_SALES_PERIODS` (`[1, 7, 15, 30]`) mediante `parsePeriodQuery` y consulta `ProductSales` (a través de `salesRepository` o `sellerRepository`).
   - `GET /api/sales` soporta filtro opcional `sellerId` (entero positivo `1..2147483647` vía `validateOptionalPositiveInt`, incluyendo productos con `0` ventas del vendedor), 8 criterios de `sortBy` (`profit`, `sales`, `sales_asc`, `revenue`, `performance`, `trend`, `breakout`, `dropScore`) y expone `stock` en cada ítem.
   - **PROHIBIDO** mantener ramas de snapshots o fallbacks silenciosos.
3. **Validación Financiera Canónica y Proyecciones Mínimas**:
   - `validateFinancialParams` extrae únicamente las 9 claves canónicas (`FINANCIAL_PARAM_KEYS`) de `req.query` y delega en `parseFinancialParams` (cero alias heredados, `ValidationError` `400` ante valores inválidos).
   - `GET /api/products/latest` no acepta ni calcula parámetros financieros (proyección mínima pura con `formatMinimalProductItem`).
4. **Cursores Base64 Exclusivos de HTTP (Paginación 100% por Cursor)**:
   - Toda codificación/decodificación de cursores (`encodeCursor`, `decodeCursor`, `buildPaginationCursors`) vive en `src/pagination/cursorPagination.js` (con soporte `allowStringValue` acotado `1..255` chars para ordenamientos alfabéticos como `name_asc`/`name_desc`). Nunca pasar cursores Base64 opacos al dominio ni a los repositorios.
   - `GET /api/products/search` opera exclusivamente por cursor y rechaza cualquier query `?page=` con `400 ValidationError`.
5. **Orden de Rutas en Express 5**:
   - En `src/routes/productsRoute.js`, las rutas estáticas (`/search`, `/latest`) deben registrarse **antes** de rutas parametrizadas (`/stats/:id`).
6. **Presentación Mínima y Formato de Moneda**:
   - Los controladores no formatean precios manualmente; delegan en `src/presenters/` usando `formatSuggestedPricing` y `formatPrice` (`@trendfinder/core/domain/math/formatPrice.js`).
   - `formatProductStatsResponse` incluye `seller: product.seller ?? null` y `variations`.
   - Las respuestas HTTP emiten únicamente contratos mínimos (sin campos heredados `raw*`, `suggestedPrice`, `unitProfit`, `addedAt`, `financialBreakdown` en `stats/:id`, ni `salesAverage`/`breakoutScore`/`totalProfit` en `stats/:id`).
7. **Swagger / OpenAPI 3.1 y Seguridad**:
   - `GET /api/docs.json` y `GET /api/docs` (Swagger UI) se montan antes de `/api` (sin rate limiting) y permanecen activos fuera de `NODE_ENV=production` (o en producción únicamente si `ENABLE_SWAGGER=true` / `enableSwagger: true`).
   - Toda ruta `/api/*` bajo `apiRouter` debe usar el limitador de `createLimiterMiddleware`.
   - Rutas desconocidas deben responder `404` JSON (`{ success: false, error: 'Ruta no encontrada' }`).
   - En `NODE_ENV === 'production'`, `createErrorMiddleware` debe sanitizar cualquier error `>= 500` devolviendo `'Error interno del servidor'`.
   - `startServer` en `src/main.js` debe registrar `SIGINT` y `SIGTERM` para cerrar `serverInstance` y `db.conn.close()` limpiamente.

---

## 🧪 Pruebas Automatizadas (TDD)

- **Unitarias (`tests/unit/`)**: `queryValidators.test.js`, `cursorPagination.test.js`, `presenters.test.js`, `errorMiddleware.test.js`, `vercelHandler.test.js`.
- **Integración (`tests/integration/`)**: `salesRoutes.test.js`, `productsRoutes.test.js`, `sellersRoutes.test.js`, `serverMiddleware.test.js` usando Supertest + `@trendfinder/core/infra/*` contra PostgreSQL 19 (`trendfinder_test`).
- **Ejecución**:
  - Windows PowerShell: `npm.cmd run test:api`
  - Linux / macOS: `npm run test:api`

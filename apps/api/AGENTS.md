# Guía del Agente — `@trendfinder/api` (`apps/api/`)

Este archivo define las directrices arquitectónicas, fronteras de transporte HTTP, validación, seguridad y pruebas para el servicio HTTP REST ubicado en `apps/api/`.

---

## 📌 Visión General

`@trendfinder/api` es el **Driving Adapter HTTP** de TrendFinder:

- **Runtime**: Node.js `24+` en **JavaScript ESM** (`"type": "module"`).
- **Carga de entorno**: Nativa (`node --env-file-if-exists=.env src/main.js`). **PROHIBIDO** importar `dotenv`.
- **Framework**: **Express 5** (`^5.3.0`) con middlewares de seguridad (`helmet`, `cors`, `express-rate-limit`, `morgan`).
- **Núcleo**: Delega toda lógica de negocio, casos de uso y acceso a BD en `@trendfinder/core` mediante exports explícitos por subruta (`@trendfinder/core/domain/*` y `@trendfinder/core/infra/*`).
- **Testing**: **Vitest** + **Supertest** sobre PostgreSQL 19 (`.env.test` -> `trendfinder_test`, `npm.cmd run test:api` en Windows PowerShell o `npm run test:api` en Linux).

---

## 🏛️ Estructura y Reglas de Capas (`src/`)

```text
apps/api/src/
├── main.js                  # Arranque HTTP (startServer) y apagado elegante (createGracefulShutdown)
├── server.js                # Fábrica Express 5 (createServer) con middlewares, /api, 404 y errores
├── routes/
│   ├── apiRouter.js         # createApiRouter: monta /sales y /products
│   ├── salesRoute.js        # createSalesRouter: GET /api/sales
│   └── productsRoute.js     # createProductsRouter: /search, /latest, /stats/:id
├── controllers/
│   ├── salesController.js   # createSalesController (parseo, validación, delegación al core)
│   └── productsController.js# createProductsController (getLatest, search, getStats)
├── validators/
│   └── queryValidators.js   # Validación estricta HTTP (ValidationError -> 400)
├── pagination/
│   └── cursorPagination.js  # encodeCursor, decodeCursor, buildPaginationCursors (Base64 HTTP)
├── presenters/
│   ├── pricingFormatter.js  # formatProductPricing, formatRawPricing
│   ├── salesPresenter.js    # formatSalesPerformanceResponse
│   └── productPresenter.js  # formatLatestProductsResponse, formatSearchProductsResponse, formatProductStatsResponse
└── middleware/
    ├── limiterMiddleware.js # createLimiterMiddleware (50 req / 15 min; desactivado en test)
    └── errorMiddleware.js   # createErrorMiddleware (statusCode de DomainError, sanitización 5xx)
```

### Reglas Estrictas del Adaptador HTTP:
1. **Sin Lógica de Dominio ni SQL Directo**:
   - **PROHIBIDO** importar `sequelize` o definir modelos/consultas SQL en `apps/api/`. Toda persistencia entra vía `repositories` creados con `createRepositories(db)` (`@trendfinder/core/infra/repositories/createRepositories.js`).
   - **PROHIBIDO** duplicar fórmulas de DropScore, márgenes COD/prepago o winsorización; invocar los casos de uso de `@trendfinder/core/domain/useCases/*` (`getSalesPerformance`, `getProductPerformance`, `getLatestProducts`, `searchProducts`).
2. **Separación Estricta en `GET /api/sales`**:
   - Si se envían `startDate` y `endDate`, el controlador consulta **exclusivamente** `ProductSales` (a través de `salesRepository`).
   - En caso contrario, valida `days` en `VALID_SALES_PERIODS` (`[1, 7, 30]`) y consulta **exclusivamente** `SalesSnapshots` (a través de `salesSnapshotRepository`).
   - **PROHIBIDO** implementar fallbacks silenciosos entre `SalesSnapshots` y `ProductSales`.
3. **Cursores Base64 Exclusivos de HTTP**:
   - Toda codificación/decodificación de cursores (`encodeCursor`, `decodeCursor`, `buildPaginationCursors`) vive en `src/pagination/cursorPagination.js`. Nunca pasar cursores Base64 opacos al dominio ni a los repositorios.
4. **Orden de Rutas en Express 5**:
   - En `src/routes/productsRoute.js`, las rutas estáticas (`/search`, `/latest`) deben registrarse **antes** de rutas parametrizadas (`/stats/:id`).
5. **Presentación y Formato de Moneda**:
   - Los controladores no formatean precios manualmente; delegan en `src/presenters/` usando `formatPrice` (`@trendfinder/core/domain/math/formatPrice.js`).
6. **Seguridad y Errores**:
   - Toda ruta `/api/*` debe usar el limitador de `createLimiterMiddleware`.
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

# Documentación Técnica — API REST (`@trendfinder/api`)

Esta sección reúne las especificaciones técnicas de los endpoints REST, el flujo hexagonal hacia `@trendfinder/core` y la estrategia de pruebas sobre PostgreSQL 19.

---

## 📌 Índice de Endpoints y Especificaciones

| Endpoint | Método | Descripción | Especificación |
| :--- | :---: | :--- | :--- |
| `/api/sales` | `GET` | Tendencias de ventas desde `SalesSnapshots` (`days` `1/7/30`) o `ProductSales` (`startDate`+`endDate`), sin fallback silencioso. | [`sales-stats.md`](sales-stats.md) |
| `/api/products/stats/:id` | `GET` | Ficha analítica de producto, DropScore dinámico, desglose financiero e historial diario winsorizado. | [`product-stats.md`](product-stats.md) |
| `/api/products/search` | `GET` | Búsqueda tokenizada case-insensitive (`Op.iLike`) por país, ordenamiento y paginación por página. | [`product-search.md`](product-search.md) |
| `/api/products/latest` | `GET` | Últimos productos añadidos al catálogo con simulación financiera inicial. | [`latest-products.md`](latest-products.md) |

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
   - Aplican rate limiting (`createLimiterMiddleware`) y cabeceras de seguridad (`helmet`).
   - Las rutas estáticas (`/search`, `/latest`) se registran **antes** de rutas parametrizadas (`/stats/:id`).
2. **Validadores, Paginación y Presenters (`apps/api/src/validators/`, `pagination/`, `presenters/`)**:
   - Validan exhaustivamente `req.query` y `req.params` lanzando `ValidationError` (`400 Bad Request`).
   - Serializan cursores Base64 (`cursorPagination.js`) exclusivamente en la capa HTTP.
   - Formatean precios por país mediante `pricingFormatter.js` y `formatPrice` de `@trendfinder/core/domain/math/formatPrice.js`.
3. **Dominio (`packages/core/src/domain/`)**:
   - Lógica de negocio 100% pura sin Express, Sequelize ni HTTP.
4. **Repositorios (`packages/core/src/infra/repositories/`)**:
   - Consultas nativas para PostgreSQL 19 (`Op.iLike`, `JSONB`, `TO_CHAR`).

---

## 🧪 Estrategia de Testing (Vitest + Supertest + PostgreSQL 19)

- **Unitarias (`apps/api/tests/unit/`)**: `queryValidators`, `cursorPagination`, `presenters` y `errorMiddleware` sin base de datos.
- **Integración (`apps/api/tests/integration/`)**: `salesRoutes`, `productsRoutes` y `serverMiddleware` ejecutados con **Supertest** contra la base `trendfinder_test` en **PostgreSQL 19** configurada en `.env.test` (`fileParallelism: false` + limpieza vía `TRUNCATE ... RESTART IDENTITY CASCADE`).
- **Ejecución**:
  - Windows PowerShell: `npm.cmd run test:api`
  - Linux / macOS: `npm run test:api`

Para levantar el servidor en local o desplegar en VPS con PM2/`systemd`, consulta [`apps/api/README.md`](../../apps/api/README.md).

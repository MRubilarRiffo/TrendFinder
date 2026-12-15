# TrendFinder — Documentación de API de Vendedores (`/api/sellers`)

Endpoints para consultar el directorio de proveedores Dropi (`Sellers`) y su ficha individual de rendimiento por periodo, operando **100% con paginación keyset por cursor** y métricas agregadas dinámicamente en PostgreSQL 19. Para listar y ordenar analíticamente los productos de un vendedor (incluyendo productos con `0` ventas), utilizar [`GET /api/sales?sellerId=:id`](sales-stats.md).

---

## 1. Listar Vendedores (`GET /api/sellers`)

Retorna el listado paginado por cursor de vendedores con sus métricas dinámicas calculadas en SQL sobre la ventana temporal solicitada (`productCount`, `totalStock` y `totalUnitsSold` desde `ProductSales`).

- **Método:** `GET`
- **Ruta:** `/api/sellers`

### Query Parameters

| Parámetro | Tipo | Descripción | Default | Requerido |
| :--- | :--- | :--- | :--- | :--- |
| `days` | `number` | Ventana estándar en días (`1`, `7`, `15`, `30`). Se ignora si se envía `startDate` + `endDate`. | `7` | No |
| `startDate` | `string` | Fecha inicial UTC (`YYYY-MM-DD`). Requiere `endDate`. | - | No |
| `endDate` | `string` | Fecha final UTC (`YYYY-MM-DD`). Requiere `startDate`. | - | No |
| `country` | `string` | País normalizado (`Colombia`, `Chile`, `México`, `Panamá`, `Ecuador`, `Perú`, `España`). | `null` | No |
| `badge` | `string` | Insignia de vendedor (`1` a `50` caracteres alfanuméricos, espacios, `_` o `-`; ej. `PREMIUM`, `VERIFICADO`). | `null` | No |
| `q` | `string` | Búsqueda opcional por nombre, tienda, `id` o `dropiId` (`2` a `100` caracteres útiles). | `null` | No |
| `sortBy` | `string` | Ordenamiento: `sales_desc`, `products_desc`, `stock_desc`, `name_asc`. | `sales_desc` | No |
| `cursor` | `string` | Cursor Base64 opaco para paginación keyset (`next`/`prev`). Soporta strings acotados (`1..255` chars) en `name_asc`. | `null` | No |
| `limit` | `number` | Resultados por página (`1` a `50`). | `10` | No |

### Respuesta (`200 OK`)

```json
{
  "success": true,
  "periodDays": 7,
  "pagination": {
    "nextCursor": "eyJ2YWx1ZSI6MjQwLCJpZCI6MTIsImRpciI6Im5leHQifQ==",
    "prevCursor": null,
    "hasMore": true,
    "limit": 10
  },
  "data": [
    {
      "id": 12,
      "dropiId": 2563,
      "country": "Chile",
      "name": "Importadora Glopi",
      "storeName": "glopi.cl",
      "badge": "PREMIUM",
      "planName": "SUPPLIER PREMIUM",
      "productCount": 18,
      "totalStock": 1450,
      "totalUnitsSold": 240
    }
  ]
}
```

> [!NOTE]
> Cuando se consulta un rango personalizado (`startDate` y `endDate`), la respuesta incluye además las propiedades `"startDate"` y `"endDate"`.

---

## 2. Detalle de Vendedor (`GET /api/sellers/:id`)

Retorna la ficha detallada de un vendedor junto con sus métricas dinámicas de catálogo, stock y unidades vendidas en el periodo evaluado.

- **Método:** `GET`
- **Ruta:** `/api/sellers/:id`

### Path & Query Parameters

| Parámetro | Ubicación | Tipo | Descripción | Default | Requerido |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `id` | `path` | `number` | Identificador interno positivo del vendedor en PostgreSQL. | - | **Sí** |
| `days` | `query` | `number` | Ventana estándar en días (`1`, `7`, `15`, `30`). | `7` | No |
| `startDate` | `query` | `string` | Fecha inicial UTC (`YYYY-MM-DD`). Requiere `endDate`. | - | No |
| `endDate` | `query` | `string` | Fecha final UTC (`YYYY-MM-DD`). Requiere `startDate`. | - | No |

### Respuesta (`200 OK`)

```json
{
  "success": true,
  "periodDays": 7,
  "data": {
    "id": 12,
    "dropiId": 2563,
    "country": "Chile",
    "name": "Importadora Glopi",
    "storeName": "glopi.cl",
    "badge": "PREMIUM",
    "planName": "SUPPLIER PREMIUM",
    "productCount": 18,
    "totalStock": 1450,
    "totalUnitsSold": 240
  }
}
```

---

## Flujo Interno (Clean Architecture)

```text
Request /api/sellers*
  │
  ├─ Middleware: createLimiterMiddleware (50 req / 15 min por IP)
  ├─ Router: createSellersRouter (apps/api/src/routes/sellersRoute.js: /, /:id)
  ├─ Controller: createSellersController (apps/api/src/controllers/sellersController.js)
  │   ├─ Valida parámetros (parsePeriodQuery, validateCountry, validateOptionalBadge, validateOptionalSearchTerm, validateSortKey, validateLimit, validatePositiveInt)
  │   ├─ Decodifica/codifica cursores Base64 en HTTP (decodeCursor, buildPaginationCursors)
  │   └─ Formatea respuestas mínimas con sellerPresenter.js
  │
  ├─ Domain UseCases (packages/core/src/domain/useCases/)
  │   └─ getSellers.js / getSellerDetails.js (comparten shared/dateWindow.js)
  │
  └─ Repository: SellerRepository (packages/core/src/infra/repositories/SellerRepository.js)
      ├─ Ejecuta 2 CTEs independientes (catalog_stats y sales_stats) para evitar fan-out entre Stocks (1:1) y ProductSales (1:N)
      └─ Construye predicados keyset con sqlSearch.js (buildKeysetClause, extractSearchTokens) y LIMIT limit + 1
```

### Códigos de Respuesta

| Código | Condición |
| :--- | :--- |
| `200` | Consulta ejecutada exitosamente. |
| `400` | `:id`, `days`, `startDate`/`endDate`, `country`, `badge`, `q`, `sortBy`, `cursor` o `limit` inválidos. |
| `404` | Vendedor no encontrado en `GET /api/sellers/:id`. |
| `429` | Rate limit excedido (`50 req / 15 min` por IP). |
| `500` | Error interno del servidor (sanitizado en producción). |

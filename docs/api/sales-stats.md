# TrendFinder — Documentación de API de Ventas (`GET /api/sales`)

## Obtener Estadísticas de Ventas (Top Tendencias)

Endpoint para consultar tendencias de ventas con paginación por cursores Base64. Opera con **separación estricta de fuente de datos** (sin fallback silencioso):

- **Periodos estándar (`days` $\in \{1, 7, 30\}$)**: Lee **exclusivamente** de `SalesSnapshots` (pre-calculados diariamente por `salesSnapshotRunner.js`).
- **Rangos personalizados (`startDate` + `endDate`)**: Lee **exclusivamente** de `ProductSales`, agregando en memoria con winsorización de Tukey.

- **Método:** `GET`
- **Ruta:** `/api/sales`

### Query Parameters
| Parámetro | Tipo | Descripción | Default | Opcional |
| :--- | :--- | :--- | :--- | :--- |
| `days` | `number` | Periodo del snapshot: `1`, `7` o `30` días (cuando no se envían fechas). | `7` | Sí |
| `startDate` | `string` | Fecha inicial ISO `YYYY-MM-DD` (requiere `endDate`). | `null` | Sí |
| `endDate` | `string` | Fecha final ISO `YYYY-MM-DD` (requiere `startDate`). | `null` | Sí |
| `country` | `string` | País normalizado (`Colombia`, `Chile`, `México`, `Panamá`, `Ecuador`, `Perú`, `España`). | `null` | Sí |
| `sortBy` | `string` | Orden: `profit`, `sales`, `revenue`, `performance`, `trend` o `breakout`. | `profit` | Sí |
| `limit` | `number` | Resultados por página (`1` a `50`). | `10` | Sí |
| `cursor` | `string` | Cursor Base64 de paginación (`nextCursor` / `prevCursor`). | `null` | Sí |

---

### Paginación (Cursor Pagination)

Cada respuesta incluye `pagination.prevCursor` y `pagination.nextCursor` para navegar bidireccionalmente:

```text
GET /api/sales?days=7&limit=10
GET /api/sales?days=7&limit=10&cursor={nextCursor}
GET /api/sales?days=7&limit=10&cursor={prevCursor}
GET /api/sales?startDate=2026-06-01&endDate=2026-06-10&sortBy=sales
```

- Si `prevCursor` es `null` → primera página.
- Si `nextCursor` es `null` → última página.

---

### Estructura de Respuesta (JSON)

Devuelve `200 OK`:

```json
{
  "success": true,
  "source": "snapshot",
  "periodDays": 7,
  "pagination": {
    "prevCursor": null,
    "nextCursor": "eyJ2YWx1ZSI6..."
  },
  "data": [
    {
      "productId": 341,
      "dropiId": 12345,
      "name": "Almohada Cervical Terapéutica",
      "country": "Chile",
      "image": "https://url-imagen...",
      "url": "https://dropi.cl/...",
      "price": "$ 9.000",
      "rawPrice": 9000,
      "stock": 45,
      "isDeclining": false,
      "isHighTicket": false,
      "hasLowStock": true,
      "isBreakout": false,
      "suggestedPriceCod": "$ 89.900",
      "unitProfitCod": "$ 20.000",
      "rawSuggestedPriceCod": 89900,
      "rawUnitProfitCod": 20000,
      "suggestedPricePrepaid": "$ 74.000",
      "unitProfitPrepaid": "$ 20.000",
      "rawSuggestedPricePrepaid": 74000,
      "rawUnitProfitPrepaid": 20000,
      "suggestedPrice": "$ 89.900",
      "unitProfit": "$ 20.000",
      "totalQuantitySold": 150,
      "totalRevenue": "$ 1.350.000",
      "totalProfit": "$ 300.000",
      "performanceRate": 22.22,
      "trendGrowth": 15.5,
      "breakoutScore": 0,
      "calculatedAt": "2026-06-10T00:00:00.000Z",
      "dailySales": [2, 5, 1, 10, 15, 30, 45],
      "dropScore": 86
    }
  ]
}
```

- `source`: `'snapshot'` cuando se consulta por `days`, o `'product_sale'` cuando se consulta por `startDate` + `endDate` (en cuyo caso también incluye `startDate` y `endDate` en la raíz).

---

## Origen y Cálculo de Snapshots

Los snapshots estándar (`1`, `7`, `30` días) son generados por `apps/workers/src/snapshots/salesSnapshotRunner.js` invocando `buildSalesSnapshots` de `@trendfinder/core/domain/useCases/buildSalesSnapshots.js` y almacenados en `SalesSnapshots` (`JSONB` en PostgreSQL 19).

| Métrica | Fórmula |
| :--- | :--- |
| `totalQuantitySold` | `SUM(quantitySold)` |
| `totalProfit` | `SUM(quantitySold × GREATEST(suggested_price - sale_price, 0))` |
| `totalRevenue` | `SUM(quantitySold × sale_price)` |
| `performanceRate` | `(totalProfit / totalRevenue) × 100` |
| `trendGrowth` | `((recentSales - oldSales) / oldSales) × 100` (suavizado logarítmico si `oldSales = 0`) |

### Ejecución del Worker de Snapshots en VPS

```bash
node --env-file=.env apps/workers/src/snapshots/salesSnapshotRunner.js
```

Se programa diariamente en el crontab del VPS con `flock -n`. Consulta [`docs/workers/vps-cron.md`](../workers/vps-cron.md) para el detalle completo.

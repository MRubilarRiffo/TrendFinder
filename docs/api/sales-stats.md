# TrendFinder — Documentación de API de Ventas (`GET /api/sales`)

## Obtener Estadísticas de Ventas (Top Tendencias)

Endpoint para consultar tendencias de ventas con paginación por cursores Base64 y recálculo financiero opcional sobre los 9 parámetros canónicos COD/Prepago. Opera con **separación estricta de fuente de datos** (sin fallback silencioso):

- **Periodos estándar (`days` $\in \{1, 7, 30\}$)**: Lee **exclusivamente** de `SalesSnapshots` (pre-calculados diariamente por `salesSnapshotRunner.js`). Mantiene `totalProfit` y `performanceRate` del snapshot para preservar el orden estable del cursor, mientras recalcula `suggestedPriceCod`, `unitProfitCod`, `suggestedPricePrepaid`, `unitProfitPrepaid` y `dropScore` según los parámetros financieros recibidos.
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
| `shippingCostPrepaid` | `number` | Costo de envío Prepago ($\ge 0$). | `5000` | Sí |
| `cpaPrepaid` | `number` | CPA Prepago ($\ge 0$). | `8000` | Sí |
| `desiredProfitPrepaid` | `number` | Ganancia neta deseada Prepago ($\ge 0$). | `8000` | Sí |
| `commissionPctPrepaid` | `number` | Comisión pasarela Prepago en decimal ($0 \le x < 1$). | `0.06` | Sí |
| `shippingCostCod` | `number` | Costo de envío COD ($\ge 0$). | `8000` | Sí |
| `cpaCod` | `number` | CPA COD ($\ge 0$). | `4000` | Sí |
| `desiredProfitCod` | `number` | Ganancia neta ponderada deseada COD ($\ge 0$). | `8000` | Sí |
| `deliveryRatePctCod` | `number` | Tasa efectiva de entrega COD en decimal ($0 < x \le 1$). | `0.7` | Sí |
| `failedShippingCostCod` | `number` | Costo de flete por devolución COD ($\ge 0$). | `8000` | Sí |

> [!NOTE]
> `validateFinancialParams` acepta **únicamente** las 9 claves canónicas anteriores. Cualquier valor no numérico, con caracteres residuales, negativo o fuera de rango responde `400 Bad Request` (`ValidationError`). Los alias genéricos heredados no son procesados.

---

### Paginación (Cursor Pagination)

Cada respuesta incluye `pagination.prevCursor` y `pagination.nextCursor` para navegar bidireccionalmente:

```text
GET /api/sales?days=7&limit=10
GET /api/sales?days=7&limit=10&cursor={nextCursor}
GET /api/sales?days=7&limit=10&cursor={prevCursor}
GET /api/sales?startDate=2026-06-01&endDate=2026-06-10&sortBy=sales
GET /api/sales?days=7&cpaCod=6000&desiredProfitCod=12000
```

- Si `prevCursor` es `null` → primera página.
- Si `nextCursor` es `null` → última página.

---

### Estructura de Respuesta (JSON)

Devuelve `200 OK` (contrato mínimo, con `image` proyectada como única URL principal vía SQL `SPLIT_PART`):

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
      "name": "Almohada Cervical Terapéutica",
      "country": "Chile",
      "image": "https://cdn.dropi.cl/img1.jpg",
      "url": "https://dropi.cl/...",
      "price": "$ 9.000",
      "suggestedPriceCod": "$ 36.429",
      "unitProfitCod": "$ 8.000",
      "suggestedPricePrepaid": "$ 31.915",
      "unitProfitPrepaid": "$ 8.000",
      "isDeclining": false,
      "isHighTicket": false,
      "hasLowStock": true,
      "isBreakout": false,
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

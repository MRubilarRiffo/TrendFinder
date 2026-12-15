# TrendFinder — Documentación de API de Ventas (`GET /api/sales`)

## Obtener Estadísticas de Ventas (Top Tendencias)

Endpoint para consultar tendencias de ventas con paginación por cursores Base64 y cálculo financiero en tiempo real sobre los 9 parámetros canónicos COD/Prepago. Opera con **una única fuente de verdad (`ProductSales`)**:

- **Periodos estándar (`days` $\in \{1, 7, 15, 30\}$)** y **rangos personalizados (`startDate` + `endDate`)**: Agregan directamente en PostgreSQL sobre `ProductSales` (`source: 'product_sale'`), calculando `totalRevenue`, `totalProfit`, `performanceRate`, `suggestedPriceCod`, `unitProfitCod`, `suggestedPricePrepaid`, `unitProfitPrepaid` y `dropScore` exclusivamente desde `Product.sale_price` (costo) + `financialParams`.
- **Filtro opcional por vendedor (`sellerId`)**: Sin `sellerId`, el ranking consulta únicamente productos con ventas (`> 0` unidades) en la ventana evaluada. Cuando se envía `sellerId`, la consulta parte de `Products` filtrado por vendedor con `LEFT JOIN` hacia `ProductSales`, incluyendo **todos los productos del vendedor** (incluso aquellos con `0` ventas en el periodo activo).
- Las series diarias reales (`dailySales`) desde `ProductSales` se consultan únicamente para los productos de la página activa (rellenando `0` para los días sin ventas).

- **Método:** `GET`
- **Ruta:** `/api/sales`

### Query Parameters

| Parámetro               | Tipo     | Descripción                                                                              | Default  | Opcional |
| :---------------------- | :------- | :--------------------------------------------------------------------------------------- | :------- | :------- |
| `days`                  | `number` | Periodo predefinido: `1`, `7`, `15` o `30` días (cuando no se envían fechas).            | `7`      | Sí       |
| `startDate`             | `string` | Fecha inicial ISO `YYYY-MM-DD` (requiere `endDate`).                                     | `null`   | Sí       |
| `endDate`               | `string` | Fecha final ISO `YYYY-MM-DD` (requiere `startDate`).                                     | `null`   | Sí       |
| `country`               | `string` | País normalizado (`Colombia`, `Chile`, `México`, `Panamá`, `Ecuador`, `Perú`, `España`). | `null`   | Sí       |
| `sellerId`              | `number` | ID interno positivo del vendedor (`1` a `2147483647`). Incluye productos con `0` ventas. | `null`   | Sí       |
| `sortBy`                | `string` | Orden: `profit`, `sales`, `sales_asc`, `revenue`, `performance`, `trend`, `breakout` o `dropScore`. | `profit` | Sí       |
| `limit`                 | `number` | Resultados por página (`1` a `50`).                                                      | `10`     | Sí       |
| `cursor`                | `string` | Cursor Base64 de paginación (`nextCursor` / `prevCursor`).                               | `null`   | Sí       |
| `shippingCostPrepaid`   | `number` | Costo de envío Prepago ($\ge 0$).                                                        | `5000`   | Sí       |
| `cpaPrepaid`            | `number` | CPA Prepago ($\ge 0$).                                                                   | `8000`   | Sí       |
| `desiredProfitPrepaid`  | `number` | Ganancia neta deseada Prepago ($\ge 0$).                                                 | `8000`   | Sí       |
| `commissionPctPrepaid`  | `number` | Comisión pasarela Prepago en decimal ($0 \le x < 1$).                                    | `0.06`   | Sí       |
| `shippingCostCod`       | `number` | Costo de envío COD ($\ge 0$).                                                            | `8000`   | Sí       |
| `cpaCod`                | `number` | CPA COD ($\ge 0$).                                                                       | `4000`   | Sí       |
| `desiredProfitCod`      | `number` | Ganancia neta ponderada deseada COD ($\ge 0$).                                           | `8000`   | Sí       |
| `deliveryRatePctCod`    | `number` | Tasa efectiva de entrega COD en decimal ($0 < x \le 1$).                                 | `0.7`    | Sí       |
| `failedShippingCostCod` | `number` | Costo de flete por devolución COD ($\ge 0$).                                             | `8000`   | Sí       |

> [!NOTE]
> `validateFinancialParams` acepta **únicamente** las 9 claves canónicas anteriores. Cualquier valor no numérico, con caracteres residuales, negativo o fuera de rango responde `400 Bad Request` (`ValidationError`). Los alias genéricos heredados no son procesados.

---

### Paginación (Cursor Pagination)

Cada respuesta incluye `pagination.prevCursor` y `pagination.nextCursor` para navegar bidireccionalmente:

```text
GET /api/sales?days=7&limit=10
GET /api/sales?days=15&limit=10
GET /api/sales?days=7&limit=10&cursor={nextCursor}
GET /api/sales?days=7&limit=10&cursor={prevCursor}
GET /api/sales?startDate=2026-06-01&endDate=2026-06-10&sortBy=sales
GET /api/sales?days=7&sellerId=12&sortBy=sales_asc&limit=10
GET /api/sales?days=7&sellerId=12&sortBy=dropScore&limit=10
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
    "source": "product_sale",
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
            "stock": 14,
            "price": "$ 9.000",
            "suggestedPriceCod": "$ 37.571",
            "unitProfitCod": "$ 8.000",
            "suggestedPricePrepaid": "$ 31.915",
            "unitProfitPrepaid": "$ 8.000",
            "isDeclining": false,
            "isHighTicket": false,
            "hasLowStock": true,
            "isBreakout": false,
            "totalQuantitySold": 150,
            "totalRevenue": "$ 5.635.715",
            "totalProfit": "$ 1.200.000",
            "performanceRate": 21.29,
            "trendGrowth": 15.5,
            "breakoutScore": 0,
            "calculatedAt": "2026-06-10T23:59:59.999Z",
            "dailySales": [2, 5, 1, 10, 15, 30, 45],
            "dropScore": 86
        }
    ]
}
```

- `source`: siempre `'product_sale'`. Cuando se consulta por `startDate` + `endDate`, la raíz también incluye `startDate` y `endDate`.

---

## Cálculo de Métricas sobre `ProductSales`

Las métricas se agregan directamente en PostgreSQL mediante `SalesRepository.aggregateSalesByDateRange` y se completan con `financialCalculations.js`:

| Métrica             | Fórmula                                                                                 |
| :------------------ | :-------------------------------------------------------------------------------------- |
| `totalQuantitySold` | `SUM(quantitySold)`                                                                     |
| `totalRevenue`      | `totalQuantitySold × financial.cod.suggestedPrice`                                      |
| `totalProfit`       | `totalQuantitySold × financial.cod.weightedProfit`                                      |
| `performanceRate`   | `(totalProfit / totalRevenue) × 100`                                                    |
| `trendGrowth`       | `((recentSales - oldSales) / oldSales) × 100` (suavizado logarítmico si `oldSales = 0`) |

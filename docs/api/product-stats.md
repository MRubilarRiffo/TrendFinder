# TrendFinder — Documentación de API de Productos (`GET /api/products/stats/:id`)

## Obtener Estadísticas de un Producto

Endpoint que retorna las estadísticas detalladas de ventas para un producto específico dentro de un rango de fechas. Incluye historial diario winsorizado, cálculo de DropScore, desglose financiero COD/prepago y stock actual.

- **Método:** `GET`
- **Ruta:** `/api/products/stats/:id`

### Path Parameters
| Parámetro | Tipo | Descripción | Obligatorio |
| :--- | :--- | :--- | :--- |
| `id` | `number` | ID primario del producto en PostgreSQL (entero positivo). | Sí |

### Query Parameters
| Parámetro | Tipo | Descripción | Default | Opcional |
| :--- | :--- | :--- | :--- | :--- |
| `startDate` | `string` | Fecha de inicio del periodo (`YYYY-MM-DD`). | `hace 30 días` | Sí |
| `endDate` | `string` | Fecha de fin del periodo (`YYYY-MM-DD`). | `hoy` | Sí |
| `country` | `string` | Filtro por país normalizado (`Colombia`, `Chile`, `México`, `Panamá`, `Ecuador`, `Perú`, `España`). | `null` | Sí |

---

## Flujo Interno (Clean Architecture)

```text
Request GET /api/products/stats/:id
  │
  ├─ Middleware: createLimiterMiddleware (50 req / 15 min por IP)
  │
  ├─ Controller: createProductsController.getStats (apps/api/src/controllers/productsController.js)
  │   ├─ Valida :id (validatePositiveInt), fechas (validateDateRange) y país (validateCountry) → 400
  │   ├─ Invoca caso de uso: getProductPerformance(params, { productPerformanceRepository })
  │   └─ Formatea respuesta con formatProductStatsResponse (apps/api/src/presenters/productPresenter.js) → 200
  │
  ├─ Domain UseCase: getProductPerformance (packages/core/src/domain/useCases/getProductPerformance.js)
  │   ├─ Resuelve ventana temporal UTC (resolveEvaluationPeriod)
  │   ├─ Consulta ProductPerformanceRepository.findProductPerformance (throws NotFoundError 404 si no existe)
  │   └─ Ejecuta funciones puras: calculateDropScore, calculateSuggestedPrices, winsorizeDailySales
  │
  └─ Repository: ProductPerformanceRepository (packages/core/src/infra/repositories/ProductPerformanceRepository.js)
      └─ Consulta PostgreSQL 19: Product + Stock + ProductSales en el rango UTC
```

---

## Estructura de Respuesta (JSON)

Devuelve `200 OK`:

```json
{
  "success": true,
  "period": {
    "startDate": "2026-02-01",
    "endDate": "2026-03-03",
    "daysEvaluated": 30
  },
  "data": {
    "productId": 341,
    "dropiId": 50234,
    "name": "Almohada Cervical Terapéutica",
    "country": "Chile",
    "image": "https://url-imagen...",
    "url": "https://dropi.cl/...",
    "stock": 85,
    "price": "$ 9.000",
    "rawPrice": 9000,
    "dropScore": 82,
    "isDeclining": false,
    "isHighTicket": false,
    "hasLowStock": false,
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
    "financialBreakdown": {
      "cod": { "suggestedPrice": 89900, "weightedProfit": 20000 },
      "prepaid": { "suggestedPrice": 74000, "netProfit": 20000 }
    },
    "salesInfo": {
      "totalQuantitySold": 150,
      "totalRevenue": "$ 1.350.000",
      "totalProfit": "$ 3.000.000",
      "salesAverage": 5,
      "maxDailySales": 12,
      "trendGrowthPercentage": 35,
      "isBreakout": false,
      "breakoutScore": 0
    },
    "salesHistory": [
      { "date": "2026-02-01", "quantity": 5 },
      { "date": "2026-02-02", "quantity": 8 },
      { "date": "2026-02-03", "quantity": 12 }
    ]
  }
}
```

### Errores Posibles
| Código | Causa |
| :--- | :--- |
| `400` | `:id` no es entero positivo, rango de fechas inválido o país no soportado. |
| `404` | Producto no encontrado o sin coincidencia con el filtro `country`. |
| `429` | Rate limit excedido (50 req / 15 min por IP). |
| `500` | Error interno (sanitizado en producción). |

### Modelos Involucrados
- `Product` (`Products`)
- `Stock` (`Stocks`, relación 1:1)
- `ProductSale` (`ProductSales`, relación 1:N)

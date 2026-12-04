# TrendFinder — Documentación de API de Productos (`GET /api/products/stats/:id`)

## Obtener Estadísticas de un Producto

Endpoint que retorna las estadísticas detalladas de ventas para un producto específico dentro de un rango de fechas. Incluye historial diario winsorizado, cálculo de DropScore, desglose financiero COD/Prepago calculado con los 9 parámetros canónicos (o sus defaults) y stock actual.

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
| `shippingCostPrepaid` | `number` | Costo de envío Prepago ($\ge 0$). | `5000` | Sí |
| `cpaPrepaid` | `number` | CPA Prepago ($\ge 0$). | `8000` | Sí |
| `desiredProfitPrepaid` | `number` | Ganancia neta deseada Prepago ($\ge 0$). | `8000` | Sí |
| `commissionPctPrepaid` | `number` | Comisión pasarela Prepago en decimal ($0 \le x < 1$). | `0.06` | Sí |
| `shippingCostCod` | `number` | Costo de envío COD ($\ge 0$). | `8000` | Sí |
| `cpaCod` | `number` | CPA COD ($\ge 0$). | `4000` | Sí |
| `desiredProfitCod` | `number` | Ganancia neta ponderada deseada COD ($\ge 0$). | `8000` | Sí |
| `deliveryRatePctCod` | `number` | Tasa efectiva de entrega COD en decimal ($0 < x \le 1$). | `0.7` | Sí |
| `failedShippingCostCod` | `number` | Costo de flete por devolución COD ($\ge 0$). | `8000` | Sí |

---

## Flujo Interno (Clean Architecture)

```text
Request GET /api/products/stats/:id
  │
  ├─ Middleware: createLimiterMiddleware (50 req / 15 min por IP)
  │
  ├─ Controller: createProductsController.getStats (apps/api/src/controllers/productsController.js)
  │   ├─ Valida :id (validatePositiveInt), fechas (validateDateRange), país (validateCountry) y los 9 parámetros financieros (validateFinancialParams) → 400
  │   ├─ Invoca caso de uso: getProductPerformance(params, { productPerformanceRepository })
  │   └─ Formatea respuesta con formatProductStatsResponse (apps/api/src/presenters/productPresenter.js) → 200
  │
  ├─ Domain UseCase: getProductPerformance (packages/core/src/domain/useCases/getProductPerformance.js)
  │   ├─ Valida parámetros financieros estrictos (parseFinancialParams)
  │   ├─ Resuelve ventana temporal UTC (resolveEvaluationPeriod)
  │   ├─ Consulta ProductPerformanceRepository.findProductPerformance (throws NotFoundError 404 si no existe)
  │   └─ Ejecuta funciones puras: calculateDropScore, calculateSuggestedPrices, winsorizeDailySales
  │
  └─ Repository: ProductPerformanceRepository (packages/core/src/infra/repositories/ProductPerformanceRepository.js)
      └─ Consulta PostgreSQL 19 con proyección mínima + primaryImageAttribute (SPLIT_PART): Product + Stock + ProductSales en el rango UTC
```

---

## Estructura de Respuesta (JSON)

Devuelve `200 OK` (contrato mínimo sin campos `raw*`, sin alias genéricos ni métricas redundantes):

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
    "image": "https://cdn.dropi.cl/img1.jpg",
    "url": "https://dropi.cl/...",
    "stock": 85,
    "price": "$ 9.000",
    "suggestedPriceCod": "$ 36.429",
    "unitProfitCod": "$ 8.000",
    "suggestedPricePrepaid": "$ 31.915",
    "unitProfitPrepaid": "$ 8.000",
    "dropScore": 82,
    "isHighTicket": false,
    "isDeclining": false,
    "hasLowStock": false,
    "salesInfo": {
      "totalQuantitySold": 150,
      "totalRevenue": "$ 1.350.000",
      "trendGrowthPercentage": 35,
      "maxDailySales": 12,
      "isBreakout": false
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
| `400` | `:id` no es entero positivo, rango de fechas inválido, país no soportado o algún parámetro financiero inválido. |
| `404` | Producto no encontrado o sin coincidencia con el filtro `country`. |
| `429` | Rate limit excedido (`50 req / 15 min` por IP). |
| `500` | Error interno (sanitizado en producción). |

### Modelos Involucrados
- `Product` (`Products`)
- `Stock` (`Stocks`, relación 1:1)
- `ProductSale` (`ProductSales`, relación 1:N)

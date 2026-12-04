# TrendFinder — Documentación de API de Configuración (`GET /api/config/financial-defaults`)

## Obtener Parámetros Financieros por Defecto

Endpoint que expone los **9 parámetros financieros canónicos por defecto** definidos en `@trendfinder/core` (`DEFAULT_FINANCIAL_PARAMS`). Actúa como **única fuente de verdad** para inicializar el simulador financiero del frontend (`FinancialInputsPanel`) sin valores hardcodeados en el cliente.

- **Método:** `GET`
- **Ruta:** `/api/config/financial-defaults`
- **Rate Limiting:** Sí (`createLimiterMiddleware`, `50 req / 15 min` por IP).

---

## Flujo Interno (Clean Architecture)

```text
Request GET /api/config/financial-defaults
  │
  ├─ Middleware: createLimiterMiddleware (50 req / 15 min por IP)
  │
  ├─ Router: createConfigRouter (apps/api/src/routes/configRoute.js)
  │
  ├─ Controller: createConfigController.getFinancialDefaultsConfig (apps/api/src/controllers/configController.js)
  │   └─ Invoca caso de uso: getFinancialDefaults()
  │
  └─ Domain UseCase: getFinancialDefaults (packages/core/src/domain/useCases/getFinancialDefaults.js)
      └─ Retorna { ...DEFAULT_FINANCIAL_PARAMS } desde financialCalculations.js
```

---

## Estructura de Respuesta (JSON)

Devuelve `200 OK`:

```json
{
  "success": true,
  "data": {
    "shippingCostPrepaid": 5000,
    "cpaPrepaid": 8000,
    "desiredProfitPrepaid": 8000,
    "commissionPctPrepaid": 0.06,
    "shippingCostCod": 8000,
    "cpaCod": 4000,
    "desiredProfitCod": 8000,
    "deliveryRatePctCod": 0.7,
    "failedShippingCostCod": 8000
  }
}
```

### Detalle de Parámetros Canónicos

| Campo | Modelo | Tipo / Rango Válido | Default | Descripción |
| :--- | :--- | :--- | :---: | :--- |
| `shippingCostPrepaid` | Prepago | `number` ($\ge 0$) | `5000` | Costo de envío estimado en moneda local. |
| `cpaPrepaid` | Prepago | `number` ($\ge 0$) | `8000` | Costo por adquisición publicitaria (CPA). |
| `desiredProfitPrepaid` | Prepago | `number` ($\ge 0$) | `8000` | Utilidad neta deseada por venta entregada. |
| `commissionPctPrepaid` | Prepago | `number` ($0 \le x < 1$) | `0.06` | Comisión de pasarela/plataforma en decimal (6%). |
| `shippingCostCod` | COD | `number` ($\ge 0$) | `8000` | Costo de envío en Pago Contra Entrega. |
| `cpaCod` | COD | `number` ($\ge 0$) | `4000` | Costo por adquisición publicitaria (CPA) COD. |
| `desiredProfitCod` | COD | `number` ($\ge 0$) | `8000` | Utilidad neta ponderada deseada por venta COD. |
| `deliveryRatePctCod` | COD | `number` ($0 < x \le 1$) | `0.7` | Tasa de entrega efectiva en decimal (70%). |
| `failedShippingCostCod` | COD | `number` ($\ge 0$) | `8000` | Costo de flete por devolución ante entrega fallida. |

### Errores Posibles

| Código | Causa |
| :--- | :--- |
| `429` | Rate limit excedido (`50 req / 15 min` por IP). |
| `500` | Error interno del servidor (sanitizado en producción). |

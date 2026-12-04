# TrendFinder — Documentación de API de Productos (`GET /api/products/search`)

## Buscar Productos (Search Engine)

Endpoint optimizado para búsqueda en el catálogo de Dropi. Implementa búsqueda multi-token case-insensitive (`Op.iLike` en PostgreSQL 19), coincidencia numérica por `dropiId` o `id`, sanitización de comodines SQL (`%`, `_`, `\`), filtro por país, ordenamiento, paginación por página y cálculo financiero dinámico COD/Prepago.

- **Método:** `GET`
- **Ruta:** `/api/products/search`

### Query Parameters
| Parámetro | Tipo | Descripción | Default | Requerido |
| :--- | :--- | :--- | :--- | :--- |
| `q` | `string` | Término de búsqueda (`2` a `100` caracteres útiles). | - | **Sí** |
| `country` | `string` | País normalizado (`Colombia`, `Chile`, `México`, `Panamá`, `Ecuador`, `Perú`, `España`). | `null` | No |
| `page` | `number` | Número de página (entero positivo `>= 1`). | `1` | No |
| `limit` | `number` | Productos por página (`1` a `50`). | `10` | No |
| `sortBy` | `string` | Orden: `recent`, `oldest`, `name_asc`, `name_desc`, `price_asc`, `price_desc`. | `recent` | No |
| `shippingCostPrepaid` | `number` | Costo de envío Prepago ($\ge 0$). | `5000` | No |
| `cpaPrepaid` | `number` | CPA Prepago ($\ge 0$). | `8000` | No |
| `desiredProfitPrepaid` | `number` | Ganancia neta deseada Prepago ($\ge 0$). | `8000` | No |
| `commissionPctPrepaid` | `number` | Comisión pasarela Prepago en decimal ($0 \le x < 1$). | `0.06` | No |
| `shippingCostCod` | `number` | Costo de envío COD ($\ge 0$). | `8000` | No |
| `cpaCod` | `number` | CPA COD ($\ge 0$). | `4000` | No |
| `desiredProfitCod` | `number` | Ganancia neta ponderada deseada COD ($\ge 0$). | `8000` | No |
| `deliveryRatePctCod` | `number` | Tasa efectiva de entrega COD en decimal ($0 < x \le 1$). | `0.7` | No |
| `failedShippingCostCod` | `number` | Costo de flete por devolución COD ($\ge 0$). | `8000` | No |

---

## Flujo Interno (Clean Architecture)

```text
Request GET /api/products/search?q=cepillo&country=Chile&page=1&limit=10&sortBy=recent
  │
  ├─ Middleware: createLimiterMiddleware (50 req / 15 min por IP)
  │
  ├─ Controller: createProductsController.search (apps/api/src/controllers/productsController.js)
  │   ├─ Valida q (2-100 chars), country, page, limit (1-50), sortBy y los 9 parámetros financieros (validateFinancialParams) → 400 si falla
  │   ├─ Invoca caso de uso: searchProducts(params, { productSearchRepository })
  │   └─ Formatea respuesta con formatSearchProductsResponse (apps/api/src/presenters/productPresenter.js) → 200
  │
  ├─ Domain UseCase: searchProducts (packages/core/src/domain/useCases/searchProducts.js)
  │   ├─ Valida parámetros financieros estrictos (parseFinancialParams)
  │   ├─ Consulta ProductSearchRepository.searchProducts
  │   └─ Mapea catálogo con cálculo financiero COD/Prepago (mapSearchProduct)
  │
  └─ Repository: ProductSearchRepository (packages/core/src/infra/repositories/ProductSearchRepository.js)
      ├─ Limpia comodines SQL (% _ \) mediante extractSearchTokens
      ├─ Combina tokens por AND usando Op.iLike en PostgreSQL 19
      ├─ Si q es numérico, agrega Op.or por dropiId e id
      └─ Ejecuta Product.findAndCountAll con proyección mínima (id, name, country, sale_price, primaryImageAttribute) + Stock, distinct: true, limit y offset
```

---

## Estructura de Respuesta (JSON)

Devuelve `200 OK`:

```json
{
  "success": true,
  "query": "cepillo",
  "pagination": {
    "page": 1,
    "limit": 10,
    "totalMatches": 24,
    "totalPages": 3,
    "hasNextPage": true,
    "hasPrevPage": false
  },
  "data": [
    {
      "productId": 580,
      "name": "Cepillo Alisador Eléctrico 3 en 1",
      "country": "Chile",
      "image": "https://cdn.dropi.cl/img1.jpg",
      "stock": 120,
      "price": "$ 15.000",
      "suggestedPriceCod": "$ 42.429",
      "unitProfitCod": "$ 8.000",
      "suggestedPricePrepaid": "$ 38.298",
      "unitProfitPrepaid": "$ 8.000"
    }
  ]
}
```

### Códigos de Respuesta
| Código | Condición |
| :--- | :--- |
| `200` | Búsqueda ejecutada (incluye `data: []` si no hay coincidencias). |
| `400` | `q` ausente/inválido, `country` inválido, `page`/`limit` no enteros positivos, `sortBy` no permitido o parámetros financieros inválidos. |
| `429` | Rate limit excedido (`50 req / 15 min` por IP). |
| `500` | Error interno (sanitizado en producción). |

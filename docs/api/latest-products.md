# TrendFinder — Documentación de API de Productos (`GET /api/products/latest`)

## Obtener Últimos Productos Agregados

Endpoint que retorna los productos más recientemente añadidos al catálogo en PostgreSQL 19, ordenados por `createdAt DESC, id DESC`, con proyección mínima pura (`productId`, `name`, `country`, `image`, `price` formateado y `stock`). Este endpoint no realiza ni acepta cálculos financieros.

- **Método:** `GET`
- **Ruta:** `/api/products/latest`

### Query Parameters
| Parámetro | Tipo | Descripción | Default | Opcional |
| :--- | :--- | :--- | :--- | :--- |
| `limit` | `number` | Cantidad de productos a retornar (`1` a `50`). | `10` | Sí |
| `country` | `string` | País normalizado (`Colombia`, `Chile`, `México`, `Panamá`, `Ecuador`, `Perú`, `España`). | `null` | Sí |

---

## Flujo Interno (Clean Architecture)

```text
Request GET /api/products/latest
  │
  ├─ Middleware: createLimiterMiddleware (50 req / 15 min por IP)
  │
  ├─ Controller: createProductsController.getLatest (apps/api/src/controllers/productsController.js)
  │   ├─ Valida limit (1-50) y country → 400 si son inválidos
  │   ├─ Invoca caso de uso: getLatestProducts({ limit, country }, { productCatalogueRepository })
  │   └─ Formatea respuesta con formatLatestProductsResponse (apps/api/src/presenters/productPresenter.js) → 200
  │
  ├─ Domain UseCase: getLatestProducts (packages/core/src/domain/useCases/getLatestProducts.js)
  │   ├─ Consulta ProductCatalogueRepository.findLatestProducts
  │   └─ Mapea catálogo con proyección mínima sin cálculo financiero (mapLatestProduct)
  │
  └─ Repository: ProductCatalogueRepository (packages/core/src/infra/repositories/ProductCatalogueRepository.js)
      └─ Consulta PostgreSQL 19: Product (id, name, country, sale_price, primaryImageAttribute) + Stock (quantity) ordenado por createdAt DESC, id DESC
```

---

## Estructura de Respuesta (JSON)

Devuelve `200 OK`:

```json
{
  "success": true,
  "totalReturned": 1,
  "data": [
    {
      "productId": 580,
      "name": "Cepillo Alisador Eléctrico",
      "country": "Colombia",
      "image": "https://cdn.dropi.co/img1.jpg",
      "price": "$ 45.000",
      "stock": 120
    }
  ]
}
```

### Errores Posibles
| Código | Causa |
| :--- | :--- |
| `400` | `country` no soportado o `limit` no entero positivo. |
| `429` | Rate limit excedido (`50 req / 15 min` por IP). |
| `500` | Error interno del servidor (sanitizado en producción). |

### Modelos Involucrados
- `Product` (`Products`)
- `Stock` (`Stocks`, relación 1:1)

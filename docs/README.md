# Índice Técnico de Documentación — TrendFinder

Bienvenido a la base de conocimiento técnico y arquitectura de **TrendFinder**. Este directorio reúne la arquitectura del monorepo, contratos de endpoints, especificaciones matemáticas y guías operativas de workers y frontend.

---

## 🗂️ Módulos de Documentación

### 1. 🏛️ Arquitectura y Dominio Central
- [`architecture.md`](architecture.md): Topología `npm workspaces`, fronteras de Clean Architecture / Arquitectura Hexagonal, esquema PostgreSQL 19 y flujo de datos.
- [`dropscore.md`](dropscore.md): Especificación matemática oficial del algoritmo **DropScore** ($35\%$ margen COD, $35\%$ volumen diario, $30\%$ crecimiento de tendencia y bono *breakout*).
- [Puerta de entrada de `@trendfinder/core`](../packages/core/README.md): Exports públicos, modelos Sequelize v6 y seeder masivo optimizado.

### 2. 🌐 API REST ([`docs/api/`](api/README.md))
- [`api/sales-stats.md`](api/sales-stats.md): Especificación de `GET /api/sales` (`SalesSnapshots` para `1/7/30` días vs `ProductSales` para rangos personalizados) y cursores Base64.
- [`api/product-stats.md`](api/product-stats.md): Especificación de `GET /api/products/stats/:id` con desglose financiero e historial diario winsorizado.
- [`api/product-search.md`](api/product-search.md): Especificación de `GET /api/products/search`.
- [`api/latest-products.md`](api/latest-products.md): Especificación de `GET /api/products/latest`.
- [Puerta de entrada de `@trendfinder/api`](../apps/api/README.md): Variables de entorno, comandos locales y despliegue PM2 / `systemd`.

### 3. 🤖 Bots & Workers ([`docs/workers/`](workers/README.md))
- [`workers/vps-cron.md`](workers/vps-cron.md): Despliegue en VPS Linux con `crontab`, `flock`, `node --env-file=.env` y auditoría en `WorkerRuns`.
- [`workers/resilience-proxies.md`](workers/resilience-proxies.md): Fail-fast de `proxies.txt` y `tokens.txt`, túneles TCP `HttpsProxyAgent` (`HTTP 405`) y rotación Round-Robin (`HTTP 429`).
- [`workers/inventory-guardrails.md`](workers/inventory-guardrails.md): Guardrails contra *Stock Zeroing*, retiros de lote, redistribución con `WorkerRuns` y Winsorización de Tukey.
- [`workers/troubleshooting.md`](workers/troubleshooting.md): Matriz de incidentes frecuentes y comandos de diagnóstico por SSH en VPS.
- [Puerta de entrada de `@trendfinder/workers`](../apps/workers/README.md): Configuración fail-fast y ejecución manual de `scraperRunner` y `salesSnapshotRunner`.

### 4. 💻 Frontend SPA ([`docs/web/`](web/README.md))
- [`web/architecture.md`](web/architecture.md): Arquitectura React 19 SPA, Vite 8 y cliente Axios centralizado (`trendFinder.js`).
- [`web/components.md`](web/components.md): Catálogo de componentes (`SmartBadges`, `FinancialInputsPanel`, gráficos).
- [`web/testing.md`](web/testing.md): Testing hermético con Vitest + MSW y Playwright E2E.
- [Puerta de entrada del frontend](../web/README.md): Cómo levantar la SPA en desarrollo local.

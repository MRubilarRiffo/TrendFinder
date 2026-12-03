# `@trendfinder/workers`

Procesos autónomos (*run-and-exit*) de **TrendFinder** para la ingesta horaria del catálogo de **Dropi** y el cálculo diario de snapshots de ventas en VPS Linux.

---

## Stack y Requisitos

- **Node.js**: `>= 24.x` (ESM nativo `"type": "module"`, carga de `.env` con `--env-file=.env`)
- **Núcleo**: `@trendfinder/core` (`syncInventoryBatch`, `buildSalesSnapshots`, `createDatabase`, `createRepositories`, `WorkerRunRepository`)
- **Red**: `axios` + `https-proxy-agent`
- **Concurrencia en VPS**: `flock` de Linux a nivel de kernel
- **Estado de Ejecución**: Tabla `WorkerRuns` en PostgreSQL 19

---

## Workers Disponibles

| Worker | Entrypoint | Script npm | Responsabilidad |
| :--- | :--- | :--- | :--- |
| **Scraper de Catálogo** | `src/scraper/scraperRunner.js` | `scraper` | Descarga catálogo Dropi por lotes concurrentes con rotación de proxies/tokens, detecta ventas reales con guardrails anti-anomalía (`syncInventoryBatch`) y registra estado en `WorkerRuns`. |
| **Snapshots de Ventas** | `src/snapshots/salesSnapshotRunner.js` | `snapshots` | Calcula snapshots cerrados a medianoche UTC para `1`, `7` y `30` días (`buildSalesSnapshots`) con *Winsorización de Tukey* en `dailySales` y registra estado en `WorkerRuns`. |

---

## Configuración Obligatoria (Fail-Fast)

Ambos workers validan estrictamente su configuración al iniciar y abortan con error explícito si falta cualquier requisito:

### 1. Variables de Entorno (`apps/workers/.env`)
Adicionalmente a `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` requeridas por `@trendfinder/core/infra/config/dbConfig.js` (y usadas por `@trendfinder/core/infra/database.js`), el scraper requiere:

```ini
NODE_ENV=production

# Base de datos PostgreSQL 19
DB_HOST=127.0.0.1
DB_PORT=5432
DB_NAME=trendfinder_db
DB_USER=trendfinder
DB_PASSWORD=tu_password
# DB_SSL=true

# Configuración global de Dropi
DROPI_IMG_URLS3=https://d39ru7awumhhs2.cloudfront.net/
DROPI_COUNTRIES=CL,CO
DROPI_PAGES_PER_BATCH=3
DROPI_PAGE_SIZE=40

# Endpoints por cada código listado en DROPI_COUNTRIES (CL, CO, MX, PA, EC, PE)
DROPI_CL_API_PRODUCTS=https://api.dropi.cl/integrations/products
DROPI_CL_DETAILS_PRODUCTS=https://app.dropi.cl/dashboard/product-details/
DROPI_CO_API_PRODUCTS=https://api.dropi.co/integrations/products
DROPI_CO_DETAILS_PRODUCTS=https://app.dropi.co/dashboard/product-details/
```

Opcionalmente puedes sobrescribir las rutas de los archivos de rotación mediante `DROPI_PROXIES_PATH` y `DROPI_TOKENS_PATH`.

### 2. Archivos de Proxies y Tokens (`apps/workers/config/`)
Copia las plantillas y rellénalas con credenciales reales (**ambos archivos están excluidos de Git**):

```bash
cp apps/workers/config/proxies.example.txt apps/workers/config/proxies.txt
cp apps/workers/config/tokens.example.txt apps/workers/config/tokens.txt
```

- `proxies.txt`: Al menos 1 proxy válido (`host:port:user:pass`, `host:port`, `http://user:pass@host:port` o `https://...`). **No existe fallback a IP local.**
- `tokens.txt`: Al menos 1 token de integración Dropi (rotación Round-Robin). **No existe fallback a variable de entorno.**

---

## Ejecución Manual y Pruebas

```powershell
# Windows PowerShell
npm.cmd run test:workers
npm.cmd --workspace=@trendfinder/workers run scraper
npm.cmd --workspace=@trendfinder/workers run snapshots
```

```bash
# Linux / macOS
npm run test:workers
npm --workspace=@trendfinder/workers run scraper
npm --workspace=@trendfinder/workers run snapshots
```

---

## Crontab en VPS con `flock`

Consulta la plantilla lista para usar en [`ops/crontab.example`](ops/crontab.example) y la guía operativa completa en [`docs/workers/vps-cron.md`](../../docs/workers/vps-cron.md):

```cron
0 * * * * cd /opt/trendfinder/apps/workers && flock -n /tmp/trendfinder-scraper.lock node --env-file=.env src/scraper/scraperRunner.js >> /var/log/trendfinder/scraper.log 2>&1
30 4 * * * cd /opt/trendfinder/apps/workers && flock -n /tmp/trendfinder-snapshots.lock node --env-file=.env src/snapshots/salesSnapshotRunner.js >> /var/log/trendfinder/snapshots.log 2>&1
```

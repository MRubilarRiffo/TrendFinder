# `@trendfinder/workers`

Procesos autónomos (_run-and-exit_) de **TrendFinder** para la ingesta horaria del catálogo de **Dropi** en VPS Linux.

---

## Stack y Requisitos

- **Node.js**: `>= 24.x` (ESM nativo `"type": "module"`, carga de `.env` con `--env-file=.env`)
- **Núcleo**: `@trendfinder/core` (`syncInventoryBatch`, `createDatabase`, `createRepositories`, `WorkerRunRepository`)
- **Red**: `axios` + `https-proxy-agent` (con caché de agentes `keepAlive` por proxy)
- **Concurrencia en VPS**: `flock` de Linux a nivel de kernel
- **Estado de Ejecución**: Tabla `WorkerRuns` en PostgreSQL 19

---

## Workers Disponibles

| Worker                  | Entrypoint                     | Script npm | Responsabilidad                                                                                                                                                                                    |
| :---------------------- | :----------------------------- | :--------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Scraper de Catálogo** | `src/scraper/scraperRunner.js` | `scraper`  | Descarga el catálogo Dropi por lotes concurrentes con rotación de proxies/tokens, pipelining de red/BD, detección de ventas orgánicas (`syncInventoryBatch`) y registro de estado en `WorkerRuns`. |

---

## Configuración Obligatoria (Fail-Fast)

El worker valida estrictamente su configuración al iniciar y aborta con error explícito si falta cualquier requisito:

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

# Configuración global de Dropi (actualmente activo: Chile / CL)
DROPI_IMG_URLS3=https://d39ru7awumhhs2.cloudfront.net/
DROPI_COUNTRIES=CL
DROPI_PAGES_PER_BATCH=3
DROPI_PAGE_SIZE=40 # Rango válido 1..40 (Dropi limita a 40 por página)

# Endpoints para cada país listado en DROPI_COUNTRIES
DROPI_CL_API_PRODUCTS=https://api.dropi.cl/integrations/products/index
DROPI_CL_DETAILS_PRODUCTS=https://app.dropi.cl/dashboard/product-details/
```

Opcionalmente puedes sobrescribir la ruta del archivo de cuentas pareadas mediante `DROPI_ACCOUNTS_PATH`.

### 2. Archivo de Cuentas Pareadas (`apps/workers/config/accounts.txt`)

Copia la plantilla y rellénala con pares reales `<proxy>|<token>` (**excluido de Git**). Cada token de Dropi está vinculado a su IP registrada; el emparejamiento 1:1 evita errores `HTTP 401`:

```bash
cp apps/workers/config/accounts.example.txt apps/workers/config/accounts.txt
```

- `accounts.txt`: Al menos 1 línea válida `<proxy>|<token>` (rotación Round-Robin; soporta `host:port:user:pass`, `host:port`, `http://user:pass@host:port` o `https://...` antes del separador `|`). **No existe fallback a IP local ni a token en `.env`.**

---

## Ejecución Manual y Pruebas

```powershell
# Windows PowerShell
npm.cmd run test:workers
npm.cmd --workspace=@trendfinder/workers run scraper
```

```bash
# Linux / macOS
npm run test:workers
npm --workspace=@trendfinder/workers run scraper
```

---

## Crontab en VPS con `flock`

Consulta la plantilla lista para usar en [`ops/crontab.example`](ops/crontab.example) y la guía operativa completa en [`docs/workers/vps-cron.md`](../../docs/workers/vps-cron.md):

```cron
0 * * * * cd /opt/trendfinder/apps/workers && flock -n /tmp/trendfinder-scraper.lock node --env-file=.env src/scraper/scraperRunner.js >> /var/log/trendfinder/scraper.log 2>&1
```

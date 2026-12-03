# Guía Operativa de Workers en VPS — Crontab, `flock` y `WorkerRuns`

Esta guía describe el modelo operativo de producción en **VPS Linux** para `@trendfinder/workers` (`apps/workers/`): `crontab`, `flock` a nivel del kernel y persistencia en `WorkerRuns`.

---

## 1. Modelo de Concurrencia y Estado

| Aspecto | Implementación Actual (`apps/workers`) |
| :--- | :--- |
| **Exclusión mutua (concurrencia)** | Kernel Linux **`flock -n /tmp/trendfinder-*.lock`** en crontab |
| **Estado de última ejecución** | Tabla PostgreSQL **`WorkerRuns`** (`WorkerRunRepository`) |
| **Carga de variables `.env`** | Nativo de Node 24: `node --env-file=.env` |
| **Proxies y Tokens Dropi** | **Fail-fast total**: `proxies.txt` y `tokens.txt` obligatorios y no vacíos |

### Ciclo de Ejecución en VPS

```mermaid
flowchart TD
    Cron["Cron Linux dispara comando"] --> Flock{"flock -n /tmp/trendfinder-*.lock"}
    Flock -- "Candado ocupado (otra corrida activa)" --> Skip["Sale inmediatamente sin solapar procesos"]
    Flock -- "Candado adquirido" --> Node["node --env-file=.env src/...Runner.js"]
    Node --> Validate["Validar DB_* + workerEnv + rotationStore (Fail-Fast)"]
    Validate -- "Error config / sin proxies o tokens" --> Exit1["Log error y exit(1) + kernel libera flock"]
    Validate -- "Válido" --> RunDB["WorkerRunRepository.startRun(workerName)"]
    RunDB --> Work["Ejecutar syncInventoryBatch o buildSalesSnapshots"]
    Work -- "Éxito" --> Finish["finishRun(run.id) + finally db.conn.close() + exit(0)"]
    Work -- "Fallo" --> Fail["failRun(run.id, err) + finally db.conn.close() + exit(1)"]
```

Incluso si el proceso recibe `SIGKILL` por falta de memoria (`OOM killer`), el kernel de Linux libera automáticamente el descriptor de archivo de `flock` al morir el proceso, eliminando el problema de candados huérfanos.

---

## 2. Requisitos Previos en el VPS

1. **Node.js `24+`** instalado (por ejemplo en `/usr/bin/node` o `/usr/local/bin/node`).
2. **Directorio de logs**:
   ```bash
   sudo mkdir -p /var/log/trendfinder
   sudo chown -R $USER:$USER /var/log/trendfinder
   ```
3. **Archivo `apps/workers/.env`** (nunca en Git) con:
   - Variables PostgreSQL 19: `NODE_ENV=production`, `DB_HOST`, `DB_PORT` (defecto `5432`), `DB_NAME`, `DB_USER`, `DB_PASSWORD` (y `DB_SSL=true` opcional).
   - Variables Dropi: `DROPI_IMG_URLS3`, `DROPI_COUNTRIES` (ej. `CL,CO`), `DROPI_<CODE>_API_PRODUCTS`, `DROPI_<CODE>_DETAILS_PRODUCTS` por cada país configurado, y opcionalmente `DROPI_PAGES_PER_BATCH` (defecto `3`) y `DROPI_PAGE_SIZE` (defecto `40`).
4. **Archivos de rotación en `apps/workers/config/`** (obligatorios y excluidos de Git):
   ```bash
   cd /opt/trendfinder/apps/workers
   cp config/proxies.example.txt config/proxies.txt
   cp config/tokens.example.txt config/tokens.txt
   ```
   Asegúrate de poblar `proxies.txt` y `tokens.txt` con al menos una entrada válida cada uno. Si alguno falta o está vacío, `createRotationStore` abortará inmediatamente antes de contactar a Dropi.

---

## 3. Configuración del Crontab (`apps/workers/ops/crontab.example`)

Edita el crontab del usuario que ejecuta los workers (`crontab -e`):

```cron
SHELL=/bin/bash
PATH=/usr/local/bin:/usr/bin:/bin

# Scraper horario de inventario Dropi (flock -n evita ejecuciones solapadas)
0 * * * * cd /opt/trendfinder/apps/workers && flock -n /tmp/trendfinder-scraper.lock node --env-file=.env src/scraper/scraperRunner.js >> /var/log/trendfinder/scraper.log 2>&1

# Snapshots diarios cerrados a medianoche UTC (04:30 UTC)
30 4 * * * cd /opt/trendfinder/apps/workers && flock -n /tmp/trendfinder-snapshots.lock node --env-file=.env src/snapshots/salesSnapshotRunner.js >> /var/log/trendfinder/snapshots.log 2>&1
```

> [!TIP]
> Ajusta `/opt/trendfinder` a la ruta real de despliegue en tu servidor y verifica con `which node` y `which flock` que ambos binarios se encuentren dentro del `PATH` declarado en el crontab.

---

## 4. Verificación Manual y Auditoría de `WorkerRuns`

### Prueba manual desde SSH
```bash
cd /opt/trendfinder/apps/workers

# Ejecutar scraper manualmente con carga nativa de .env
node --env-file=.env src/scraper/scraperRunner.js

# Ejecutar snapshots manualmente
node --env-file=.env src/snapshots/salesSnapshotRunner.js
```

### Inspección de logs y estado en PostgreSQL
```bash
# Logs operativos (tokens y proxies aparecen ofuscados automáticamente)
tail -n 100 /var/log/trendfinder/scraper.log
tail -n 100 /var/log/trendfinder/snapshots.log
```

En PostgreSQL, puedes auditar las últimas corridas y errores persistidos en la tabla `WorkerRuns`:
```sql
SELECT id, "workerName", status, "startedAt", "finishedAt", "errorMessage"
FROM "WorkerRuns"
ORDER BY id DESC
LIMIT 20;
```

### Verificar si hay un bloqueo `flock` activo
```bash
lsof /tmp/trendfinder-scraper.lock
lsof /tmp/trendfinder-snapshots.lock
```
No borres el archivo `/tmp/trendfinder-*.lock` si `lsof` muestra un proceso vivo: el bloqueo pertenece al descriptor abierto por `flock` mientras dura la corrida.

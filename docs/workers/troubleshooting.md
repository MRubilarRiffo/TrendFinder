# Matriz de Troubleshooting y Resolución de Incidentes en Workers

Procedimientos de diagnóstico rápido y comandos SSH para resolver incidencias operativas de `@trendfinder/workers` en el VPS Linux.

---

## 📌 1. Matriz de Síntomas y Acciones Rápidas

| Síntoma Observado | Causa Raíz Probable | Solución Operativa |
| :--- | :--- | :--- |
| **El cron termina inmediatamente** sin ejecutar trabajo. | `flock -n` detectó una corrida previa aún activa sobre `/tmp/trendfinder-*.lock`. | Verificar procesos vivos con `ps aux \| grep node` y `lsof /tmp/trendfinder-scraper.lock`. No borrar el archivo si hay un PID activo; el kernel lo libera al finalizar. |
| **Fallo inmediato al arrancar**: `Proxies file not found` / `Tokens file ... is empty`. | Falta `apps/workers/config/proxies.txt` o `tokens.txt`, o están vacíos (**fail-fast sin fallback**). | Copiar desde `.example.txt` y poblar al menos una entrada válida en cada archivo. |
| **Fallo inmediato al arrancar**: `Missing required PostgreSQL environment variables` o `Missing required worker environment variables`. | Variables faltantes en `.env` o ejecución sin `--env-file=.env`. | Verificar `.env` (`DB_*`, `DROPI_IMG_URLS3`, `DROPI_COUNTRIES`, `DROPI_<CODE>_*`) y ejecutar siempre con `node --env-file=.env`. |
| **`HTTP 429 ThrottleRequests`** en bucle. | Dropi limitó temporalmente la IP de salida o la clave de integración. | 1. Agregar más tokens válidos en `apps/workers/config/tokens.txt` (Round-Robin).<br>2. Agregar más proxies funcionales en `apps/workers/config/proxies.txt`. |
| **`HTTP 401 Unauthorized`** o `isSuccess: false`. | Token de integración expirado/revocado o bandera faltante en Colombia. | Renovar el token en `tokens.txt`. `dropiClient.js` inyecta `userVerified: true` automáticamente para Colombia. |
| **`ETIMEDOUT` / `ECONNREFUSED`** en reintentos. | Proxies caídos o bloqueados con latencia superior a 30s. | Probar cada proxy con `curl` y retirar los caídos de `proxies.txt`. |
| **Errores de conexión a PostgreSQL 19**. | Servicio `postgresql` caído, credenciales inválidas o `DB_SSL` requerido. | Revisar `systemctl status postgresql`, credenciales en `.env` (`DB_PORT=5432`) y activar `DB_SSL=true` si la BD exige TLS. |

---

## 💻 2. Comandos de Diagnóstico por SSH en VPS

### 2.1 Logs Operativos y Auditoría en PostgreSQL 19
```bash
# Logs de ejecución (tokens y proxies aparecen ofuscados)
tail -n 100 /var/log/trendfinder/scraper.log
tail -n 100 /var/log/trendfinder/snapshots.log

# Seguir en tiempo real
tail -f /var/log/trendfinder/scraper.log
```

Consultar corridas recientes en PostgreSQL 19:
```sql
SELECT id, "workerName", status, "startedAt", "finishedAt", "errorMessage"
FROM "WorkerRuns"
ORDER BY id DESC
LIMIT 20;
```

### 2.2 Inspeccionar Bloqueos `flock` Activos
```bash
lsof /tmp/trendfinder-scraper.lock
lsof /tmp/trendfinder-snapshots.lock
ps aux | grep -E "scraperRunner|salesSnapshotRunner"
```

### 2.3 Probar Salud de un Proxy hacia Dropi
```bash
curl -x http://usuario:password@host:port -I https://api.dropi.co
```
Si responde cabeceras HTTP en menos de 3 segundos, el túnel TCP `CONNECT` está sano. Si expira (`Connection timed out`), retíralo de `apps/workers/config/proxies.txt`.

### 2.4 Ejecución Manual Controlada
```bash
cd /opt/trendfinder/apps/workers
node --env-file=.env src/scraper/scraperRunner.js
node --env-file=.env src/snapshots/salesSnapshotRunner.js
```

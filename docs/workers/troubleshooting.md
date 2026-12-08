# Matriz de Troubleshooting y Resolución de Incidentes en Workers

Procedimientos de diagnóstico rápido y comandos SSH para resolver incidencias operativas de `@trendfinder/workers` en el VPS Linux.

---

## 📌 1. Matriz de Síntomas y Acciones Rápidas

| Síntoma Observado                                                                                                                                                        | Causa Raíz Probable                                                                       | Solución Operativa                                                                                                                                                      |
| :----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **El cron termina inmediatamente** sin ejecutar trabajo.                                                                                                                 | `flock -n` detectó una corrida previa aún activa sobre `/tmp/trendfinder-*.lock`.         | Verificar procesos vivos con `ps aux \| grep node` y `lsof /tmp/trendfinder-scraper.lock`. No borrar el archivo si hay un PID activo; el kernel lo libera al finalizar. |
| **Fallo inmediato al arrancar**: `Accounts file not found` / `Accounts file ... is empty` / `Invalid account entry`.                                                     | Falta `apps/workers/config/accounts.txt`, está vacío o una línea no cumple `<proxy>       | <token>` (**fail-fast sin fallback**).                                                                                                                                  | Copiar desde `accounts.example.txt` y poblar al menos una línea válida `<proxy>                  | <token>`. |
| **Fallo inmediato al arrancar**: `Missing required PostgreSQL environment variables`, `Missing required Dropi worker environment variables` o `Invalid DROPI_PAGE_SIZE`. | Variables faltantes en `.env`, `DROPI_PAGE_SIZE > 40`, o ejecución sin `--env-file=.env`. | Verificar `.env` (`DB_*`, `DROPI_IMG_URLS3`, `DROPI_COUNTRIES`, `DROPI_<CODE>_*`, `DROPI_PAGE_SIZE` en `1..40`) y ejecutar siempre con `node --env-file=.env`.          |
| **`HTTP 429 ThrottleRequests`** en bucle.                                                                                                                                | Dropi limitó temporalmente el par IP/token (`x-ratelimit-limit: 20`).                     | Agregar más pares válidos `<proxy>                                                                                                                                      | <token>`en`apps/workers/config/accounts.txt` (rotación Round-Robin).                             |
| **`HTTP 401 Unauthorized`** o `isSuccess: false`.                                                                                                                        | Token expirado/revocado o proxy cuya IP no coincide con la registrada para ese token.     | Verificar que cada línea `<proxy>                                                                                                                                       | <token>`en`accounts.txt` empareje el token con su IP autorizada y renovar credenciales vencidas. |
| **`ETIMEDOUT` / `ECONNREFUSED`** en reintentos.                                                                                                                          | Proxies caídos o bloqueados con latencia superior a 30s.                                  | Probar cada proxy con `curl` y retirar las entradas caídas de `accounts.txt`.                                                                                           |
| **Errores de conexión a PostgreSQL 19**.                                                                                                                                 | Servicio `postgresql` caído, credenciales inválidas o `DB_SSL` requerido.                 | Revisar `systemctl status postgresql`, credenciales en `.env` (`DB_PORT=5432`) y activar `DB_SSL=true` si la BD exige TLS.                                              |

---

## 💻 2. Comandos de Diagnóstico por SSH en VPS

### 2.1 Logs Operativos y Auditoría en PostgreSQL 19

```bash
# Logs de ejecución (tokens y proxies aparecen ofuscados)
tail -n 100 /var/log/trendfinder/scraper.log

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
ps aux | grep scraperRunner
```

### 2.3 Probar Salud de un Proxy hacia Dropi

```bash
curl -x http://usuario:password@host:port -I https://api.dropi.co
```

Si responde cabeceras HTTP en menos de 3 segundos, el túnel TCP `CONNECT` está sano. Si expira (`Connection timed out`), retira la cuenta correspondiente de `apps/workers/config/accounts.txt`.

### 2.4 Ejecución Manual Controlada

```bash
cd /opt/trendfinder/apps/workers
node --env-file=.env src/scraper/scraperRunner.js
```

# Guía del Agente — `@trendfinder/workers` (`apps/workers/`)

Este archivo define las directrices arquitectónicas, de concurrencia en VPS, seguridad de credenciales y pruebas para los workers autónomos ubicados en `apps/workers/`.

---

## 📌 Visión General

`@trendfinder/workers` agrupa los **Driving Adapters de CLI / Cron** para VPS:

- **Runtime**: Node.js `24+` en **JavaScript ESM** (`"type": "module"`).
- **Carga de entorno**: Nativa (`node --env-file=.env ...` / `--env-file-if-exists=.env`). **PROHIBIDO** importar `dotenv`.
- **Núcleo**: Delega los casos de uso (`syncInventoryBatch`, `buildSalesSnapshots`), la normalización de stock (`extractDropiTotalStock` desde `@trendfinder/core/domain/useCases/shared/dropiNormalization.js`) y la persistencia (`createDatabase`, `createRepositories`, `WorkerRunRepository`) a `@trendfinder/core`.
- **Testing**: **Vitest** (`npm.cmd run test:workers` en Windows PowerShell o `npm run test:workers` en Linux).

---

## 🏛️ Estructura y Responsabilidades (`src/`, `config/`, `ops/`)

```text
apps/workers/
├── config/
│   ├── proxies.example.txt          # Plantilla para config/proxies.txt (gitignored)
│   └── tokens.example.txt           # Plantilla para config/tokens.txt (gitignored)
├── ops/
│   └── crontab.example              # Crontab VPS con flock -n y node --env-file=.env
├── src/
│   ├── config/
│   │   └── workerEnv.js             # loadWorkerEnv (fail-fast sobre variables Dropi y países)
│   ├── adapters/dropi/
│   │   ├── rotationStore.js         # createRotationStore (fail-fast: proxies.txt y tokens.txt obligatorios)
│   │   └── dropiClient.js           # createDropiClient (Axios + HttpsProxyAgent + proxy:false)
│   ├── shared/
│   │   └── workerLifecycle.js       # executeTrackedWorker, isMainModule, runCliMain, sleep
│   ├── scraper/
│   │   └── scraperRunner.js         # runScraper, runScraperForCountry, main (usa extractDropiTotalStock de @trendfinder/core)
│   └── snapshots/
│       └── salesSnapshotRunner.js   # runSnapshots, main
└── tests/
    ├── unit/                        # workerEnv, rotationStore, dropiClient
    └── integration/                 # scraperRunner, salesSnapshotRunner sobre PostgreSQL 19 (trendfinder_test)
```

---

## 🔒 Reglas Inquebrantables de Workers y VPS

1. **Cero Candados en JavaScript y Cero `bot_state.json`**:
   - **PROHIBIDO** reintroducir `lockManager.js`, crear archivos `*.lock` desde Node.js o leer/escribir `bot_state.json`.
   - La exclusión mutua entre ejecuciones solapadas en el VPS se gestiona exclusivamente a nivel de sistema operativo con **Linux `flock`** (ver `ops/crontab.example` y `docs/workers/vps-cron.md`).
   - El estado de ejecuciones (`running`, `finished`, `failed`, `finishedAt`) se persiste en la tabla `WorkerRuns` mediante `repositories.workerRunRepository` (`startRun`, `finishRun`, `failRun`).
2. **Fail-Fast Total en Configuración y Credenciales**:
   - `loadWorkerEnv` falla explícitamente al inicio si faltan `DROPI_IMG_URLS3`, `DROPI_COUNTRIES`, o las URLs por país `DROPI_<CODE>_API_PRODUCTS` y `DROPI_<CODE>_DETAILS_PRODUCTS`.
   - `createRotationStore` exige que `proxies.txt` y `tokens.txt` existan y contengan al menos una entrada válida. **PROHIBIDO** hacer fallback a la IP pública local del servidor o a un token único en `.env`.
3. **Resiliencia HTTP con Dropi (`dropiClient.js`)**:
   - **Obligatorio** usar `HttpsProxyAgent` junto con `proxy: false` en Axios para crear túneles TCP `CONNECT` puros y evitar mutaciones `POST` $\to$ `GET` (`HTTP 405`).
   - Reintentos hasta `maxRetries = 5` rotando proxy aleatorio (`getRandomProxy`) y token secuencial Round-Robin (`getSequentialToken`).
   - Regla de Colombia (`isColombiaCountry`): incluir `userVerified: true` en el payload `POST`.
4. **Ofuscación de Secretos en Logs**:
   - Todo log de tokens o proxies debe pasar por `obfuscateToken()` y `maskProxyUrl()`. **PROHIBIDO** imprimir tokens completos o credenciales `user:pass` de proxies en consola o logs.
5. **Cierre Determinista de Conexiones**:
   - Tanto `runScraper` como `runSnapshots` deben cerrar el pool de Sequelize con `await db.conn.close()` dentro del bloque `finally` (cuando `closeDb` es verdadero) y terminar mediante `exitFn(0)` / `exitFn(1)` en `main()`.
6. **Testabilidad sin Efectos Secundarios al Importar**:
   - Los runners protegen su ejecución CLI con `isMainModule()` para permitir importar `runScraper` y `runSnapshots` en Vitest con dependencias inyectadas y PostgreSQL 19 (`trendfinder_test`).

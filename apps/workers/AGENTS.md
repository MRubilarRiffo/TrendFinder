# Guía del Agente — `@trendfinder/workers` (`apps/workers/`)

Este archivo define las directrices arquitectónicas, de concurrencia en VPS, seguridad de credenciales y pruebas para los workers autónomos ubicados en `apps/workers/`.

---

## 📌 Visión General

`@trendfinder/workers` agrupa los **Driving Adapters de CLI / Cron** para VPS:

- **Runtime**: Node.js `24+` en **JavaScript ESM** (`"type": "module"`).
- **Carga de entorno**: Nativa (`node --env-file=.env ...` / `--env-file-if-exists=.env`). **PROHIBIDO** importar `dotenv`.
- **Núcleo**: Delega el caso de uso (`syncInventoryBatch`) y la persistencia (`createDatabase`, `createRepositories`, `WorkerRunRepository`) a `@trendfinder/core`.
- **Testing**: **Vitest** (`npm.cmd run test:workers` en Windows PowerShell o `npm run test:workers` en Linux).

---

## 🏛️ Estructura y Responsabilidades (`src/`, `config/`, `ops/`)

```text
apps/workers/
├── config/
│   └── accounts.example.txt         # Plantilla para config/accounts.txt (<proxy>|<token>, gitignored)
├── ops/
│   └── crontab.example              # Crontab VPS con flock -n y node --env-file=.env
├── src/
│   ├── config/
│   │   └── workerEnv.js             # loadWorkerEnv (fail-fast sobre variables Dropi; país activo: CL; pageSize 1..40)
│   ├── adapters/dropi/
│   │   ├── accountRateLimiter.js    # Control de tasa por cuenta pareada
│   │   ├── rotationStore.js         # createRotationStore (fail-fast: accounts.txt 1:1 <proxy>|<token> obligatorio)
│   │   └── dropiClient.js           # createDropiClient (Axios + HttpsProxyAgent keepAlive cache + proxy:false)
│   ├── shared/
│   │   └── workerLifecycle.js       # executeTrackedWorker, isMainModule, runCliMain, sleep
│   └── scraper/
│       └── scraperRunner.js         # runScraper (categoryIdCache + sellerIdCache), runScraperForCountry, main (pipelining red/BD)
└── tests/
    ├── unit/                        # workerEnv, rotationStore, dropiClient, workerLifecycle
    └── integration/                 # scraperRunner sobre PostgreSQL 19 (trendfinder_test)
```

---

## 🔒 Reglas Inquebrantables de Workers y VPS

1. **Cero Candados en JavaScript y Cero `bot_state.json`**:
    - **PROHIBIDO** reintroducir `lockManager.js`, crear archivos `*.lock` desde Node.js o leer/escribir `bot_state.json`.
    - La exclusión mutua entre ejecuciones solapadas en el VPS se gestiona exclusivamente a nivel de sistema operativo con **Linux `flock`** (ver `ops/crontab.example` y `docs/workers/vps-cron.md`).
    - El estado de ejecuciones (`running`, `finished`, `failed`, `finishedAt`) se persiste en la tabla `WorkerRuns` mediante `repositories.workerRunRepository` (`startRun`, `finishRun`, `failRun`).
2. **Fail-Fast Total en Configuración y Credenciales**:
    - `loadWorkerEnv` falla explícitamente al inicio si faltan `DROPI_IMG_URLS3`, `DROPI_COUNTRIES`, las URLs por país `DROPI_<CODE>_API_PRODUCTS`/`DROPI_<CODE>_DETAILS_PRODUCTS`, o si `DROPI_PAGE_SIZE` está fuera de `1..40`.
    - `createRotationStore` exige que `accounts.txt` exista y contenga al menos una línea válida `<proxy>|<token>` (emparejamiento 1:1 estricto). **PROHIBIDO** hacer fallback a la IP pública local del servidor o a un token único en `.env`.
3. **Resiliencia HTTP con Dropi (`dropiClient.js`)**:
    - **Obligatorio** usar `HttpsProxyAgent` (cacheado por `proxyUrl` con `keepAlive: true`) junto con `proxy: false` en Axios y cuentas pareadas 1:1 (`getNextAccount()`) para establecer túneles TCP `CONNECT` puros y evitar `HTTP 401`/`HTTP 405`.
    - Estrategia de reintentos diferenciada por código HTTP:
        - `400` / `404`: fail-fast inmediato sin reintento.
        - `401`: reintentar únicamente sobre cuentas aún no probadas en la petición (fail-fast cuando todas fallan `401`).
        - `429`: respetar cabecera `Retry-After` con jitter (o backoff exponencial corto) rotando a la siguiente cuenta pareada.
        - `5xx` / red / payload `isSuccess: false`: backoff exponencial con jitter rotando cuenta pareada.
    - Regla de Colombia (`isColombiaCountry`): incluir `userVerified: true` en el payload `POST` cuando se habilite Colombia.
4. **Ofuscación de Secretos en Logs**:
    - Todo log de tokens o proxies debe pasar por `obfuscateToken()` y `maskProxyUrl()`. **PROHIBIDO** imprimir tokens completos o credenciales `user:pass` de proxies en consola o logs.
5. **Cierre Determinista de Conexiones**:
    - `runScraper` debe cerrar el pool de Sequelize con `await db.conn.close()` dentro del bloque `finally` (cuando `closeDb` es verdadero), liberar agentes HTTP cacheados y terminar mediante `exitFn(0)` / `exitFn(1)` en `main()`.
6. **Testabilidad y Cachés por Ejecución (`sellerIdCache`)**:
    - El runner protege su ejecución CLI con `isMainModule()` para permitir importar `runScraper` en Vitest con dependencias inyectadas y PostgreSQL 19 (`trendfinder_test`).
    - `runScraper` instancia `categoryIdCache` y `sellerIdCache = new Map()` por ejecución y los propaga hacia `runScraperForCountry` $\to$ `syncBatchToDatabase` $\to$ `syncInventoryBatch` para evitar upserts duplicados de `Sellers` entre lotes y sincronizar `SellerId` desde `product.user` con `0` peticiones HTTP adicionales a Dropi.

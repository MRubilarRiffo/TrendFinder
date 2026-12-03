---
trigger: always_on
description: Reglas de seguridad globales, carga nativa de entorno en Node 24, protección de secretos y exclusión estricta de archivos sensibles en Git.
---

# Regla: Seguridad Global, Entorno y Protección de Secretos

Esta regla establece las directrices inquebrantables de seguridad informática, gestión de variables de entorno, protección de credenciales y exclusión en Git para todo el monorepo **TrendFinder**.

---

## 1. Archivos Estrictamente Sensibles y Exclusión de Git

Los siguientes archivos y carpetas **NUNCA** deben incluirse en commits ni subirse al repositorio remoto bajo ninguna circunstancia (ver `.gitignore`):

- **Archivos de Entorno**: `.env`, `.env.*`, `.env.development`, `.env.production`, `*.local`.
  - Solo se permiten plantillas explícitas sin credenciales (como `.example`).
- **Credenciales y Rotación de Scraping (Dropi)**:
  - `apps/workers/config/proxies.txt` (usar `proxies.example.txt` como plantilla).
  - `apps/workers/config/tokens.txt` (usar `tokens.example.txt` como plantilla).
  - Cualquier archivo `proxies.txt` o `tokens.txt` en la raíz o subcarpetas.
- **Archivos de Bloqueo y Estado de Procesos**:
  - `*.lock`, `app.lock`, `/tmp/trendfinder-*.lock`, `bot_state.json`.
- **Registros, Logs y Reportes Temporales**:
  - Carpetas `logs/`, `test-results/`, `playwright-report/`, `graphify-out/`, archivos `*.log`, `npm-debug.log*`.
- **Bloqueos y Salidas de Compilación**:
  - `package-lock.json`, `node_modules/`, `dist/`, `dist-ssr/`.

---

## 2. Variables de Entorno Nativas (Node 24+, Cero `dotenv`)

- **PROHIBIDO** instalar o importar `dotenv` en `packages/core`, `apps/api` o `apps/workers`.
- El runtime obligatorio es **Node.js 24+** con carga nativa mediante `--env-file=.env` (producción/VPS) o `--env-file-if-exists=.env` (scripts locales `start`, `dev`, `scraper`, `snapshots`).
- **Validación Fail-Fast**:
  - `loadDbConfig` (`packages/core/src/infra/config/dbConfig.js`) exige `DB_HOST`, `DB_NAME`, `DB_USER` y `DB_PASSWORD` en todos los entornos (incluyendo `NODE_ENV=test` vía `.env.test`).
  - `loadWorkerEnv` (`apps/workers/src/config/workerEnv.js`) exige `DROPI_IMG_URLS3`, `DROPI_COUNTRIES` y `DROPI_<CODE>_API_PRODUCTS` / `DROPI_<CODE>_DETAILS_PRODUCTS` por país.
  - `createRotationStore` (`apps/workers/src/adapters/dropi/rotationStore.js`) exige la existencia y contenido no vacío de `proxies.txt` y `tokens.txt`, sin fallback silencioso a IP local ni a un token único en entorno.

---

## 3. Ocultamiento y Ofuscación de Secretos en Logs y Errores HTTP

- **Workers (`apps/workers/`)**:
  - **PROHIBIDO** imprimir tokens completos de Dropi, contraseñas de base de datos o credenciales `user:pass` de proxies en logs o consola.
  - Usar siempre `obfuscateToken()` y `maskProxyUrl()` de `apps/workers/src/adapters/dropi/rotationStore.js` al emitir trazas de depuración.
- **API HTTP (`apps/api/`)**:
  - En `NODE_ENV === 'production'`, `createErrorMiddleware` (`apps/api/src/middleware/errorMiddleware.js`) sanitiza cualquier error `>= 500` respondiendo `{ success: false, error: 'Error interno del servidor' }` sin filtrar detalles de SQL ni rutas internas.
  - Nunca incluir API keys, tokens JWT ni credenciales hardcodeadas en componentes de `web/` ni en adaptadores de `apps/api/`.

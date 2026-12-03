# `@trendfinder/api`

Servicio HTTP REST de **TrendFinder** construido con **Express 5** en JavaScript ESM sobre **Node.js 24+** y conectado al núcleo `@trendfinder/core`.

---

## Stack y Dependencias

- **Runtime**: Node.js `>= 24.x` (ESM nativo, carga de `.env` mediante `--env-file-if-exists=.env`)
- **HTTP**: `express` (`^5.3.0`), `helmet`, `cors`, `morgan`, `express-rate-limit`
- **Dominio y Persistencia**: `@trendfinder/core` (`Sequelize v6`, PostgreSQL 19 como única base de datos)
- **Testing**: `vitest` + `supertest`

---

## Variables de Entorno

Definir en `apps/api/.env` (o pasarlas vía entorno del proceso/systemd/PM2; **nunca commitear `.env`**):

```ini
NODE_ENV=development
PORT=3005

DB_HOST=127.0.0.1
DB_PORT=5432
DB_NAME=trendfinder_db
DB_USER=trendfinder
DB_PASSWORD=tu_password
# DB_SSL=true
```

> `createDatabase(process.env)` de `@trendfinder/core/infra/database.js` aplica validación *fail-fast* sobre `DB_HOST`, `DB_NAME`, `DB_USER` y `DB_PASSWORD` en todos los entornos (incluyendo `test` vía `.env.test`).

---

## Endpoints Disponibles

Todas las rutas se montan bajo `/api` en `src/routes/apiRouter.js`:

| Método | Ruta | Fuente de Datos / Caso de Uso | Parámetros Principales |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/sales` | `getSalesPerformance`: `SalesSnapshots` para `days` $\in \{1,7,30\}$ **o** `ProductSales` para `startDate`+`endDate` (sin fallback silencioso). | `days`, `startDate`, `endDate`, `country`, `sortBy`, `limit`, `cursor` |
| `GET` | `/api/products/search` | `searchProducts` | `q` (2–100 caracteres), `country`, `limit` (1–50), `page`, `sortBy` |
| `GET` | `/api/products/latest` | `getLatestProducts` | `limit` (1–50), `country` |
| `GET` | `/api/products/stats/:id` | `getProductPerformance` | `:id` (entero positivo), `startDate`, `endDate`, `country` |

Las rutas inexistentes devuelven `404` con `{ "success": false, "error": "Ruta no encontrada" }`.

---

## Comandos Locales

Desde la raíz del monorepo (o dentro de `apps/api/`):

```powershell
# Windows PowerShell
npm.cmd run test:api
npm.cmd --workspace=@trendfinder/api run start
```

```bash
# Linux / macOS
npm run test:api
npm --workspace=@trendfinder/api run dev     # node --watch --env-file-if-exists=.env src/main.js
npm --workspace=@trendfinder/api run start   # node --env-file-if-exists=.env src/main.js
```

---

## Despliegue en VPS (PM2 / systemd)

La API corre como proceso HTTP persistente (por ejemplo detrás de Nginx como reverse proxy con `app.set('trust proxy', 1)` ya configurado en `src/server.js`):

### Opción A: PM2
```bash
cd /opt/trendfinder/apps/api
NODE_ENV=production pm2 start src/main.js --name trendfinder-api --node-args="--env-file=.env"
```

### Opción B: systemd (`/etc/systemd/system/trendfinder-api.service`)
```ini
[Unit]
Description=TrendFinder REST API
After=network.target postgresql.service

[Service]
Type=simple
User=trendfinder
WorkingDirectory=/opt/trendfinder/apps/api
Environment=NODE_ENV=production
ExecStart=/usr/bin/node --env-file=.env src/main.js
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

`src/main.js` captura `SIGINT` y `SIGTERM` mediante `createGracefulShutdown` para cerrar el servidor HTTP y el pool PostgreSQL (`db.conn.close()`) de forma ordenada.

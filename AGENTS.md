# Instrucciones Maestras del Proyecto — TrendFinder

Este archivo es la **guía maestra operativa y arquitectónica** para cualquier agente o desarrollador que trabaje en el monorepo **TrendFinder**.

---

## 📌 Descripción del Proyecto

**TrendFinder** es una plataforma de inteligencia de mercado y análisis de e-commerce diseñada para identificar productos ganadores, monitorear inventarios y analizar tendencias de ventas sobre el catálogo de **Dropi** en múltiples países (`Colombia`, `Chile`, `México`, `Panamá`, `Ecuador`, `Perú`, `España`).

El repositorio opera como un **monorepo modular** con **npm workspaces** sobre **Node.js 24+ (JavaScript ESM, `"type": "module"`, carga nativa `--env-file`, cero `dotenv`)**:

```text
TrendFinder/
├── .agents/
│   └── rules/                                   # Reglas transversales (always_on)
│       ├── 01-dropscore-and-financial-domain.md # Especificación matemática de DropScore y finanzas
│       ├── 02-security-and-environment.md       # Secretos, --env-file nativo y exclusiones Git
│       ├── 03-git-workflow.md                   # Verificación monorepo, SemVer y commits
│       ├── 04-monorepo-and-vps-architecture.md  # Fronteras hexagonales y despliegue VPS
│       └── 05-web-frontend.md                   # Frontend SPA, React 19.3.1 y Soft-UI v2.0
├── AGENTS.md                                    # Guía maestra del monorepo (este archivo)
├── package.json                                 # Workspaces (packages/*, apps/*) y scripts test:*
├── packages/
│   ├── core/                                    # @trendfinder/core (Dominio puro + Infra Sequelize + Migraciones)
│   │   ├── AGENTS.md                            # 📖 Reglas específicas de @trendfinder/core
│   │   ├── .sequelizerc                         # Configuración de rutas para sequelize-cli
│   │   └── README.md                            # Guía de exports y uso del núcleo
├── apps/
│   ├── api/                                     # @trendfinder/api (Express 5 HTTP Driving Adapter)
│   │   ├── AGENTS.md                            # 📖 Reglas específicas de la API REST
│   │   ├── README.md                            # Endpoints, Swagger, nodemon y despliegue PM2/systemd
│   │   └── nodemon.json                         # Recarga local observando apps/api/src y packages/core/src
│   └── workers/                                 # @trendfinder/workers (VPS Cron Driving Adapter - scraper)
│       ├── AGENTS.md                            # 📖 Reglas específicas del scraper Dropi
│       ├── README.md                            # Configuración fail-fast y ejecución manual/cron
│       └── ops/crontab.example                  # Plantilla crontab VPS con Linux flock
├── web/                                         # Frontend React 19 + Vite SPA
│   ├── AGENTS.md                                # 📖 Reglas específicas del Frontend
│   └── package.json
├── docs/                                        # Documentación técnica y operativa
│   ├── architecture.md                          # Arquitectura hexagonal y flujo de datos monorepo
│   ├── dropscore.md                             # Especificación matemática de DropScore
│   ├── api/                                     # Especificación de endpoints REST (incl. Sellers y búsqueda por cursor)
│   ├── web/                                     # Arquitectura, componentes y testing del Frontend
│   └── workers/
│       └── vps-cron.md                          # Guía operativa VPS (flock, crontab, WorkerRuns)
└── .env.test.example                            # Plantilla PostgreSQL 19 (trendfinder_test) para Vitest
```

---

## 🏛️ Jerarquía de Agentes y Reglas

1. **Nivel Raíz (Global)**:
    - Este archivo (`AGENTS.md`) y `.agents/rules/01`..`05` definen el dominio de negocio, arquitectura hexagonal, seguridad, Git, despliegue VPS y frontend SPA en todo el repositorio.
2. **Por Paquete / Aplicación**:
    - [`packages/core/AGENTS.md`](packages/core/AGENTS.md): Pureza de `src/domain/`, parámetros financieros canónicos (`DEFAULT_FINANCIAL_PARAMS` + validación estricta sin alias), proyección mínima SQL con `primaryImageAttribute` (`SPLIT_PART`), 7 modelos Sequelize v6 para PostgreSQL 19 (`Products`, `Sellers`, `ProductVariations`, `Stocks`, `Categories`, `ProductSales`, `WorkerRuns` + pivote `ProductCategory`), migraciones con `sequelize-cli`, categorías reales de Dropi + `'Otros'` y repositorios por lotes (incluyendo `SellerRepository` y `sqlSearch.js`).
    - [`apps/api/AGENTS.md`](apps/api/AGENTS.md): Express 5, validadores estrictos (`validateFinancialParams`, `validateOptionalPositiveInt`), `GET /api/config/financial-defaults`, `GET /api/sales` con filtro opcional `sellerId` (incluyendo productos con `0` ventas), 8 criterios `sortBy` (`profit`, `sales`, `sales_asc`, `revenue`, `performance`, `trend`, `breakout`, `dropScore`) y campo `stock`, endpoints de vendedores (`/api/sellers`, `/api/sellers/:id`), búsqueda 100% por cursor (`GET /api/products/search` rechazando `?page=` con `400`), campo `seller` en `GET /api/products/stats/:id`, OpenAPI 3.1.0 (`/api/docs`, `/api/docs.json`), `nodemon.json`, cursores Base64 en capa HTTP y fuente única `ProductSales` en `GET /api/sales`.
    - [`apps/workers/AGENTS.md`](apps/workers/AGENTS.md): Concurrencia por Linux `flock` (cero `lockManager.js`, cero `*.lock` en JS, cero `bot_state.json`), fail-fast en `accounts.txt` (`<proxy>|<token>` 1:1), `DROPI_PAGE_SIZE` en `1..40`, foco actual en Chile (`CL`), `sellerIdCache` compartido por ejecución y túneles `HttpsProxyAgent` con `keepAlive`.
    - [`web/AGENTS.md`](web/AGENTS.md): React 19.3.1 SPA, Vite, CSS Modules, Axios (`trendFinder.js`), defaults guiados por API (`GET /api/config/financial-defaults`), rutas `/`, `/products` (centro analítico unificado con `?sellerId=` y 8 criterios de ordenamiento), `/sellers` y `/product/:id`, componentes reutilizables (`PeriodFilter`, `SearchBar`, `ProductCard`), Vitest + MSW y Playwright E2E.

---

## 🎯 Dominio Central: Algoritmo DropScore

El **DropScore** evalúa la viabilidad comercial de un producto en un entero entre `0` y `100`:
$$DropScore = (P_{\text{perf}} \times 0.35) + (P_{\text{vol}} \times 0.35) + (P_{\text{growth}} \times 0.30) + \text{Bono}_{\text{breakout}}$$

- **Margen COD ($P\_{\text{perf}}$, 35%)**: Margen $\ge 80\% \to 100$ pts; $\le 20\% \to 0$ pts.
- **Volumen diario ($P\_{\text{vol}}$, 35%)**: Normalizado sobre meta de 15 unidades/día.
- **Crecimiento de tendencia ($P\_{\text{growth}}$, 30%)**: Aceleración entre la segunda y la primera mitad del periodo evaluado.
- **Bono de Despegue ($\text{Bono}\_{\text{breakout}}$)**: +15 puntos si arranca desde 0 ventas previas con tracción reciente ($\ge 2$ unidades).

Consultar `.agents/rules/01-dropscore-and-financial-domain.md` y `docs/dropscore.md` para el detalle completo.

---

## 🔐 Seguridad y Archivos Estrictamente Excluidos

Nunca incluir en commits ni exponer:

- `.env`, `.env.*`, `*.local`.
- `apps/workers/config/accounts.txt` (solo su `accounts.example.txt`).
- `*.lock`, `bot_state.json`, `logs/`, `*.log`, `test-results/`, `playwright-report/`, `package-lock.json`.

---

## 🚀 Comandos Rápidos de Verificación

### Workspaces Backend (Vitest)

En **Windows PowerShell** (usar `npm.cmd`):

```powershell
npm.cmd test              # Ejecuta core, api y workers
npm.cmd run test:core
npm.cmd run test:api
npm.cmd run test:workers
npm.cmd run migrate       # Ejecuta migraciones pendientes con sequelize-cli
npm.cmd run migrate:undo  # Revierte la última migración aplicada
npm.cmd run seed          # Carga masiva optimizada en PostgreSQL 19 (admite --products=N --days=N --reset)
```

En **Linux / macOS**:

```bash
npm test
```

### Frontend SPA (`web/`)

```powershell
cd web
npm.cmd test              # Vitest + MSW
npm.cmd run test:e2e      # Playwright E2E
npm.cmd run lint          # ESLint (0 errores, 0 advertencias)
```

(En Linux/macOS sustituir `npm.cmd` por `npm`).

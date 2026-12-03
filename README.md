# 🚀 TrendFinder — Market Intelligence & E-commerce Analytics

**TrendFinder** es una plataforma de inteligencia de mercado y análisis predictivo de e-commerce diseñada para identificar productos ganadores (*winning products*), monitorear inventarios mayoristas y rastrear tendencias de ventas sobre el catálogo de **Dropi** en múltiples países (`Colombia`, `Chile`, `México`, `Panamá`, `Ecuador`, `Perú` y `España`).

---

## 🏛️ Arquitectura del Monorepo

El repositorio opera como un **monorepo modular** con **npm workspaces** sobre **Node.js 24+ (JavaScript ESM, `"type": "module"`, carga nativa `--env-file`)** y **PostgreSQL 19 + Sequelize v6** como única fuente de verdad:

```text
TrendFinder/
├── package.json                       # Workspaces (packages/*, apps/*) y scripts test / seed
├── packages/
│   └── core/                          # @trendfinder/core (Dominio puro + Infraestructura PostgreSQL 19)
│       ├── AGENTS.md                  # Reglas arquitectónicas del núcleo
│       └── README.md                  # Exports públicos, modelos y seeder masivo
├── apps/
│   ├── api/                           # @trendfinder/api (Express 5 HTTP Driving Adapter)
│   │   ├── AGENTS.md                  # Reglas HTTP, validación y cursores Base64
│   │   └── README.md                  # Endpoints, desarrollo y despliegue PM2/systemd
│   └── workers/                       # @trendfinder/workers (VPS Cron Driving Adapters con flock)
│       ├── AGENTS.md                  # Reglas de fail-fast, proxies y WorkerRuns
│       ├── README.md                  # Configuración Dropi y ejecución manual/cron
│       └── ops/crontab.example        # Plantilla crontab VPS con flock -n
├── web/                               # Frontend SPA (React 19, Vite 8, CSS Modules)
│   ├── AGENTS.md
│   └── README.md
├── docs/                              # Documentación técnica profunda
│   ├── README.md                      # Índice general de documentación
│   ├── architecture.md                # Arquitectura hexagonal y esquema PostgreSQL 19
│   ├── dropscore.md                   # Especificación matemática de DropScore
│   ├── api/                           # Contratos detallados de endpoints REST
│   ├── workers/                       # Guías VPS cron, resiliencia, guardrails y troubleshooting
│   └── web/                           # Arquitectura SPA, componentes y testing
├── .agents/rules/                     # Reglas transversales (DropScore, seguridad, Git, VPS)
├── .env.test.example                  # Plantilla PostgreSQL 19 (trendfinder_test) para Vitest
└── AGENTS.md                          # Directrices maestras del repositorio
```

---

## 📚 Documentación en Dos Niveles

| Subsistema | Puerta de Entrada (`README.md`) | Documentación Profunda (`docs/`) |
| :--- | :--- | :--- |
| 🧠 **Núcleo & BD** | [`packages/core/README.md`](packages/core/README.md) | [`docs/architecture.md`](docs/architecture.md) · [`docs/dropscore.md`](docs/dropscore.md) |
| 🌐 **API REST** | [`apps/api/README.md`](apps/api/README.md) | [`docs/api/README.md`](docs/api/README.md) · [Endpoints REST](docs/api/sales-stats.md) |
| 🤖 **Workers VPS** | [`apps/workers/README.md`](apps/workers/README.md) | [`docs/workers/README.md`](docs/workers/README.md) · [`docs/workers/vps-cron.md`](docs/workers/vps-cron.md) |
| 💻 **Frontend SPA** | [`web/README.md`](web/README.md) | [`docs/web/README.md`](docs/web/README.md) · [Componentes](docs/web/components.md) · [Testing](docs/web/testing.md) |

---

## ⚡ Inicio Rápido

### 1. Instalar dependencias del monorepo
```powershell
# Windows PowerShell (usar npm.cmd)
npm.cmd install
```
```bash
# Linux / macOS
npm install
```

### 2. Poblar PostgreSQL 19 con datos de prueba (Seeder optimizado)
Configura las variables `DB_*` en `.env` y ejecuta:
```powershell
npm.cmd run seed -- --products=2000 --days=30 --reset
```

### 3. Levantar API REST y Frontend SPA
```powershell
# Terminal 1 — API Express 5 (puerto 3005)
npm.cmd --workspace=@trendfinder/api run dev

# Terminal 2 — Frontend React 19 + Vite (puerto 5173)
cd web
npm.cmd install
npm.cmd run dev
```

---

## 🧪 Verificación Automatizada

```powershell
# Backend completo: @trendfinder/core, @trendfinder/api y @trendfinder/workers (Vitest)
# Requiere .env.test (desde .env.test.example) apuntando a trendfinder_test en PostgreSQL 19
npm.cmd test

# Frontend SPA (Vitest + MSW, Playwright E2E y ESLint)
cd web
npm.cmd test
npm.cmd run test:e2e
npm.cmd run lint
```
*(En Linux / macOS sustituir `npm.cmd` por `npm`).*

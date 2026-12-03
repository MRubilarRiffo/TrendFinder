# Documentación Técnica — Bots & Workers (`@trendfinder/workers`)

Esta sección reúne las guías técnicas sobre operación en VPS, resiliencia de red, guardrails de inventario y diagnóstico de los workers autónomos de **TrendFinder**.

---

## 📌 Guías Especializadas del Módulo

| Guía | Contenido Principal | Archivo |
| :--- | :--- | :--- |
| ⏰ **VPS Crontab y `flock`** | Exclusión mutua con `flock -n`, carga nativa de `.env` en Node 24 (`--env-file=.env`) y estado en `WorkerRuns`. | [`vps-cron.md`](vps-cron.md) |
| 🛡️ **Resiliencia y Proxies** | Validación fail-fast de `proxies.txt` y `tokens.txt`, túneles TCP `HttpsProxyAgent` (`HTTP 405`), Round-Robin (`HTTP 429`) y reintentos. | [`resilience-proxies.md`](resilience-proxies.md) |
| 📊 **Guardrails de Ingesta** | Discriminación de ventas reales: *Stock Zeroing*, retiros de lote, redistribución con `WorkerRuns` y Winsorización de Tukey. | [`inventory-guardrails.md`](inventory-guardrails.md) |
| 🚨 **Troubleshooting Operativo** | Matriz de incidentes frecuentes (`429`, `401`, proxies caídos, bloqueos `flock`, PostgreSQL 19) y comandos SSH. | [`troubleshooting.md`](troubleshooting.md) |

---

## 🔄 Flujo de Ejecución de los Workers

```mermaid
flowchart TD
    subgraph Origen["Dropi API"]
        API["Catálogos Regionales Dropi"]
    end

    subgraph Workers["Procesos Run-and-Exit (Linux flock + cron)"]
        Scraper["apps/workers/src/scraper/scraperRunner.js\n(Cada 1 hora · flock /tmp/trendfinder-scraper.lock)"]
        Snapshots["apps/workers/src/snapshots/salesSnapshotRunner.js\n(Diario · flock /tmp/trendfinder-snapshots.lock)"]
    end

    subgraph BD["PostgreSQL 19"]
        Raw["Products, Stocks, Categories, ProductSales, WorkerRuns"]
        Snap["SalesSnapshots (JSONB)"]
    end

    API -->|Ráfagas concurrentes + Proxies obligatorios| Scraper
    Scraper -->|syncInventoryBatch + WorkerRun| Raw
    Raw -->|buildSalesSnapshots| Snapshots
    Snapshots -->|Almacena snapshots 1/7/30d + WorkerRun| Snap
```

Para la guía de inicio rápido y variables de entorno, consulta [`apps/workers/README.md`](../../apps/workers/README.md).

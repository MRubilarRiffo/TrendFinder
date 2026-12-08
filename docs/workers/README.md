# Documentación Técnica — Bots & Workers (`@trendfinder/workers`)

Esta sección reúne las guías técnicas sobre operación en VPS, resiliencia de red, guardrails de inventario y diagnóstico de los workers autónomos de **TrendFinder**.

---

## 📌 Guías Especializadas del Módulo

| Guía                             | Contenido Principal                                                                                                          | Archivo                                                                                        |
| :------------------------------- | :--------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------- |
| ⏰ **VPS Crontab y `flock`**     | Exclusión mutua con `flock -n`, carga nativa de `.env` en Node 24 (`--env-file=.env`) y estado en `WorkerRuns`.              | [`vps-cron.md`](vps-cron.md)                                                                   |
| 🛡️ **Resiliencia y Proxies**     | Validación fail-fast de `accounts.txt` (`<proxy>                                                                             | <token>`), túneles TCP `HttpsProxyAgent` (`keepAlive`), Round-Robin (`HTTP 429`) y reintentos. | [`resilience-proxies.md`](resilience-proxies.md) |
| 📊 **Guardrails de Ingesta**     | Discriminación de ventas reales: _Stock Zeroing_, retiros de lote, redistribución con `WorkerRuns` y Winsorización de Tukey. | [`inventory-guardrails.md`](inventory-guardrails.md)                                           |
| 🚨 **Troubleshooting Operativo** | Matriz de incidentes frecuentes (`429`, `401`, proxies caídos, bloqueos `flock`, PostgreSQL 19) y comandos SSH.              | [`troubleshooting.md`](troubleshooting.md)                                                     |

---

## 🔄 Flujo de Ejecución de los Workers

```mermaid
flowchart TD
    subgraph Origen["Dropi API"]
        API["Catálogo Dropi (Chile CL)"]
    end

    subgraph Workers["Proceso Run-and-Exit (Linux flock + cron)"]
        Scraper["apps/workers/src/scraper/scraperRunner.js\n(Cada 1 hora · flock /tmp/trendfinder-scraper.lock)"]
    end

    subgraph BD["PostgreSQL 19"]
        Raw["Products, ProductVariations, Stocks, Categories, ProductSales, WorkerRuns"]
    end

    API -->|Ráfagas concurrentes + Proxies keepAlive obligatorios| Scraper
    Scraper -->|syncInventoryBatch por lotes + WorkerRun| Raw
```

Para la guía de inicio rápido y variables de entorno, consulta [`apps/workers/README.md`](../../apps/workers/README.md).

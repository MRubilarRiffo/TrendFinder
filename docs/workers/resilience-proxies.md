# Guía de Resiliencia de Red, Cuentas Pareadas y Evasión de Bloqueos

Esta guía documenta la infraestructura de red implementada en [`apps/workers/src/adapters/dropi/`](../../apps/workers/src/adapters/dropi/dropiClient.js) para cumplir con el enlace IP-token y los _rate limits_ de la API de Dropi.

---

## 📌 1. Los Desafíos de Red con Dropi

La API de Dropi aplica tres restricciones críticas verificadas en producción:

1. **Enlace estricto IP $\leftrightarrow$ Token**: Cada `dropi-integration-key` está vinculado a su IP registrada; mezclar proxies aleatorios con tokens distintos provoca `HTTP 401 Access denied`.
2. **Laravel WAF (`ThrottleRequests`)**: Impone límites (`x-ratelimit-limit: 20` / `x-ratelimit-remaining`) por par IP/token, respondiendo `HTTP 429 Too Many Requests` con cabecera `Retry-After` al excederlos.
3. **Tope de `pageSize = 40`**: Dropi limita las páginas a máximo `40` elementos (`DROPI_PAGE_SIZE` validado en `1..40`; valores superiores truncan o devuelven `0` resultados).

---

## 🛡️ 2. Túneles TCP `CONNECT` con `HttpsProxyAgent` Cacheado (`keepAlive`)

Al enviar peticiones `POST` a través de proxies HTTP estándar, muchos intermediarios mutan la petición a `GET` o descartan el payload JSON (`HTTP 405 Method Not Allowed`).

En [`dropiClient.js`](../../apps/workers/src/adapters/dropi/dropiClient.js), cada `proxyUrl` reutiliza un `HttpsProxyAgent(proxyUrl, { keepAlive: true })` cacheado en memoria con `proxy: false` en Axios, evitando repetir handshakes TLS en cada petición:

```javascript
import { HttpsProxyAgent } from 'https-proxy-agent';

const response = await httpClient({
    url: apiUrl,
    method: 'POST',
    headers,
    data: body,
    timeout: 30000,
    httpsAgent: getCachedProxyAgent(proxyUrl),
    proxy: false // OBLIGATORIO: desactiva el proxy transparente de Axios
});
```

---

## 🔑 3. Cuentas Pareadas 1:1 Obligatorias (`accounts.txt`)

Ubicación por defecto (sobrescribible vía `DROPI_ACCOUNTS_PATH`):

```text
apps/workers/config/accounts.txt
```

_(Excluido de Git; usar `apps/workers/config/accounts.example.txt` como plantilla)._

### Formato Estricto por Línea (`<proxy>|<token>`)

Cada línea activa debe contener exactamente un separador `|` con ambos lados no vacíos (se ignoran líneas en blanco y comentarios `#`):

- **Con autenticación básica**: `host:port:user:pass|<token>` (proxy normalizado a `http://user:pass@host:port`).
- **Con autenticación en URL**: `http://user:pass@host:port|<token>` o `https://...|<token>`.
- **Sin autenticación (IP autorizada)**: `host:port|<token>`.

### Política Fail-Fast (Cero Fallback)

1. `createRotationStore` en [`rotationStore.js`](../../apps/workers/src/adapters/dropi/rotationStore.js) exige que `accounts.txt` exista, no esté vacío y todas sus líneas cumplan `<proxy>|<token>`. Si falla cualquier validación, el worker **aborta inmediatamente**. **No existe fallback a la IP pública del servidor ni a un token en `.env`.**
2. `getNextAccount()` rota los pares `{ proxyUrl, token }` en orden **Round-Robin** estricto para distribuir la carga por debajo del _rate limit_ de Dropi.
3. **Ofuscación en Logs**: Todas las trazas usan `obfuscateToken()` y `maskProxyUrl()` para nunca exponer tokens completos ni credenciales `user:pass` de proxies.

---

## 🔁 4. Estrategia de Reintentos y Excepciones Regionales

- **`HTTP 400` / `404`**: Fail-fast inmediato sin reintento ni espera.
- **`HTTP 401`**: Reintenta únicamente sobre cuentas aún no probadas; aborta inmediatamente si todas las cuentas responden `401`.
- **`HTTP 429`**: Respeta la cabecera `Retry-After` con jitter acotado (o backoff exponencial corto) y rota al siguiente par `<proxy>|<token>`.
- **`HTTP 5xx` / red / `isSuccess: false`**: Backoff exponencial con jitter hasta `maxRetries = 5` rotando par `<proxy>|<token>`.
- **Ráfagas Concurrentes + Pipelining**: [`scraperRunner.js`](../../apps/workers/src/scraper/scraperRunner.js) descarga lotes de `DROPI_PAGES_PER_BATCH` páginas, detiene la paginación inmediatamente cuando `data.length < pageSize` y solapa la descarga del siguiente lote con la escritura en PostgreSQL del lote actual.
- **Excepción Colombia**: Para `Colombia`, `dropiClient.js` añade automáticamente `userVerified: true` en el payload `POST`.

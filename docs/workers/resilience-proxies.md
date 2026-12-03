# Guía de Resiliencia de Red, Proxies y Evasión de Bloqueos

Esta guía documenta la infraestructura de red implementada en [`apps/workers/src/adapters/dropi/`](../../apps/workers/src/adapters/dropi/dropiClient.js) para evadir los sistemas de protección perimetral y *rate limits* de la API de Dropi.

---

## 📌 1. Los Desafíos de Red con Dropi

La API de Dropi cuenta con dos capas principales de protección:
1. **Laravel WAF (`ThrottleRequests`)**: Aplica límites estrictos de peticiones por minuto basándose en la IP de origen y la clave de integración (`dropi-integration-key`). Si se superan, responde con `HTTP 429 Too Many Requests`.
2. **Cortafuegos Perimetral (Cloudflare)**: Analiza el comportamiento HTTP y bloquea solicitudes con cabeceras anómalas o proxies transparentes mal configurados.

---

## 🛡️ 2. Túneles TCP `CONNECT` con `HttpsProxyAgent` (`HTTP 405`)

Al enviar peticiones `POST` a través de proxies HTTP estándar, muchos intermediarios mutan la petición a `GET` o descartan el payload JSON, causando que Dropi responda con `HTTP 405 Method Not Allowed`.

En [`dropiClient.js`](../../apps/workers/src/adapters/dropi/dropiClient.js), cada solicitud crea un túnel TCP `CONNECT` ciego de extremo a extremo desactivando el proxy nativo de Axios:

```javascript
import { HttpsProxyAgent } from 'https-proxy-agent';

const response = await httpClient({
    url: apiUrl,
    method: 'POST',
    headers,
    data: body,
    timeout: 30000,
    httpsAgent: new HttpsProxyAgent(proxyUrl),
    proxy: false // OBLIGATORIO: desactiva el proxy transparente de Axios
});
```

---

## 🌐 3. Pool de Proxies Obligatorio (`proxies.txt`)

Ubicación por defecto (sobrescribible vía `DROPI_PROXIES_PATH`):
```text
apps/workers/config/proxies.txt
```
*(Excluido de Git; usar `apps/workers/config/proxies.example.txt` como plantilla).*

### Formatos Soportados por Línea (`parseProxyLine`)
- **Con autenticación básica**: `host:port:user:pass` (convertido a `http://user:pass@host:port`).
- **Con autenticación en URL**: `http://user:pass@host:port` o `https://...`.
- **Sin autenticación (IP autorizada)**: `host:port`.

### Política Fail-Fast (Cero Fallback)
`createRotationStore` en [`rotationStore.js`](../../apps/workers/src/adapters/dropi/rotationStore.js) exige que `proxies.txt` exista y contenga al menos una línea válida (ignorando líneas vacías y comentarios `#`). Si falta o está vacío, el worker **aborta inmediatamente** con error explícito. **No existe fallback a la IP pública del servidor.**

---

## 🔑 4. Rotación Secuencial de Tokens (`tokens.txt`)

Ubicación por defecto (sobrescribible vía `DROPI_TOKENS_PATH`):
```text
apps/workers/config/tokens.txt
```
*(Excluido de Git; usar `apps/workers/config/tokens.example.txt` como plantilla).*

1. `createRotationStore` exige que `tokens.txt` exista y tenga al menos un token válido (**cero fallback** a variables de entorno).
2. `getSequentialToken()` entrega un token distinto en modo **Round-Robin** por cada petición (`tokens[currentTokenIndex]`).
3. **Ofuscación en Logs**: Todas las trazas usan `obfuscateToken()` y `maskProxyUrl()` para nunca exponer tokens completos ni credenciales `user:pass` de proxies.

---

## 🔁 5. Estrategia de Reintentos y Excepciones Regionales

- **Reintentos por Página**: Hasta **5 intentos** (`maxRetries = 5`), rotando a otro proxy aleatorio (`getRandomProxy()`) y siguiente token en cada intento fallido.
- **Ráfagas Concurrentes Escalonadas**: En [`scraperRunner.js`](../../apps/workers/src/scraper/scraperRunner.js), las páginas se descargan en lotes (`DROPI_PAGES_PER_BATCH = 3`) con escalonamiento de `150 ms` entre peticiones.
- **Excepción Colombia**: Para `Colombia`, `dropiClient.js` añade automáticamente `userVerified: true` en el payload `POST`.

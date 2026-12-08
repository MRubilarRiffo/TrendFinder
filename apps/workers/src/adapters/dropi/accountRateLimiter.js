const DEFAULT_MAX_REQUESTS_PER_ACCOUNT = 20;
const DEFAULT_MAX_REQUESTS_PER_IP = 60;
const DEFAULT_WINDOW_MS = 62000;
const DEFAULT_MIN_IP_INTERVAL_MS = 1000;
const DEFAULT_RATE_LIMIT_COOLDOWN_MS = 30000;
const MAX_RATE_LIMIT_COOLDOWN_MS = 60000;
const MAX_RETRY_AFTER_JITTER_MS = 250;

export const buildAccountKey = ({ proxyUrl, token }) => `${proxyUrl || 'direct'}|${token}`;
export const buildIpKey = ({ proxyUrl }) => proxyUrl || 'direct';

const parseRetryAfterMs = (headers, nowMs) => {
    if (!headers || typeof headers !== 'object') return null;

    const rawValue = headers['retry-after'] ?? headers['Retry-After'];
    if (rawValue === undefined || rawValue === null || String(rawValue).trim() === '') {
        return null;
    }

    const numericSeconds = Number(rawValue);
    if (Number.isFinite(numericSeconds) && numericSeconds >= 0) {
        return Math.round(numericSeconds * 1000);
    }

    const targetTimestamp = Date.parse(String(rawValue));
    if (Number.isFinite(targetTimestamp)) {
        return Math.max(0, targetTimestamp - nowMs);
    }

    return null;
};

/**
 * Controlador de tasa dual: por cuenta (`20 req / 62s`) y por IP de salida (`60 req / 62s`,
 * espaciado mínimo `1000 ms` por IP compartida) con cooldown escalonado ante HTTP 429.
 *
 * @param {object} options
 * @param {object} options.rotationStore
 * @param {number} [options.maxRequestsPerWindow=20]
 * @param {number} [options.maxRequestsPerIpWindow=60]
 * @param {number} [options.windowMs=62000]
 * @param {number} [options.minIntervalMs]
 * @param {number} [options.minIpIntervalMs=1000]
 * @param {Function} options.sleepFn
 * @param {Function} [options.nowFn=Date.now]
 * @param {Function} [options.randomFn=Math.random]
 */
export const createAccountRateLimiter = ({
    rotationStore,
    maxRequestsPerWindow = DEFAULT_MAX_REQUESTS_PER_ACCOUNT,
    maxRequestsPerIpWindow = DEFAULT_MAX_REQUESTS_PER_IP,
    windowMs = DEFAULT_WINDOW_MS,
    minIntervalMs = Math.ceil(windowMs / maxRequestsPerWindow),
    minIpIntervalMs = DEFAULT_MIN_IP_INTERVAL_MS,
    sleepFn,
    nowFn = Date.now,
    randomFn = Math.random
}) => {
    const accountStates = new Map();
    const ipStates = new Map();

    const getOrCreateState = (map, key) => {
        if (!map.has(key)) {
            map.set(key, { timestamps: [], cooldownUntil: 0, consecutiveRateLimits: 0 });
        }
        return map.get(key);
    };

    const pruneExpired = (state, nowMs) => {
        const cutoff = nowMs - windowMs;
        while (state.timestamps.length > 0 && state.timestamps[0] <= cutoff) {
            state.timestamps.shift();
        }
    };

    const computeWaitMs = (state, nowMs, maxRequests, spacingMs) => {
        const cooldownWait = Math.max(0, state.cooldownUntil - nowMs);
        const windowWait =
            maxRequests > 0 && state.timestamps.length >= maxRequests
                ? Math.max(0, state.timestamps[0] + windowMs - nowMs)
                : 0;
        const lastTimestamp = state.timestamps[state.timestamps.length - 1];
        const spacingWait =
            spacingMs > 0 && lastTimestamp !== undefined ? Math.max(0, lastTimestamp + spacingMs - nowMs) : 0;

        return Math.max(cooldownWait, windowWait, spacingWait);
    };

    const acquire = async (excludedKeys = new Set()) => {
        const totalAccounts =
            typeof rotationStore.getAccountCount === 'function' ? rotationStore.getAccountCount() : 1;

        while (true) {
            if (excludedKeys.size >= totalAccounts) {
                return null;
            }

            const nowMs = nowFn();
            let minWaitMs = Number.POSITIVE_INFINITY;

            for (let i = 0; i < totalAccounts; i += 1) {
                const account = rotationStore.getNextAccount();
                if (!account?.token) {
                    throw new Error(
                        'rotationStore returned an empty Dropi token. Fail-fast: token is mandatory.'
                    );
                }

                const normalized = { proxyUrl: account.proxyUrl || null, token: account.token };
                const accountKey = buildAccountKey(normalized);
                if (excludedKeys.has(accountKey)) {
                    continue;
                }

                const ipKey = buildIpKey(normalized);
                const accountState = getOrCreateState(accountStates, accountKey);
                const ipState = getOrCreateState(ipStates, ipKey);

                pruneExpired(accountState, nowMs);
                pruneExpired(ipState, nowMs);

                const accountWait = computeWaitMs(accountState, nowMs, maxRequestsPerWindow, minIntervalMs);
                const ipWait = computeWaitMs(ipState, nowMs, maxRequestsPerIpWindow, minIpIntervalMs);
                const totalWait = Math.max(accountWait, ipWait);

                if (totalWait === 0) {
                    accountState.timestamps.push(nowMs);
                    ipState.timestamps.push(nowMs);
                    return normalized;
                }

                if (totalWait < minWaitMs) {
                    minWaitMs = totalWait;
                }
            }

            if (!Number.isFinite(minWaitMs)) {
                return null;
            }

            await sleepFn(minWaitMs);
        }
    };

    const markRateLimited = (account, headers) => {
        const nowMs = nowFn();
        const accountState = getOrCreateState(accountStates, buildAccountKey(account));
        const ipState = getOrCreateState(ipStates, buildIpKey(account));

        accountState.consecutiveRateLimits += 1;
        ipState.consecutiveRateLimits += 1;

        const retryAfterMs = parseRetryAfterMs(headers, nowMs);
        const jitter = Math.floor(randomFn() * MAX_RETRY_AFTER_JITTER_MS);
        const accountFallback = Math.min(
            MAX_RATE_LIMIT_COOLDOWN_MS,
            DEFAULT_RATE_LIMIT_COOLDOWN_MS * accountState.consecutiveRateLimits
        );
        const ipFallback = Math.min(
            MAX_RATE_LIMIT_COOLDOWN_MS,
            DEFAULT_RATE_LIMIT_COOLDOWN_MS * ipState.consecutiveRateLimits
        );

        accountState.cooldownUntil = Math.max(
            accountState.cooldownUntil,
            nowMs + (retryAfterMs ?? accountFallback) + jitter
        );
        ipState.cooldownUntil = Math.max(
            ipState.cooldownUntil,
            nowMs + (retryAfterMs ?? ipFallback) + jitter
        );
    };

    const syncFromHeaders = (account, headers) => {
        const accountState = getOrCreateState(accountStates, buildAccountKey(account));
        const ipState = getOrCreateState(ipStates, buildIpKey(account));
        accountState.consecutiveRateLimits = 0;
        ipState.consecutiveRateLimits = 0;

        if (!headers || typeof headers !== 'object') return;
        const remaining = headers['x-ratelimit-remaining'] ?? headers['X-RateLimit-Remaining'];
        if (remaining === undefined || remaining === null || remaining === '') return;
        if (Number(remaining) > 0) return;

        const nowMs = nowFn();
        const resetAt =
            accountState.timestamps.length > 0 ? accountState.timestamps[0] + windowMs : nowMs + windowMs;
        accountState.cooldownUntil = Math.max(accountState.cooldownUntil, resetAt);
    };

    return { acquire, markRateLimited, syncFromHeaders };
};

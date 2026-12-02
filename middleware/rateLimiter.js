// ==============================================================================
// Phase 7: Redis-Backed Rate Limiter with In-Memory Fallback
// File: middleware/rateLimiter.js
// ==============================================================================

const { getRedisClient, isRedisConnected } = require('../config/redis');

/**
 * Creates an Express rate-limiting middleware backed by Redis when connected,
 * with automatic fallback to an in-memory store when Redis is unavailable.
 */
function createRateLimiter({
    namespace = 'auth',
    windowMs = Number(process.env.AUTH_RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
    maxRequests = Number(process.env.AUTH_RATE_LIMIT_MAX) || 20,
    message = 'Too many authentication attempts. Please try again later.'
} = {}) {
    const memoryStore = new Map();

    const cleanupTimer = setInterval(() => {
        const now = Date.now();
        for (const [key, entry] of memoryStore.entries()) {
            if (now >= entry.resetAt) {
                memoryStore.delete(key);
            }
        }
    }, Math.min(windowMs, 60 * 1000));

    if (typeof cleanupTimer.unref === 'function') {
        cleanupTimer.unref();
    }

    async function checkMemory(ipKey) {
        const now = Date.now();
        let entry = memoryStore.get(ipKey);
        if (!entry || now >= entry.resetAt) {
            entry = { count: 0, resetAt: now + windowMs };
            memoryStore.set(ipKey, entry);
        }
        entry.count += 1;
        return {
            count: entry.count,
            resetSeconds: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
            resetEpoch: Math.ceil(entry.resetAt / 1000)
        };
    }

    async function checkRedis(ipKey) {
        const client = getRedisClient();
        const redisKey = `taskflow:rl:${namespace}:${ipKey}`;
        const windowSeconds = Math.max(1, Math.ceil(windowMs / 1000));

        const count = await client.incr(redisKey);
        if (count === 1) {
            await client.expire(redisKey, windowSeconds);
        }
        let ttl = await client.ttl(redisKey);
        if (ttl < 0) {
            await client.expire(redisKey, windowSeconds);
            ttl = windowSeconds;
        }

        return {
            count,
            resetSeconds: Math.max(1, ttl),
            resetEpoch: Math.ceil(Date.now() / 1000) + Math.max(1, ttl)
        };
    }

    async function middleware(req, res, next) {
        const ipKey = req.ip || req.socket?.remoteAddress || 'unknown';
        let result;

        try {
            if (isRedisConnected()) {
                result = await checkRedis(ipKey);
            } else {
                result = await checkMemory(ipKey);
            }
        } catch {
            result = await checkMemory(ipKey);
        }

        const remaining = Math.max(0, maxRequests - result.count);
        res.setHeader('X-RateLimit-Limit', String(maxRequests));
        res.setHeader('X-RateLimit-Remaining', String(remaining));
        res.setHeader('X-RateLimit-Reset', String(result.resetEpoch));

        if (result.count > maxRequests) {
            res.setHeader('Retry-After', String(result.resetSeconds));
            return res.status(429).json({
                success: false,
                error: message,
                retryAfterSeconds: result.resetSeconds
            });
        }

        next();
    }

    middleware.reset = () => memoryStore.clear();
    return middleware;
}

module.exports = { createRateLimiter };

// ==============================================================================
// Phase 2A: Configurable In-Memory Rate Limiter Middleware
// File: middleware/rateLimiter.js
//
// PURPOSE:
//   Protects authentication endpoints (/api/auth/login, /api/auth/register)
//   against brute-force and credential-stuffing attacks without external deps.
//   Works behind cloud reverse proxies when `app.set('trust proxy', 1)` is set.
// ==============================================================================

/**
 * Creates an Express rate-limiting middleware.
 * @param {Object} options
 * @param {number} [options.windowMs=900000] - Time window in ms (default: 15 min)
 * @param {number} [options.maxRequests=20] - Max requests per IP per window
 * @param {string} [options.message] - Error message on limit exceeded
 */
function createRateLimiter({
    windowMs = Number(process.env.AUTH_RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
    maxRequests = Number(process.env.AUTH_RATE_LIMIT_MAX) || 20,
    message = 'Too many authentication attempts. Please try again later.'
} = {}) {
    const store = new Map();

    // Periodically prune expired entries to prevent unbounded memory growth
    const cleanupTimer = setInterval(() => {
        const now = Date.now();
        for (const [key, entry] of store.entries()) {
            if (now >= entry.resetAt) {
                store.delete(key);
            }
        }
    }, Math.min(windowMs, 60 * 1000));

    if (typeof cleanupTimer.unref === 'function') {
        cleanupTimer.unref();
    }

    function middleware(req, res, next) {
        const key = req.ip || req.socket?.remoteAddress || 'unknown';
        const now = Date.now();

        let entry = store.get(key);
        if (!entry || now >= entry.resetAt) {
            entry = { count: 0, resetAt: now + windowMs };
            store.set(key, entry);
        }

        entry.count += 1;

        const remaining = Math.max(0, maxRequests - entry.count);
        const resetSeconds = Math.ceil((entry.resetAt - now) / 1000);

        res.setHeader('X-RateLimit-Limit', String(maxRequests));
        res.setHeader('X-RateLimit-Remaining', String(remaining));
        res.setHeader('X-RateLimit-Reset', String(Math.ceil(entry.resetAt / 1000)));

        if (entry.count > maxRequests) {
            res.setHeader('Retry-After', String(Math.max(1, resetSeconds)));
            return res.status(429).json({
                success: false,
                error: message,
                retryAfterSeconds: Math.max(1, resetSeconds)
            });
        }

        next();
    }

    middleware.reset = () => store.clear();
    return middleware;
}

module.exports = { createRateLimiter };

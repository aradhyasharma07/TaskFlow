// ==============================================================================
// Phase 7: Structured Request Logging Middleware
// File: middleware/requestLogger.js
//
// SECURITY:
//   - Never logs request bodies, Authorization headers, cookies, OTPs,
//     passwords, or query token parameters.
// ==============================================================================

function requestLogger(req, res, next) {
    const startNs = process.hrtime.bigint();

    res.on('finish', () => {
        const durationMs = Number(process.hrtime.bigint() - startNs) / 1e6;
        const entry = {
            timestamp: new Date().toISOString(),
            level: res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
            method: req.method,
            path: req.path,
            statusCode: res.statusCode,
            durationMs: Math.round(durationMs * 100) / 100,
            ip: req.ip || 'unknown',
            ...(req.user && req.user.id ? { userId: String(req.user.id) } : {})
        };

        if (process.env.NODE_ENV !== 'test') {
            console.log(JSON.stringify(entry));
        }
    });

    next();
}

module.exports = { requestLogger };

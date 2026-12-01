// ==============================================================================
// Phase 2A: JWT (JSON Web Token) Authentication Middleware
// File: middleware/auth.js
//
// PURPOSE:
//   - Generates and verifies signed JWTs using JWT_SECRET from environment.
//   - Distinguishes expired vs invalid/malformed tokens cleanly.
//   - Never uses hardcoded fallback secrets or exposes secret values.
// ==============================================================================

const jwt = require('jsonwebtoken');

function getSecret() {
    const secret = process.env.JWT_SECRET;
    if (!secret || typeof secret !== 'string' || secret.trim() === '') {
        throw new Error('JWT_SECRET environment variable is required but not set.');
    }
    return secret;
}

if (process.env.NODE_ENV === 'production' && (!process.env.JWT_SECRET || process.env.JWT_SECRET.trim() === '')) {
    throw new Error('FATAL SECURITY ERROR: JWT_SECRET environment variable is missing in production mode!');
}

/**
 * Generates a signed full-access JWT with expiration.
 */
function generateToken(payload, expiresInOverride = null) {
    const secret = getSecret();
    const expiresIn = expiresInOverride || process.env.JWT_EXPIRES_IN || '7d';
    return jwt.sign({ ...payload, tokenType: 'access' }, secret, { expiresIn });
}

/**
 * Generates a short-lived pending-OTP session token (Phase 2B -> Phase 2C).
 * Explicitly rejected by verifyToken() so it cannot access protected routes.
 */
function generateOtpSessionToken(payload, expiresInOverride = '10m') {
    const secret = getSecret();
    return jwt.sign({ ...payload, tokenType: 'otp_pending' }, secret, { expiresIn: expiresInOverride });
}

/**
 * Verifies a pending-OTP session token (used by /verify-otp and /resend-otp).
 */
function verifyOtpSessionToken(token) {
    const secret = getSecret();
    if (!token || typeof token !== 'string') {
        const err = new Error('OTP session token is required.');
        err.statusCode = 401;
        throw err;
    }

    let decoded;
    try {
        decoded = jwt.verify(token.trim(), secret);
    } catch (error) {
        const err = new Error(
            error.name === 'TokenExpiredError'
                ? 'Verification session has expired. Please sign in again.'
                : 'Invalid verification session token.'
        );
        err.statusCode = 401;
        throw err;
    }

    if (decoded.tokenType !== 'otp_pending' || !decoded.challengeId || !decoded.id) {
        const err = new Error('Invalid verification session token scope.');
        err.statusCode = 401;
        throw err;
    }

    return decoded;
}

/**
 * Strict authentication middleware: rejects requests without a valid Bearer token.
 */
function verifyToken(req, res, next) {
    let secret;
    try {
        secret = getSecret();
    } catch {
        return res.status(500).json({
            success: false,
            error: 'Authentication service is not configured.'
        });
    }

    const authHeader = req.headers.authorization;
    if (!authHeader || typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({
            success: false,
            code: 'TOKEN_MISSING',
            error: 'Access denied. Authorization header must use Bearer <token>.'
        });
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
        return res.status(401).json({
            success: false,
            code: 'TOKEN_MISSING',
            error: 'Access denied. Authorization token is empty.'
        });
    }

    try {
        const decoded = jwt.verify(token, secret);
        if (decoded.tokenType !== 'access') {
            return res.status(401).json({
                success: false,
                code: 'TOKEN_INVALID',
                error: 'Invalid authorization token scope. Complete verification to obtain an access token.'
            });
        }
        req.user = decoded;
        next();
    } catch (error) {
        if (error.name === 'TokenExpiredError') {
            return res.status(401).json({
                success: false,
                code: 'TOKEN_EXPIRED',
                error: 'Authorization token has expired. Please log in again.'
            });
        }

        return res.status(401).json({
            success: false,
            code: 'TOKEN_INVALID',
            error: 'Invalid authorization token.'
        });
    }
}

/**
 * Permissive authentication: attaches req.user if a valid Bearer token is present.
 */
function optionalAuth(req, res, next) {
    const secret = process.env.JWT_SECRET;
    const authHeader = req.headers.authorization;
    if (authHeader && typeof authHeader === 'string' && authHeader.startsWith('Bearer ') && secret) {
        const token = authHeader.slice(7).trim();
        if (token) {
            try {
                const decoded = jwt.verify(token, secret);
                if (decoded.tokenType === 'access') {
                    req.user = decoded;
                }
            } catch {
                // Ignore invalid/expired token for optional auth
            }
        }
    }
    next();
}

module.exports = {
    generateToken,
    generateOtpSessionToken,
    verifyOtpSessionToken,
    verifyToken,
    optionalAuth
};

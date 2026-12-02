// ==============================================================================
// Phase 5B: JWT & Role-Based Access Control (RBAC) Middleware
// File: middleware/auth.js
//
// SECURITY:
//   - Verifies JWT signature, expiration, and strict tokenType ('access').
//   - When MongoDB is connected, verifies live user existence, isActive status,
//     and current role from MongoDB (never trusts stale JWT claims alone).
// ==============================================================================

const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { isMongoConnected } = require('../config/db');

function isStatelessUnitTestBypassAllowed() {
    return (
        process.env.NODE_ENV === 'test' &&
        process.env.ALLOW_STATELESS_JWT_IN_UNIT_TEST === '1'
    );
}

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

function generateToken(payload, expiresInOverride = null) {
    const secret = getSecret();
    const expiresIn = expiresInOverride || process.env.JWT_EXPIRES_IN || '7d';
    return jwt.sign({ ...payload, tokenType: 'access' }, secret, { expiresIn });
}

function generateOtpSessionToken(payload, expiresInOverride = '10m') {
    const secret = getSecret();
    return jwt.sign({ ...payload, tokenType: 'otp_pending' }, secret, { expiresIn: expiresInOverride });
}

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

async function verifyToken(req, res, next) {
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

    let decoded;
    try {
        decoded = jwt.verify(token, secret);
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

    if (decoded.tokenType !== 'access' || decoded.otpVerified !== true) {
        return res.status(401).json({
            success: false,
            code: 'TOKEN_INVALID',
            error: 'Invalid or unverified authorization token. Please complete OTP verification.'
        });
    }

    if (isMongoConnected()) {
        try {
            const dbUser = await User.findById(decoded.id).select('_id role isActive email name');
            if (!dbUser) {
                return res.status(401).json({
                    success: false,
                    code: 'ACCOUNT_NOT_FOUND',
                    error: 'Authenticated user account no longer exists.'
                });
            }

            if (dbUser.isActive === false) {
                return res.status(403).json({
                    success: false,
                    code: 'ACCOUNT_DEACTIVATED',
                    error: 'Account has been deactivated. Contact an administrator.'
                });
            }

            req.user = {
                ...decoded,
                id: String(dbUser._id),
                email: dbUser.email,
                name: dbUser.name,
                role: dbUser.role,
                isActive: true
            };
        } catch (err) {
            return next(err);
        }
    } else if (isStatelessUnitTestBypassAllowed()) {
        req.user = decoded;
    } else {
        return res.status(503).json({
            success: false,
            code: 'DATABASE_UNAVAILABLE',
            error: 'Authentication service unavailable: database is disconnected.'
        });
    }

    next();
}

/**
 * Admin authorization middleware: verifies role and active status directly from MongoDB.
 */
async function requireAdmin(req, res, next) {
    if (!req.user || !req.user.id) {
        return res.status(401).json({
            success: false,
            error: 'Authentication required.'
        });
    }

    if (!isMongoConnected()) {
        if (isStatelessUnitTestBypassAllowed()) {
            if (req.user.role !== 'admin') {
                return res.status(403).json({
                    success: false,
                    error: 'Administrator privileges required.'
                });
            }
            return next();
        }
        return res.status(503).json({
            success: false,
            error: 'Authorization service unavailable: database is disconnected.'
        });
    }

    try {
        const dbUser = await User.findById(req.user.id).select('role isActive');
        if (!dbUser) {
            return res.status(401).json({
                success: false,
                error: 'Authenticated user account no longer exists.'
            });
        }

        if (dbUser.isActive === false) {
            return res.status(403).json({
                success: false,
                error: 'Account has been deactivated.'
            });
        }

        if (dbUser.role !== 'admin') {
            return res.status(403).json({
                success: false,
                error: 'Administrator privileges required.'
            });
        }

        req.user.role = dbUser.role;
        next();
    } catch (err) {
        next(err);
    }
}

async function optionalAuth(req, res, next) {
    const secret = process.env.JWT_SECRET;
    const authHeader = req.headers.authorization;
    if (authHeader && typeof authHeader === 'string' && authHeader.startsWith('Bearer ') && secret) {
        const token = authHeader.slice(7).trim();
        if (token) {
            try {
                const decoded = jwt.verify(token, secret);
                if (decoded.tokenType === 'access') {
                    if (isMongoConnected()) {
                        const dbUser = await User.findById(decoded.id).select('_id role isActive email name');
                        if (dbUser && dbUser.isActive !== false) {
                            req.user = {
                                ...decoded,
                                id: String(dbUser._id),
                                email: dbUser.email,
                                name: dbUser.name,
                                role: dbUser.role,
                                isActive: true
                            };
                        }
                    } else if (isStatelessUnitTestBypassAllowed()) {
                        req.user = decoded;
                    }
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
    requireAdmin,
    optionalAuth
};

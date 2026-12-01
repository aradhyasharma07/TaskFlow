// ==============================================================================
// Phase 2B: Google ID Token Verification Service
// File: services/googleAuthService.js
//
// PURPOSE:
//   Verifies Google ID tokens server-side using google-auth-library.
//   Enforces signature, audience, issuer, expiration, and email_verified checks.
// ==============================================================================

const { OAuth2Client } = require('google-auth-library');

const ALLOWED_ISSUERS = new Set(['https://accounts.google.com', 'accounts.google.com']);

let cachedClient = null;
let cachedClientId = null;

function getOAuthClient() {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId || typeof clientId !== 'string' || clientId.trim() === '') {
        const err = new Error('Google authentication is not configured (GOOGLE_CLIENT_ID missing).');
        err.statusCode = 500;
        throw err;
    }

    const trimmedId = clientId.trim();
    if (!cachedClient || cachedClientId !== trimmedId) {
        cachedClient = new OAuth2Client(trimmedId);
        cachedClientId = trimmedId;
    }

    return { client: cachedClient, clientId: trimmedId };
}

/**
 * Validates decoded Google ID token claims explicitly.
 * Exported separately so unit tests can verify claim enforcement directly.
 */
function validateGooglePayload(payload, expectedAudience) {
    if (!payload || typeof payload !== 'object') {
        const err = new Error('Invalid Google token payload.');
        err.statusCode = 401;
        throw err;
    }

    if (!expectedAudience || payload.aud !== expectedAudience) {
        const err = new Error('Google token audience mismatch.');
        err.statusCode = 401;
        throw err;
    }

    if (!payload.iss || !ALLOWED_ISSUERS.has(payload.iss)) {
        const err = new Error('Invalid Google token issuer.');
        err.statusCode = 401;
        throw err;
    }

    if (typeof payload.exp !== 'number' || payload.exp * 1000 <= Date.now()) {
        const err = new Error('Google ID token has expired.');
        err.statusCode = 401;
        throw err;
    }

    if (payload.email_verified !== true) {
        const err = new Error('Google account email address is not verified.');
        err.statusCode = 403;
        throw err;
    }

    if (!payload.sub || typeof payload.sub !== 'string' || !payload.email || typeof payload.email !== 'string') {
        const err = new Error('Google token is missing required identity claims.');
        err.statusCode = 401;
        throw err;
    }

    const normalizedEmail = payload.email.trim().toLowerCase();
    const displayName = (payload.name && typeof payload.name === 'string' && payload.name.trim())
        ? payload.name.trim()
        : normalizedEmail.split('@')[0];

    return {
        googleId: payload.sub,
        email: normalizedEmail,
        name: displayName,
        avatar: typeof payload.picture === 'string' ? payload.picture : null
    };
}

/**
 * Verifies a Google ID token against Google's public keys and validates all claims.
 */
async function verifyGoogleIdToken(idToken) {
    const { client, clientId } = getOAuthClient();

    let ticket;
    try {
        ticket = await client.verifyIdToken({
            idToken,
            audience: clientId
        });
    } catch (error) {
        const err = new Error('Invalid or expired Google ID token.');
        err.statusCode = 401;
        throw err;
    }

    const payload = ticket.getPayload();
    return validateGooglePayload(payload, clientId);
}

module.exports = {
    verifyGoogleIdToken,
    validateGooglePayload,
    ALLOWED_ISSUERS
};

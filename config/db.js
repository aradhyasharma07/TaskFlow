// ==============================================================================
// Phase 1: Reliable MongoDB & Mongoose Database Connection
// File: config/db.js
//
// PURPOSE:
//   - Connects to MongoDB Atlas or local MongoDB using MONGO_URI.
//   - Fails fast with clear diagnostics if MONGO_URI is missing or unreachable.
//   - Never falls back silently to JSON or in-memory storage.
//   - Never logs or exposes database credentials, even for malformed URIs.
// ==============================================================================

const mongoose = require('mongoose');

const REDACTED_URI_FALLBACK = '[REDACTED_MONGO_URI]';

/**
 * Redacts username/password from a MongoDB URI for safe logging.
 * Handles URL-encoded credentials, unencoded '@' in passwords, and malformed URIs
 * without ever exposing secrets.
 */
function sanitizeMongoUri(uri) {
    if (!uri || typeof uri !== 'string' || uri.trim() === '') {
        return 'NOT_SET';
    }

    const trimmed = uri.trim();
    const schemeMatch = trimmed.match(/^(mongodb(?:\+srv)?:\/\/)/i);
    if (!schemeMatch) {
        return REDACTED_URI_FALLBACK;
    }

    const scheme = schemeMatch[1].toLowerCase();
    const remainder = trimmed.slice(schemeMatch[0].length);

    // Split authority from path/query at the first '/' or '?'
    const pathStartIdx = remainder.search(/[/?]/);
    const authority = pathStartIdx === -1 ? remainder : remainder.slice(0, pathStartIdx);
    const suffix = pathStartIdx === -1 ? '' : remainder.slice(pathStartIdx);

    const lastAtIdx = authority.lastIndexOf('@');
    const hostPart = lastAtIdx === -1 ? authority : authority.slice(lastAtIdx + 1);
    const hasCredentials = lastAtIdx !== -1;

    if (!hostPart) {
        return `${scheme}${hasCredentials ? '***:***@' : ''}<invalid-host>`;
    }

    const candidate = `${scheme}${hostPart}${suffix}`;
    try {
        const parsed = new URL(candidate);
        if (!parsed.hostname) {
            return REDACTED_URI_FALLBACK;
        }
        return `${scheme}${hasCredentials ? '***:***@' : ''}${hostPart}${suffix}`;
    } catch {
        // Fallback when URI is malformed (e.g. unparseable host/port/query):
        // never return raw authority or suffix that might contain credentials.
        return `${scheme}${hasCredentials ? '***:***@' : ''}<malformed-uri>`;
    }
}

/**
 * Removes any raw URI or credential pattern from Mongoose/driver error messages.
 */
function sanitizeErrorMessage(message, rawUri) {
    if (!message || typeof message !== 'string') {
        return 'Unknown MongoDB connection error';
    }

    let safeMessage = message;
    if (rawUri && typeof rawUri === 'string' && rawUri.trim() !== '') {
        safeMessage = safeMessage.split(rawUri.trim()).join(sanitizeMongoUri(rawUri));
    }

    // Scrub any embedded user:pass@ sequences inside connection strings in error text
    safeMessage = safeMessage.replace(/(mongodb(?:\+srv)?:\/\/)([^\s/?#]+)@/gi, '$1***:***@');
    return safeMessage;
}

/**
 * Connects to MongoDB via Mongoose.
 * Throws a sanitized error if MONGO_URI is missing or connection fails.
 */
async function connectDB(uriOverride = null) {
    const mongoURI = uriOverride || process.env.MONGO_URI;

    if (!mongoURI || typeof mongoURI !== 'string' || mongoURI.trim() === '') {
        throw new Error(
            'MONGO_URI environment variable is not set. Configure a local MongoDB or MongoDB Atlas URI in .env.'
        );
    }

    const timeoutMs = Number(process.env.MONGO_TIMEOUT_MS) || 10000;

    console.log(`🔌 Connecting to MongoDB: ${sanitizeMongoUri(mongoURI)}`);

    try {
        await mongoose.connect(mongoURI.trim(), {
            serverSelectionTimeoutMS: timeoutMs,
            maxPoolSize: 10
        });
    } catch (error) {
        throw new Error(sanitizeErrorMessage(error.message, mongoURI));
    }

    console.log(
        `✅ MongoDB connected (database: "${mongoose.connection.name}", host: "${mongoose.connection.host}")`
    );

    return mongoose.connection;
}

/**
 * Disconnects cleanly from MongoDB.
 */
async function disconnectDB() {
    if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect();
    }
}

/**
 * Returns live Mongoose connection health without exposing credentials.
 */
function getDatabaseStatus() {
    const readyStateMap = {
        0: 'disconnected',
        1: 'connected',
        2: 'connecting',
        3: 'disconnecting'
    };

    const readyState = mongoose.connection.readyState;

    return {
        connected: readyState === 1,
        state: readyStateMap[readyState] || 'unknown',
        provider: 'MongoDB / Mongoose',
        databaseName: readyState === 1 ? mongoose.connection.name : null,
        host: readyState === 1 ? mongoose.connection.host : null
    };
}

function isMongoConnected() {
    return mongoose.connection.readyState === 1;
}

module.exports = {
    connectDB,
    disconnectDB,
    getDatabaseStatus,
    isMongoConnected,
    sanitizeMongoUri,
    sanitizeErrorMessage
};

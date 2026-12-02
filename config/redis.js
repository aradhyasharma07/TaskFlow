// ==============================================================================
// Phase 7: Redis Client Configuration (Local & Hosted REDIS_URL)
// File: config/redis.js
//
// SAFE DEGRADATION:
//   - If REDIS_URL is not set or Redis is unreachable, TaskFlow logs a warning
//     and continues operating safely without caching (MongoDB remains primary)
//     and with in-memory rate limiting.
//   - Never logs or exposes Redis credentials.
// ==============================================================================

const Redis = require('ioredis');

let redisClient = null;
let redisConfigured = false;
let redisStatusLabel = 'disabled';

function sanitizeRedisUrl(uri) {
    if (!uri || typeof uri !== 'string' || uri.trim() === '') return 'NOT_SET';
    const trimmed = uri.trim();
    const schemeMatch = trimmed.match(/^(rediss?:\/\/)/i);
    if (!schemeMatch) return '[REDACTED_REDIS_URL]';
    const scheme = schemeMatch[1].toLowerCase();
    const rest = trimmed.slice(schemeMatch[0].length);
    const lastAt = rest.lastIndexOf('@');
    if (lastAt === -1) return `${scheme}${rest}`;
    return `${scheme}***:***@${rest.slice(lastAt + 1)}`;
}

async function connectRedis(urlOverride = null) {
    const redisUrl = (urlOverride || process.env.REDIS_URL || '').trim();
    if (!redisUrl) {
        redisConfigured = false;
        redisStatusLabel = 'disabled';
        console.log('ℹ️  REDIS_URL not set — Redis caching disabled (using MongoDB directly).');
        return null;
    }

    redisConfigured = true;
    redisStatusLabel = 'connecting';
    console.log(`🔌 Connecting to Redis: ${sanitizeRedisUrl(redisUrl)}`);

    const client = new Redis(redisUrl, {
        lazyConnect: true,
        maxRetriesPerRequest: 1,
        enableOfflineQueue: false,
        connectTimeout: Number(process.env.REDIS_TIMEOUT_MS) || 5000,
        retryStrategy: (times) => {
            if (times > 3) return null; // Stop retrying after 3 attempts on startup
            return Math.min(times * 500, 2000);
        }
    });

    client.on('ready', () => {
        redisStatusLabel = 'connected';
    });
    client.on('error', (err) => {
        redisStatusLabel = 'error';
        console.warn('⚠️ Redis warning:', err.message);
    });
    client.on('close', () => {
        if (redisStatusLabel !== 'error') {
            redisStatusLabel = 'disconnected';
        }
    });

    try {
        await client.connect();
        await client.ping();
        redisClient = client;
        redisStatusLabel = 'connected';
        console.log('✅ Redis connected and ready.');
        return client;
    } catch (err) {
        redisStatusLabel = 'unavailable';
        console.warn(`⚠️ Redis unavailable (${err.message}). Continuing with safe fallback.`);
        try {
            client.disconnect();
        } catch {
            // Ignore
        }
        redisClient = null;
        return null;
    }
}

async function disconnectRedis() {
    if (redisClient) {
        try {
            await redisClient.quit();
        } catch {
            redisClient.disconnect();
        }
        redisClient = null;
        redisStatusLabel = 'disconnected';
    }
}

function getRedisClient() {
    return redisClient;
}

function isRedisConnected() {
    return Boolean(redisClient && redisClient.status === 'ready');
}

function getRedisStatus() {
    return {
        configured: redisConfigured,
        connected: isRedisConnected(),
        state: redisStatusLabel,
        provider: 'Redis (ioredis)'
    };
}

module.exports = {
    connectRedis,
    disconnectRedis,
    getRedisClient,
    isRedisConnected,
    getRedisStatus,
    sanitizeRedisUrl
};

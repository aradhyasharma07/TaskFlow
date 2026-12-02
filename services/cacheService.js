// ==============================================================================
// Phase 7: User-Scoped Redis Cache Service
// File: services/cacheService.js
//
// SECURITY:
//   - Keys are strictly scoped to `taskflow:v1:user:<userId>:<namespace>:...`
//     so cross-user cache leakage cannot occur.
//   - Never caches passwords, OTPs, or authentication tokens.
//   - Uses non-blocking SCAN for prefix invalidation (never FLUSHDB or KEYS).
// ==============================================================================

const { getRedisClient, isRedisConnected } = require('../config/redis');

const DEFAULT_TTL_SECONDS = 60;

function buildUserCacheKey(userId, namespace, suffix = 'default') {
    if (!userId) throw new Error('userId is required for user-scoped cache key');
    return `taskflow:v1:user:${String(userId)}:${namespace}:${suffix}`;
}

async function getJson(key) {
    if (!isRedisConnected()) return null;
    try {
        const raw = await getRedisClient().get(key);
        if (!raw) return null;
        return JSON.parse(raw);
    } catch {
        return null;
    }
}

async function setJson(key, value, ttlSeconds = DEFAULT_TTL_SECONDS) {
    if (!isRedisConnected()) return false;
    try {
        await getRedisClient().set(key, JSON.stringify(value), 'EX', ttlSeconds);
        return true;
    } catch {
        return false;
    }
}

async function delKeysByPrefix(prefix) {
    if (!isRedisConnected() || !prefix) return 0;
    const client = getRedisClient();
    let cursor = '0';
    let deleted = 0;

    try {
        do {
            const [nextCursor, keys] = await client.scan(cursor, 'MATCH', `${prefix}*`, 'COUNT', 100);
            cursor = nextCursor;
            if (Array.isArray(keys) && keys.length > 0) {
                deleted += await client.del(...keys);
            }
        } while (cursor !== '0');
    } catch {
        // Safe fallback on cache invalidation error
    }

    return deleted;
}

async function invalidateUserTaskStatsCache(userId) {
    if (!userId) return 0;
    return await delKeysByPrefix(`taskflow:v1:user:${String(userId)}:task_stats`);
}

async function invalidateUserAnalyticsCache(userId) {
    if (!userId) return 0;
    return await delKeysByPrefix(`taskflow:v1:user:${String(userId)}:analytics`);
}

async function invalidateUserFocusCache(userId) {
    if (!userId) return 0;
    return await delKeysByPrefix(`taskflow:v1:user:${String(userId)}:focus_stats`);
}

module.exports = {
    buildUserCacheKey,
    getJson,
    setJson,
    delKeysByPrefix,
    invalidateUserTaskStatsCache,
    invalidateUserAnalyticsCache,
    invalidateUserFocusCache
};

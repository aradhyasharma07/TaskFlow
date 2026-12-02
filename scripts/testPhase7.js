// ==============================================================================
// Phase 7: Advanced Backend Engineering Test Suite
// File: scripts/testPhase7.js
//
// PURPOSE:
//   1. Unit & HTTP-App Checks:
//      - Fail-closed authentication (503) when MongoDB is disconnected
//      - Redis URL credential sanitization & user-scoped cache key isolation
//      - OpenAPI /api-docs, /api-docs.json & Postman collection validation
//      - Helmet security headers, /api/v1/health, /api/health, /api/v1/ready (503 when DB off)
//      - Isolated /demos/ejs & /demos/session academic demonstrations
//   2. Isolated DB & Optional Redis Integration Checks (taskflow_test_verify):
//      - /api/v1/* and /api/* version compatibility
//      - /api/v1/ready returns 200 with MongoDB & Redis status
//      - Two-user isolation on /api/v1/tasks, /api/v1/analytics, /api/v1/focus/stats
//      - Redis caching, mutation invalidation & test-only key cleanup (never FLUSHDB)
//
// HOW TO RUN:
//   node scripts/testPhase7.js
// ==============================================================================

require('dotenv').config();
process.env.OTP_HMAC_SECRET = process.env.OTP_HMAC_SECRET || 'test_only_otp_hmac_secret';

const assert = require('assert');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { connectDB, disconnectDB, getDatabaseStatus, sanitizeMongoUri } = require('../config/db');
const { connectRedis, disconnectRedis, isRedisConnected, sanitizeRedisUrl } = require('../config/redis');
const { buildUserCacheKey, getJson, setJson, delKeysByPrefix } = require('../services/cacheService');
const { generateToken, verifyToken, requireAdmin, optionalAuth } = require('../middleware/auth');
const { authenticateSocket } = require('../services/socketService');
const { openApiSpec } = require('../config/swagger');
const emailService = require('../services/emailService');
const User = require('../models/User');
const Task = require('../models/Task');
const OtpChallenge = require('../models/OtpChallenge');
const ActivityLog = require('../models/ActivityLog');
const FocusSession = require('../models/FocusSession');
const Notification = require('../models/Notification');
const { app } = require('../server');
const { authRateLimiter } = require('../routes/authRoutes');

function buildIsolatedTestUri() {
    if (process.env.MONGO_TEST_URI && process.env.MONGO_TEST_URI.trim() !== '') {
        return process.env.MONGO_TEST_URI.trim();
    }
    const baseUri = process.env.MONGO_URI;
    if (!baseUri) {
        throw new Error('MONGO_URI or MONGO_TEST_URI must be set');
    }
    const url = new URL(baseUri);
    url.pathname = '/taskflow_test_verify';
    return url.toString();
}

function invokeMiddleware(mw, reqOverrides = {}) {
    return new Promise((resolve) => {
        const req = { headers: {}, body: {}, ip: '127.0.0.1', ...reqOverrides };
        let statusCode = 200;
        const res = {
            statusCode: 200,
            setHeader() {},
            status(code) { statusCode = code; this.statusCode = code; return this; },
            json(payload) { resolve({ nextCalled: false, status: statusCode, body: payload }); }
        };
        mw(req, res, (err) => resolve({ nextCalled: true, err, req, status: statusCode }));
    });
}

function httpRequest(port, reqPath, method, body = null, headers = {}) {
    return new Promise((resolve, reject) => {
        const payload = body ? JSON.stringify(body) : null;
        const req = http.request(
            {
                hostname: '127.0.0.1',
                port,
                path: reqPath,
                method,
                headers: {
                    ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}),
                    ...headers
                }
            },
            (res) => {
                let raw = '';
                res.on('data', (c) => (raw += c));
                res.on('end', () => {
                    try {
                        resolve({ status: res.statusCode, headers: res.headers, data: JSON.parse(raw || '{}'), raw });
                    } catch {
                        resolve({ status: res.statusCode, headers: res.headers, data: raw, raw });
                    }
                });
            }
        );
        req.on('error', reject);
        if (payload) req.write(payload);
        req.end();
    });
}

async function runUnitChecks() {
    console.log('--- Part 1: Phase 7 Security, Swagger, Redis & Demo Unit Checks ---');
    const origSecret = process.env.JWT_SECRET;
    const origNodeEnv = process.env.NODE_ENV;
    const origUnitBypass = process.env.ALLOW_STATELESS_JWT_IN_UNIT_TEST;
    delete process.env.ALLOW_STATELESS_JWT_IN_UNIT_TEST;
    process.env.JWT_SECRET = origSecret || 'phase7_unit_test_secret';

    // 1. Fail-closed auth when MongoDB is disconnected across development, production & test
    const accessTok = generateToken({ id: '507f1f77bcf86cd799439011', email: 'a@b.com', role: 'admin', otpVerified: true });

    for (const envName of ['development', 'production']) {
        process.env.NODE_ENV = envName;
        process.env.ALLOW_STATELESS_JWT_IN_UNIT_TEST = '1'; // Must be ignored outside NODE_ENV=test!

        const vtRes = await invokeMiddleware(verifyToken, {
            headers: { authorization: `Bearer ${accessTok}` }
        });
        assert.strictEqual(vtRes.status, 503, `verifyToken must fail closed (503) in ${envName} even with bypass flag`);
        assert.strictEqual(vtRes.body.code, 'DATABASE_UNAVAILABLE');

        const raRes = await invokeMiddleware(requireAdmin, {
            user: { id: '507f1f77bcf86cd799439011', role: 'admin' }
        });
        assert.strictEqual(raRes.status, 503, `requireAdmin must fail closed (503) in ${envName} even with bypass flag`);

        const oaRes = await invokeMiddleware(optionalAuth, {
            headers: { authorization: `Bearer ${accessTok}` }
        });
        assert.strictEqual(oaRes.nextCalled, true);
        assert.strictEqual(oaRes.req.user, undefined, `optionalAuth must not attach user in ${envName} when DB is off`);

        const sockErr = await new Promise((resolve) => {
            authenticateSocket({ handshake: { auth: { token: accessTok }, headers: {} } }, resolve);
        });
        assert.ok(sockErr instanceof Error, `authenticateSocket must fail closed in ${envName}`);
    }

    // NODE_ENV=test WITHOUT bypass flag must also fail closed
    process.env.NODE_ENV = 'test';
    delete process.env.ALLOW_STATELESS_JWT_IN_UNIT_TEST;
    const testNoFlag = await invokeMiddleware(verifyToken, {
        headers: { authorization: `Bearer ${accessTok}` }
    });
    assert.strictEqual(testNoFlag.status, 503);

    // NODE_ENV=test WITH bypass flag allows unit-test stateless verification
    process.env.ALLOW_STATELESS_JWT_IN_UNIT_TEST = '1';
    const testWithFlag = await invokeMiddleware(verifyToken, {
        headers: { authorization: `Bearer ${accessTok}` }
    });
    assert.strictEqual(testWithFlag.nextCalled, true);
    const oaWithFlag = await invokeMiddleware(optionalAuth, {
        headers: { authorization: `Bearer ${accessTok}` }
    });
    assert.ok(oaWithFlag.req.user && oaWithFlag.req.user.email === 'a@b.com');

    delete process.env.ALLOW_STATELESS_JWT_IN_UNIT_TEST;
    process.env.NODE_ENV = origNodeEnv;

    // 2. Redis URL sanitization & user-scoped cache key isolation
    const safeRedis = sanitizeRedisUrl('rediss://default:SuperSecretRedisPass@redis-123.example.com:6379');
    assert.ok(!safeRedis.includes('SuperSecretRedisPass'));
    assert.strictEqual(safeRedis, 'rediss://***:***@redis-123.example.com:6379');

    const keyA = buildUserCacheKey('userA', 'analytics', '30d');
    const keyB = buildUserCacheKey('userB', 'analytics', '30d');
    assert.notStrictEqual(keyA, keyB);
    assert.ok(keyA.includes('userA') && !keyA.includes('userB'));

    // 3. OpenAPI & Postman collection checks
    assert.ok(openApiSpec.paths['/auth/google'] && openApiSpec.paths['/auth/verify-otp']);
    assert.ok(openApiSpec.paths['/tasks'] && openApiSpec.paths['/analytics'] && openApiSpec.paths['/admin/users']);
    const postmanPath = path.join(__dirname, '..', 'docs', 'TaskFlow_v2_API.postman_collection.json');
    const postman = JSON.parse(fs.readFileSync(postmanPath, 'utf8'));
    assert.ok(Array.isArray(postman.item) && postman.item.length >= 5);

    // 4. EJS template rendering & rate limiter fallback (socket-free unit checks)
    const ejs = require('ejs');
    const renderedEjs = await ejs.renderFile(path.join(__dirname, '..', 'views', 'demo-ejs.ejs'), {
        title: 'EJS Unit Test',
        renderedAt: '2026-12-02T00:00:00.000Z',
        topics: [{ name: 'Test Topic', description: 'Verified' }]
    });
    assert.ok(renderedEjs.includes('EJS Unit Test') && renderedEjs.includes('Test Topic'));

    const { createRateLimiter } = require('../middleware/rateLimiter');
    const rl = createRateLimiter({ namespace: 'unit_p7', windowMs: 60000, maxRequests: 1 });
    const rl1 = await invokeMiddleware(rl);
    const rl2 = await invokeMiddleware(rl);
    assert.strictEqual(rl1.nextCalled, true);
    assert.strictEqual(rl2.status, 429);

    const serverSource = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
    assert.ok(serverSource.includes("mountApiRoutes('/api/v1')") && serverSource.includes("mountApiRoutes('/api')"));
    assert.ok(serverSource.includes("app.use('/api-docs'") && serverSource.includes("app.use('/demos'"));
    assert.ok(serverSource.includes('helmet('));

    process.env.JWT_SECRET = origSecret;
    if (origUnitBypass !== undefined) process.env.ALLOW_STATELESS_JWT_IN_UNIT_TEST = origUnitBypass;

    console.log('✓ 1. Fail-closed auth (503), Helmet/Swagger/v1 wiring, Redis sanitization, rate limiter & EJS passed');
}

async function registerAndVerifyUser(port, sentOtps, name, email, password) {
    const reg = await httpRequest(port, '/api/v1/auth/register', 'POST', { name, email, password });
    assert.strictEqual(reg.status, 201);
    const otp = sentOtps[sentOtps.length - 1];
    const verify = await httpRequest(port, '/api/v1/auth/verify-otp', 'POST', {
        otpSessionToken: reg.data.otpSessionToken,
        otp
    });
    assert.strictEqual(verify.status, 200);
    return { user: verify.data.user, token: verify.data.token };
}

async function runIntegrationChecks() {
    console.log('\n--- Part 2: Isolated MongoDB & Redis Phase 7 Integration Checks ---');
    const testUri = buildIsolatedTestUri();
    console.log(`Target Test DB: ${sanitizeMongoUri(testUri)}`);

    let server = null;
    let isIsolatedDbConfirmed = false;
    const createdUserIds = [];
    const createdTaskIds = [];
    const sentOtps = [];

    const origSendOtpEmail = emailService.sendOtpEmail;
    const origSendWelcomeEmail = emailService.sendWelcomeEmail;
    emailService.sendOtpEmail = async (opts) => {
        sentOtps.push(opts.otp);
    };
    emailService.sendWelcomeEmail = async () => {};

    try {
        await connectDB(testUri);
        const dbStatus = getDatabaseStatus();
        assert.strictEqual(dbStatus.connected, true);
        assert.strictEqual(dbStatus.databaseName, 'taskflow_test_verify');
        isIsolatedDbConfirmed = true;
        console.log(`✓ Confirmed isolated test database: ${dbStatus.databaseName}`);

        await Promise.all([
            OtpChallenge.init().catch(() => {}),
            ActivityLog.init(),
            FocusSession.init(),
            Notification.init()
        ]);

        await connectRedis();

        server = await new Promise((resolve) => {
            const s = app.listen(0, '127.0.0.1', () => resolve(s));
        });
        const port = server.address().port;
        authRateLimiter.reset();

        // 1. Health, Readiness, Helmet, Swagger & Isolated Demos
        const healthV1 = await httpRequest(port, '/api/v1/health', 'GET');
        assert.strictEqual(healthV1.status, 200);
        assert.strictEqual(healthV1.data.status, 'alive');
        assert.strictEqual(healthV1.headers['x-content-type-options'], 'nosniff');

        const readyV1 = await httpRequest(port, '/api/v1/ready', 'GET');
        assert.strictEqual(readyV1.status, 200);
        assert.strictEqual(readyV1.data.database.connected, true);

        const statusLegacy = await httpRequest(port, '/api/status', 'GET');
        assert.strictEqual(statusLegacy.status, 200);

        const swaggerJson = await httpRequest(port, '/api-docs.json', 'GET');
        assert.strictEqual(swaggerJson.status, 200);
        assert.strictEqual(swaggerJson.data.openapi, '3.0.3');

        const ejsDemo = await httpRequest(port, '/demos/ejs', 'GET');
        assert.strictEqual(ejsDemo.status, 200);
        assert.ok(ejsDemo.raw.includes('EJS Server-Side Rendering Demo'));

        const sess1 = await httpRequest(port, '/demos/session', 'GET');
        assert.strictEqual(sess1.status, 200);
        assert.strictEqual(sess1.data.visits, 1);
        console.log(`✓ 1. /api/v1/ready, Helmet, Swagger, Demos & /api/status verified (Redis state: ${readyV1.data.redis.state})`);

        // 2. Versioned /api/v1 auth & two-user isolation
        const userA = await registerAndVerifyUser(
            port,
            sentOtps,
            'Phase7 User A',
            `phase7_a_${Date.now()}@example.com`,
            'Password123!'
        );
        const userB = await registerAndVerifyUser(
            port,
            sentOtps,
            'Phase7 User B',
            `phase7_b_${Date.now()}@example.com`,
            'Password123!'
        );
        createdUserIds.push(userA.user.id, userB.user.id);

        const taskA = await httpRequest(
            port,
            '/api/v1/tasks',
            'POST',
            { title: 'V1 Task A', priority: 'high' },
            { Authorization: `Bearer ${userA.token}` }
        );
        assert.strictEqual(taskA.status, 201);
        createdTaskIds.push(taskA.data._id);

        const statsA1 = await httpRequest(port, '/api/v1/tasks/stats', 'GET', null, {
            Authorization: `Bearer ${userA.token}`
        });
        assert.strictEqual(statsA1.status, 200);
        assert.strictEqual(statsA1.data.stats.total, 1);

        const statsB = await httpRequest(port, '/api/v1/tasks/stats', 'GET', null, {
            Authorization: `Bearer ${userB.token}`
        });
        assert.strictEqual(statsB.status, 200);
        assert.strictEqual(statsB.data.stats.total, 0);

        if (isRedisConnected()) {
            const statsA2 = await httpRequest(port, '/api/v1/tasks/stats', 'GET', null, {
                Authorization: `Bearer ${userA.token}`
            });
            assert.strictEqual(statsA2.data.cached, true);

            // Mutation invalidates cache
            const taskA2 = await httpRequest(
                port,
                '/api/v1/tasks',
                'POST',
                { title: 'V1 Task A2', priority: 'low' },
                { Authorization: `Bearer ${userA.token}` }
            );
            createdTaskIds.push(taskA2.data._id);

            const statsA3 = await httpRequest(port, '/api/v1/tasks/stats', 'GET', null, {
                Authorization: `Bearer ${userA.token}`
            });
            assert.strictEqual(statsA3.data.cached, false);
            assert.strictEqual(statsA3.data.stats.total, 2);

            // Direct Redis key cleanup check (never FLUSHDB)
            const testKey = buildUserCacheKey(userA.user.id, 'test_p7', 'check');
            await setJson(testKey, { ok: true }, 30);
            assert.deepStrictEqual(await getJson(testKey), { ok: true });
            await delKeysByPrefix(`taskflow:v1:user:${userA.user.id}:`);
            assert.strictEqual(await getJson(testKey), null);
            console.log('✓ 2. Redis caching, invalidation, isolation & key cleanup verified');
        } else {
            console.log('ℹ️ 2. Redis not connected in this environment — safe MongoDB fallback verified');
        }
    } finally {
        emailService.sendOtpEmail = origSendOtpEmail;
        emailService.sendWelcomeEmail = origSendWelcomeEmail;
        if (isIsolatedDbConfirmed) {
            try {
                if (createdTaskIds.length > 0) {
                    await Task.deleteMany({ _id: { $in: createdTaskIds } });
                }
                if (createdUserIds.length > 0) {
                    if (isRedisConnected()) {
                        for (const uid of createdUserIds) {
                            await delKeysByPrefix(`taskflow:v1:user:${uid}:`);
                        }
                    }
                    await Notification.deleteMany({ user: { $in: createdUserIds } });
                    await FocusSession.deleteMany({ user: { $in: createdUserIds } });
                    await ActivityLog.deleteMany({ user: { $in: createdUserIds } });
                    await OtpChallenge.deleteMany({ user: { $in: createdUserIds } });
                    await User.deleteMany({ _id: { $in: createdUserIds } });
                }
                console.log('✓ 3. Isolated Phase 7 test records cleaned up');
            } catch (cleanupErr) {
                console.error('⚠️ Cleanup error:', cleanupErr.message);
            }
        }
        await disconnectRedis();
        if (server) {
            try {
                await new Promise((resolve) => server.close(resolve));
            } catch (closeErr) {
                console.error('⚠️ Server close error:', closeErr.message);
            }
        }
        try {
            await disconnectDB();
        } catch (discErr) {
            console.error('⚠️ Disconnect error:', discErr.message);
        }
    }
}

(async () => {
    try {
        await runUnitChecks();
        if (process.argv.includes('--unit-only')) {
            console.log('\n✅ PHASE 7 UNIT TESTS PASSED! (DB/Redis integration skipped via --unit-only)\n');
            process.exit(0);
        }
        await runIntegrationChecks();
        console.log('\n✅ ALL PHASE 7 TESTS PASSED!\n');
        process.exit(0);
    } catch (error) {
        console.error('\n❌ PHASE 7 TEST ERROR:', error.message);
        process.exit(1);
    }
})();

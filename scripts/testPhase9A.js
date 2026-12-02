/**
 * Phase 9A Security & Reliability Regression Suite
 *
 * Modes:
 *   node scripts/testPhase9A.js --unit-only   (socket-free unit tests for sandbox/CI)
 *   node scripts/testPhase9A.js               (full integration tests against taskflow_test_verify)
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const UNIT_ONLY = process.argv.includes('--unit-only');

const { verifyToken } = require('../middleware/auth');
const { createRateLimiter } = require('../middleware/rateLimiter');
const { connectRedis, getRedisClient, isRedisConnected } = require('../config/redis');
const focusRoutes = require('../routes/focusRoutes');
const adminRoutes = require('../routes/adminRoutes');
const notificationRoutes = require('../routes/notificationRoutes');
const Notification = require('../models/Notification');
const User = require('../models/User');
const { withRosterTransaction, withDistributedLock } = require('../models/SystemLock');
const { checkDeadlinesForUser } = require('../services/deadlineService');
const emailService = require('../services/emailService');
const { sendWelcomeEmailIfEligible } = require('../services/welcomeEmailService');

function createMockRes() {
    return {
        statusCode: 200,
        body: null,
        headers: {},
        setHeader(k, v) {
            this.headers[k.toLowerCase()] = v;
        },
        getHeader(k) {
            return this.headers[k.toLowerCase()];
        },
        status(code) {
            this.statusCode = code;
            return this;
        },
        json(payload) {
            this.body = payload;
            return this;
        },
        send(payload) {
            this.body = payload;
            return this;
        }
    };
}

async function invokeMiddleware(fn, req, res) {
    return new Promise((resolve, reject) => {
        let settled = false;
        const next = (err) => {
            if (settled) return;
            settled = true;
            if (err) reject(err);
            else resolve('next');
        };
        const origJson = res.json.bind(res);
        const origSend = res.send.bind(res);
        res.json = (payload) => {
            const out = origJson(payload);
            if (!settled) {
                settled = true;
                resolve('sent');
            }
            return out;
        };
        res.send = (payload) => {
            const out = origSend(payload);
            if (!settled) {
                settled = true;
                resolve('sent');
            }
            return out;
        };
        try {
            const maybePromise = fn(req, res, next);
            if (maybePromise && typeof maybePromise.then === 'function') {
                maybePromise.then(() => {
                    if (!settled) {
                        settled = true;
                        resolve('done');
                    }
                }).catch(reject);
            }
        } catch (err) {
            reject(err);
        }
    });
}

function getRouteHandlers(router, method, routePath) {
    const layer = router.stack.find(
        (item) => item.route && item.route.path === routePath && item.route.methods[method.toLowerCase()]
    );
    if (!layer) {
        throw new Error(`Route ${method.toUpperCase()} ${routePath} not found`);
    }
    return layer.route.stack.map((s) => s.handle);
}

async function runUnitChecks() {
    console.log('--- Phase 9A Unit Checks ---');

    const prevJwtSecret = process.env.JWT_SECRET;
    const prevNodeEnv = process.env.NODE_ENV;
    const prevAllowStateless = process.env.ALLOW_STATELESS_JWT_IN_UNIT_TEST;
    const secret = prevJwtSecret || 'unit_test_secret_9a';
    process.env.JWT_SECRET = secret;
    process.env.NODE_ENV = 'test';
    process.env.ALLOW_STATELESS_JWT_IN_UNIT_TEST = '1';

    try {
        // 1. Access JWT without otpVerified: true must be rejected
        const unverifiedAccessToken = jwt.sign(
            { id: new mongoose.Types.ObjectId().toString(), role: 'student', tokenType: 'access' },
            secret,
            { expiresIn: '10m' }
        );
        const unverifiedRes = createMockRes();
        await invokeMiddleware(
            verifyToken,
            { headers: { authorization: `Bearer ${unverifiedAccessToken}` } },
            unverifiedRes
        );
        assert.strictEqual(unverifiedRes.statusCode, 401, 'Access JWT without otpVerified must return 401');

        const verifiedAccessToken = jwt.sign(
            { id: new mongoose.Types.ObjectId().toString(), role: 'student', tokenType: 'access', otpVerified: true },
            secret,
            { expiresIn: '10m' }
        );
        const verifiedReq = { headers: { authorization: `Bearer ${verifiedAccessToken}` } };
        const verifiedRes = createMockRes();
        const outcome = await invokeMiddleware(verifyToken, verifiedReq, verifiedRes);
        assert.strictEqual(outcome, 'next', 'OTP-verified access JWT must pass verifyToken');
        console.log('[PASS] Access JWT otpVerified enforcement');

        // 2. Rate limiter threshold & 429 headers
        const limiter = createRateLimiter({
            namespace: 'test_9a',
            windowMs: 60 * 1000,
            maxRequests: 2,
            message: 'Rate limit exceeded'
        });
        for (let i = 1; i <= 2; i += 1) {
            const res = createMockRes();
            const out = await invokeMiddleware(limiter, { ip: '10.0.0.1' }, res);
            assert.strictEqual(out, 'next');
            assert.strictEqual(res.getHeader('x-ratelimit-limit'), '2');
            assert.strictEqual(res.getHeader('x-ratelimit-remaining'), String(2 - i));
        }
        const blockedRes = createMockRes();
        await invokeMiddleware(limiter, { ip: '10.0.0.1' }, blockedRes);
        assert.strictEqual(blockedRes.statusCode, 429, '3rd request must trigger 429');
        assert(blockedRes.getHeader('retry-after'), '429 response must include Retry-After header');
        limiter.reset();
        console.log('[PASS] Rate limiter threshold (429) & headers');

        // 3. Focus session timestamp & duration consistency validation
        const focusPostHandlers = getRouteHandlers(focusRoutes, 'post', '/sessions');
        const runFocusPost = async (body) => {
            const req = {
                headers: { authorization: `Bearer ${verifiedAccessToken}` },
                body,
                ip: '127.0.0.1'
            };
            const res = createMockRes();
            for (const h of [verifyToken, ...focusPostHandlers]) {
                const out = await invokeMiddleware(h, req, res);
                if (out === 'sent') break;
            }
            return res;
        };

        const futureRes = await runFocusPost({
            mode: 'focus',
            durationMinutes: 25,
            clientSessionKey: 'key_future_123',
            startedAt: new Date(Date.now() + 10 * 60 * 1000).toISOString()
        });
        assert.strictEqual(futureRes.statusCode, 400, 'Future startedAt must return 400');

        const oldRes = await runFocusPost({
            mode: 'focus',
            durationMinutes: 25,
            clientSessionKey: 'key_old_123456',
            startedAt: new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString()
        });
        assert.strictEqual(oldRes.statusCode, 400, 'startedAt > 24h old must return 400');

        const inconsistentRes = await runFocusPost({
            mode: 'focus',
            durationMinutes: 60,
            clientSessionKey: 'key_short_1234',
            startedAt: new Date(Date.now() - 2000).toISOString()
        });
        assert.strictEqual(inconsistentRes.statusCode, 400, 'Inconsistent elapsed time must return 400');
        console.log('[PASS] Focus session timestamp & duration consistency guards');

        // 4. Production configuration, pinned requirements & backup exclusion checks
        const root = path.join(__dirname, '..');
        const reqTxt = fs.readFileSync(path.join(root, 'ai-service', 'requirements.txt'), 'utf8');
        const reqLines = reqTxt.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        assert(reqLines.every((l) => l.includes('==')), 'Python requirements.txt must pin exact versions with ==');

        const gitignore = fs.readFileSync(path.join(root, '.gitignore'), 'utf8');
        assert(gitignore.includes('backups/'), '.gitignore must exclude backups/');

        const demoRoutesSrc = fs.readFileSync(path.join(root, 'routes', 'academicDemoRoutes.js'), 'utf8');
        assert(!demoRoutesSrc.includes('taskflow_academic_demo_session_secret'), 'Hardcoded demo session secret must be removed');

        const serverSrc = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
        assert(serverSrc.includes('areAcademicDemosEnabled'), 'server.js must gate academic demos in production');
        assert(Notification.schema.path('dismissed'), 'Notification schema must define dismissed field');
        assert(User.schema.path('otpVerifiedAt'), 'User schema must define explicit otpVerifiedAt marker');
        assert.strictEqual(typeof withRosterTransaction, 'function', 'SystemLock must export withRosterTransaction');
        assert.strictEqual(typeof withDistributedLock, 'function', 'SystemLock must export withDistributedLock');
        console.log('[PASS] Production config, otpVerifiedAt schema, SystemLock & backup gitignore');
    } finally {
        if (prevJwtSecret === undefined) delete process.env.JWT_SECRET;
        else process.env.JWT_SECRET = prevJwtSecret;
        if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
        else process.env.NODE_ENV = prevNodeEnv;
        if (prevAllowStateless === undefined) delete process.env.ALLOW_STATELESS_JWT_IN_UNIT_TEST;
        else process.env.ALLOW_STATELESS_JWT_IN_UNIT_TEST = prevAllowStateless;
    }
}

async function runIntegrationChecks() {
    console.log('--- Phase 9A Integration Checks ---');
    assert.notStrictEqual(
        process.env.ALLOW_STATELESS_JWT_IN_UNIT_TEST,
        '1',
        'Integration tests must not run with stateless JWT bypass enabled'
    );
    const uri = process.env.MONGO_URI || process.env.MONGODB_URI;
    if (!uri) {
        throw new Error('MONGO_URI is required for integration checks');
    }

    const dbName = 'taskflow_test_verify';
    await mongoose.connect(uri, { dbName });
    assert.strictEqual(mongoose.connection.name, dbName, 'Must run only against isolated taskflow_test_verify DB');

    const User = require('../models/User');
    const Task = require('../models/Task');
    const ActivityLog = require('../models/ActivityLog');
    const OtpChallenge = require('../models/OtpChallenge');
    const FocusSession = require('../models/FocusSession');
    const StudyPlan = require('../models/StudyPlan');

    const suffix = Date.now();
    let adminUser;
    let concAdmin1;
    let concAdmin2;
    let studentUser;
    const originalSendWelcomeEmail = emailService.sendWelcomeEmail;
    let redisKeyToDelete = null;

    try {
        const preExistingAdmins = await User.countDocuments({
            role: 'admin',
            isActive: { $ne: false }
        });

        adminUser = await User.create({
            name: 'Phase9A Admin',
            email: `phase9a_admin_${suffix}@test.local`,
            password: 'AdminPassword123!',
            authProvider: 'local',
            isActive: true,
            role: 'admin',
            lastLoginAt: new Date(),
            otpVerifiedAt: new Date()
        });
        concAdmin1 = await User.create({
            name: 'Phase9A Conc Admin 1',
            email: `phase9a_conc1_${suffix}@test.local`,
            password: 'AdminPassword123!',
            authProvider: 'local',
            isActive: true,
            role: 'admin',
            lastLoginAt: new Date(),
            otpVerifiedAt: new Date()
        });
        concAdmin2 = await User.create({
            name: 'Phase9A Conc Admin 2',
            email: `phase9a_conc2_${suffix}@test.local`,
            password: 'AdminPassword123!',
            authProvider: 'local',
            isActive: true,
            role: 'admin',
            lastLoginAt: new Date(),
            otpVerifiedAt: new Date()
        });
        studentUser = await User.create({
            name: 'Phase9A Student',
            email: `phase9a_student_${suffix}@test.local`,
            password: 'StudentPassword123!',
            authProvider: 'local',
            isActive: true,
            role: 'student',
            lastLoginAt: new Date(),
            otpVerifiedAt: null
        });

        const secret = process.env.JWT_SECRET;
        const adminToken = jwt.sign(
            { id: adminUser._id.toString(), role: 'admin', tokenType: 'access', otpVerified: true },
            secret,
            { expiresIn: '10m' }
        );
        const concToken1 = jwt.sign(
            { id: concAdmin1._id.toString(), role: 'admin', tokenType: 'access', otpVerified: true },
            secret,
            { expiresIn: '10m' }
        );
        const concToken2 = jwt.sign(
            { id: concAdmin2._id.toString(), role: 'admin', tokenType: 'access', otpVerified: true },
            secret,
            { expiresIn: '10m' }
        );
        const studentToken = jwt.sign(
            { id: studentUser._id.toString(), role: 'student', tokenType: 'access', otpVerified: true },
            secret,
            { expiresIn: '10m' }
        );

        // 1. Admin promotion requires verified OTP login (lastLoginAt != null)
        const adminPutHandlers = getRouteHandlers(adminRoutes, 'put', '/users/:id');
        const promoRes = createMockRes();
        const promoReq = {
            headers: { authorization: `Bearer ${adminToken}` },
            params: { id: studentUser._id.toString() },
            body: { role: 'admin' },
            ip: '127.0.0.1'
        };
        for (const h of [verifyToken, ...adminPutHandlers]) {
            if ((await invokeMiddleware(h, promoReq, promoRes)) === 'sent') break;
        }
        assert.strictEqual(promoRes.statusCode, 400, 'Cannot promote user without verified OTP login');

        // 1b. Concurrent last-active-admin protection (simultaneous demotion, deactivation & deletion)
        // Temporarily deactivate adminUser so concAdmin1 & concAdmin2 are the only active test admins
        await User.updateOne({ _id: adminUser._id }, { $set: { isActive: false } });

        const runPut = async (actorToken, targetId, body) => {
            const res = createMockRes();
            const req = {
                headers: { authorization: `Bearer ${actorToken}` },
                params: { id: targetId.toString() },
                body,
                ip: '127.0.0.1'
            };
            for (const h of [verifyToken, ...adminPutHandlers]) {
                if ((await invokeMiddleware(h, req, res)) === 'sent') break;
            }
            return res;
        };

        const adminDelHandlers = getRouteHandlers(adminRoutes, 'delete', '/users/:id');
        const runAdminDelete = async (actorToken, targetId) => {
            const res = createMockRes();
            const req = {
                headers: { authorization: `Bearer ${actorToken}` },
                params: { id: targetId.toString() },
                ip: '127.0.0.1'
            };
            for (const h of [verifyToken, ...adminDelHandlers]) {
                if ((await invokeMiddleware(h, req, res)) === 'sent') break;
            }
            return res;
        };

        const concurrentResults = await Promise.all([
            runPut(concToken1, concAdmin2._id, { role: 'student' }),
            runPut(concToken2, concAdmin1._id, { isActive: false }),
            runAdminDelete(concToken2, concAdmin1._id)
        ]);

        const remainingActiveTestAdmins = await User.countDocuments({
            _id: { $in: [concAdmin1._id, concAdmin2._id] },
            role: 'admin',
            isActive: { $ne: false }
        });
        if (preExistingAdmins === 0) {
            assert.strictEqual(
                remainingActiveTestAdmins,
                1,
                'Simultaneous demotion/deactivation/deletion must preserve exactly 1 last active admin'
            );
            assert(
                concurrentResults.some((r) => r.statusCode === 400),
                'At least one concurrent last-admin mutation must be rejected with 400'
            );
        } else {
            assert(remainingActiveTestAdmins >= 1, 'Concurrent mutations must never leave zero active admins');
        }

        // Restore adminUser for subsequent integration tests
        await User.updateOne({ _id: adminUser._id }, { $set: { isActive: true } });

        // 1c. MongoDB transaction + guard document serialization for slow concurrent operations
        const txGuardKey = `phase9a_tx_guard_${suffix}`;
        const txEvents = [];
        await Promise.all([
            withRosterTransaction(txGuardKey, async () => {
                txEvents.push('start-a');
                await new Promise((r) => setTimeout(r, 150));
                txEvents.push('end-a');
            }),
            withRosterTransaction(txGuardKey, async () => {
                txEvents.push('start-b');
                await new Promise((r) => setTimeout(r, 150));
                txEvents.push('end-b');
            })
        ]);
        const validOrderAFirst =
            txEvents[0] === 'start-a' && txEvents[1] === 'end-a' &&
            txEvents[2] === 'start-b' && txEvents[3] === 'end-b';
        const validOrderBFirst =
            txEvents[0] === 'start-b' && txEvents[1] === 'end-b' &&
            txEvents[2] === 'start-a' && txEvents[3] === 'end-a';
        assert(
            validOrderAFirst || validOrderBFirst,
            `Concurrent roster transactions must serialize without interleaving (got ${txEvents.join(', ')})`
        );

        // 2. Deleted deadline notification must not regenerate
        const overdueTask = await Task.create({
            user: studentUser._id,
            title: 'Overdue Task 9A',
            dueDate: '2026-12-01',
            completed: false
        });
        await checkDeadlinesForUser(studentUser._id, '2026-12-10');
        const createdNotifs = await Notification.find({ user: studentUser._id, task: overdueTask._id });
        assert.strictEqual(createdNotifs.length, 1);

        const notifDelHandlers = getRouteHandlers(notificationRoutes, 'delete', '/:id');
        const delNotifRes = createMockRes();
        const delNotifReq = {
            headers: { authorization: `Bearer ${studentToken}` },
            params: { id: createdNotifs[0]._id.toString() },
            ip: '127.0.0.1'
        };
        for (const h of [verifyToken, ...notifDelHandlers]) {
            if ((await invokeMiddleware(h, delNotifReq, delNotifRes)) === 'sent') break;
        }
        assert.strictEqual(delNotifRes.statusCode, 200);

        const regen = await checkDeadlinesForUser(studentUser._id, '2026-12-10');
        assert.strictEqual(regen.created, 0, 'Deleted deadline notification must not regenerate');

        // 3. Admin deletion cleans up FocusSession, Notification & StudyPlan
        await FocusSession.create({
            user: studentUser._id,
            mode: 'focus',
            durationMinutes: 25,
            clientSessionKey: `phase9a-sess-${suffix}`,
            startedAt: new Date(Date.now() - 1500000),
            completedAt: new Date()
        });
        await StudyPlan.create({
            user: studentUser._id,
            modelVersion: 'taskflow-planner-v1.0.0',
            mode: 'heuristic',
            availableMinutes: 60,
            preferredBlockMinutes: 25,
            breakMinutes: 5
        });

        const delUserRes = createMockRes();
        const delUserReq = {
            headers: { authorization: `Bearer ${adminToken}` },
            params: { id: studentUser._id.toString() },
            ip: '127.0.0.1'
        };
        for (const h of [verifyToken, ...adminDelHandlers]) {
            if ((await invokeMiddleware(h, delUserReq, delUserRes)) === 'sent') break;
        }
        assert.strictEqual(delUserRes.statusCode, 200);
        assert.strictEqual(delUserRes.body.cleanup.focusSessionsDeleted, 1);
        assert.strictEqual(delUserRes.body.cleanup.notificationsDeleted, 1);
        assert.strictEqual(delUserRes.body.cleanup.studyPlansDeleted, 1);

        // 4. Welcome email stale 'sending' recovery check with mocked email transport
        let mockedEmailCalls = 0;
        emailService.sendWelcomeEmail = async () => {
            mockedEmailCalls += 1;
            return { messageId: `mock-welcome-${suffix}` };
        };

        await User.updateOne(
            { _id: adminUser._id },
            {
                $set: {
                    'welcomeEmail.status': 'sending',
                    'welcomeEmail.attempts': 1,
                    'welcomeEmail.lastAttemptAt': new Date(Date.now() - 10 * 60 * 1000)
                }
            }
        );
        const emailResult = await sendWelcomeEmailIfEligible(adminUser);
        assert.strictEqual(emailResult.sent, true, 'Stale sending state must recover and send via mocked transport');
        assert.strictEqual(mockedEmailCalls, 1, 'Mocked welcome email transport must be called once');

        const updatedAdmin = await User.findById(adminUser._id).lean();
        assert.strictEqual(updatedAdmin.welcomeEmail.status, 'sent');
        assert.strictEqual(updatedAdmin.welcomeEmail.attempts, 2);
        assert(updatedAdmin.welcomeEmail.sentAt instanceof Date);

        // 5. Real Redis integration test for atomic Lua rate limiter (if REDIS_URL is configured)
        if (process.env.REDIS_URL) {
            await connectRedis();
            if (isRedisConnected()) {
                const testNs = `phase9a_rl_${suffix}`;
                const testIp = '198.51.100.42';
                redisKeyToDelete = `taskflow:rl:${testNs}:${testIp}`;

                const redisLimiter = createRateLimiter({
                    namespace: testNs,
                    windowMs: 30000,
                    maxRequests: 2,
                    message: 'Redis rate limit exceeded'
                });

                for (let i = 0; i < 2; i += 1) {
                    const res = createMockRes();
                    const out = await invokeMiddleware(redisLimiter, { ip: testIp }, res);
                    assert.strictEqual(out, 'next');
                }
                const blocked = createMockRes();
                await invokeMiddleware(redisLimiter, { ip: testIp }, blocked);
                assert.strictEqual(blocked.statusCode, 429, 'Redis rate limiter must return 429 after threshold');

                const pttl = await getRedisClient().pttl(redisKeyToDelete);
                assert(pttl > 0 && pttl <= 30000, `Redis rate limit key must have positive TTL (got ${pttl}ms)`);
            }
        }

        console.log('[PASS] Phase 9A MongoDB & Redis integration checks');
    } finally {
        emailService.sendWelcomeEmail = originalSendWelcomeEmail;
        if (redisKeyToDelete && isRedisConnected()) {
            try {
                await getRedisClient().del(redisKeyToDelete);
            } catch {
                // Ignore cleanup error
            }
        }
        if (isRedisConnected()) {
            try {
                await getRedisClient().quit();
            } catch {
                // Ignore quit error
            }
        }
        const ids = [adminUser?._id, concAdmin1?._id, concAdmin2?._id, studentUser?._id].filter(Boolean);
        if (ids.length) {
            await StudyPlan.deleteMany({ user: { $in: ids } });
            await FocusSession.deleteMany({ user: { $in: ids } });
            await Notification.deleteMany({ user: { $in: ids } });
            await ActivityLog.deleteMany({ user: { $in: ids } });
            await OtpChallenge.deleteMany({ user: { $in: ids } });
            await Task.deleteMany({ user: { $in: ids } });
            await User.deleteMany({ _id: { $in: ids } });
        }
        const { SystemLock } = require('../models/SystemLock');
        await SystemLock.deleteOne({ _id: `phase9a_tx_guard_${suffix}` }).catch(() => {});
        await mongoose.disconnect();
    }
}

(async () => {
    try {
        await runUnitChecks();
        if (!UNIT_ONLY) {
            await runIntegrationChecks();
        }
        console.log('Phase 9A verification completed successfully.');
        process.exit(0);
    } catch (err) {
        console.error('Phase 9A verification failed:', err);
        process.exit(1);
    }
})();

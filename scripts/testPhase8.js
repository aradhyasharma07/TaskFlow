/**
 * Phase 8 AI Smart Study Planner Verification Script
 *
 * Modes:
 *   node scripts/testPhase8.js --unit-only   (socket-free unit tests for sandbox/CI)
 *   node scripts/testPhase8.js               (full integration tests against taskflow_test_verify)
 */

const path = require('path');
const assert = require('assert');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const UNIT_ONLY = process.argv.includes('--unit-only');

const StudyPlan = require('../models/StudyPlan');
const aiService = require('../services/aiService');
const aiRoutes = require('../routes/aiRoutes');
const { verifyToken } = require('../middleware/auth');

function createMockRes() {
    const res = {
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
    return res;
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
        res.json = (payload) => {
            const out = origJson(payload);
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
    console.log('--- Phase 8 Unit Checks ---');

    // 1. StudyPlan Mongoose schema & index checks
    const validPlan = new StudyPlan({
        user: new mongoose.Types.ObjectId(),
        modelVersion: 'taskflow-planner-v1.0.0',
        mode: 'heuristic',
        trainingSamples: 0,
        availableMinutes: 120,
        preferredBlockMinutes: 25,
        breakMinutes: 5,
        totalPlannedMinutes: 115,
        totalStudyMinutes: 100,
        totalBreakMinutes: 15,
        totalEstimatedWorkloadMinutes: 150,
        unscheduledMinutes: 50,
        rankedTasks: [],
        schedule: [],
        unscheduledTasks: [],
        warnings: []
    });
    await validPlan.validate();

    const invalidPlan = new StudyPlan({
        user: new mongoose.Types.ObjectId(),
        mode: 'invalid-mode',
        availableMinutes: 5
    });
    await assert.rejects(
        () => invalidPlan.validate(),
        (err) => Boolean(err && err.errors && err.errors.mode),
        'Invalid StudyPlan mode should fail validation'
    );

    const indexes = StudyPlan.schema.indexes();
    const hasUserCreatedIdx = indexes.some(([fields]) => fields.user === 1 && fields.createdAt === -1);
    assert(hasUserCreatedIdx, 'StudyPlan schema must index { user: 1, createdAt: -1 }');
    console.log('[PASS] StudyPlan schema validation & user/createdAt index');

    // 2. aiService error handling with mocked global.fetch
    const originalFetch = global.fetch;
    try {
        // Downtime (network error) -> 503
        global.fetch = async () => {
            throw new Error('connect ECONNREFUSED 127.0.0.1:8000');
        };
        await assert.rejects(
            () => aiService.requestAiStudyPlan({ tasks: [], available_minutes: 60 }),
            (err) => err && err.statusCode === 503
        );

        // Timeout (AbortError) -> 504
        global.fetch = async () => {
            const err = new Error('The operation was aborted');
            err.name = 'AbortError';
            throw err;
        };
        await assert.rejects(
            () => aiService.requestAiStudyPlan({ tasks: [], available_minutes: 60 }),
            (err) => err && err.statusCode === 504
        );

        // Upstream 500 -> 502
        global.fetch = async () => ({
            ok: false,
            status: 500,
            json: async () => ({ detail: 'Internal error' })
        });
        await assert.rejects(
            () => aiService.requestAiStudyPlan({ tasks: [], available_minutes: 60 }),
            (err) => err && err.statusCode === 502
        );

        // Malformed payload -> 502
        global.fetch = async () => ({
            ok: true,
            status: 200,
            json: async () => ({ invalid: true })
        });
        await assert.rejects(
            () => aiService.requestAiStudyPlan({ tasks: [], available_minutes: 60 }),
            (err) => err && err.statusCode === 502
        );
    } finally {
        global.fetch = originalFetch;
    }
    console.log('[PASS] aiService downtime (503), timeout (504), and invalid response (502) handling');

    // 3. Authentication & pending-OTP rejection
    const prevJwtSecret = process.env.JWT_SECRET;
    const secret = prevJwtSecret || 'unit_test_secret';
    process.env.JWT_SECRET = secret;

    try {
        const noAuthReq = { headers: {} };
        const noAuthRes = createMockRes();
        await invokeMiddleware(verifyToken, noAuthReq, noAuthRes);
        assert.strictEqual(noAuthRes.statusCode, 401, 'Missing token must return 401');

        const pendingToken = jwt.sign(
            { id: new mongoose.Types.ObjectId().toString(), tokenType: 'otp_pending' },
            secret,
            { expiresIn: '10m' }
        );
        const pendingReq = { headers: { authorization: `Bearer ${pendingToken}` } };
        const pendingRes = createMockRes();
        await invokeMiddleware(verifyToken, pendingReq, pendingRes);
        assert.strictEqual(pendingRes.statusCode, 401, 'Pending-OTP token must return 401');
        console.log('[PASS] verifyToken rejects unauthenticated and pending-OTP tokens');

        // 4. aiRoutes input validation (isolated stateless unit test scope)
        assert(typeof aiRoutes.aiRateLimiter === 'function', 'aiRoutes must export aiRateLimiter');
        const postHandlers = getRouteHandlers(aiRoutes, 'post', '/generate-plan');
        const userToken = jwt.sign(
            { id: new mongoose.Types.ObjectId().toString(), role: 'student', tokenType: 'access', otpVerified: true },
            secret,
            { expiresIn: '10m' }
        );

        const prevNodeEnv = process.env.NODE_ENV;
        const prevAllowStateless = process.env.ALLOW_STATELESS_JWT_IN_UNIT_TEST;
        process.env.NODE_ENV = 'test';
        process.env.ALLOW_STATELESS_JWT_IN_UNIT_TEST = '1';

        try {
            const runPostValidation = async (body) => {
                const req = {
                    headers: { authorization: `Bearer ${userToken}` },
                    body,
                    ip: '127.0.0.1'
                };
                const res = createMockRes();
                for (const handler of [verifyToken, ...postHandlers]) {
                    const outcome = await invokeMiddleware(handler, req, res);
                    if (outcome === 'sent') break;
                }
                return res;
            };

            const badAvail = await runPostValidation({ availableMinutes: 5 });
            assert.strictEqual(badAvail.statusCode, 400, 'availableMinutes < 10 must return 400');

            const badBreak = await runPostValidation({ availableMinutes: 60, breakMinutes: 40 });
            assert.strictEqual(badBreak.statusCode, 400, 'breakMinutes > 30 must return 400');
        } finally {
            if (prevNodeEnv === undefined) {
                delete process.env.NODE_ENV;
            } else {
                process.env.NODE_ENV = prevNodeEnv;
            }
            if (prevAllowStateless === undefined) {
                delete process.env.ALLOW_STATELESS_JWT_IN_UNIT_TEST;
            } else {
                process.env.ALLOW_STATELESS_JWT_IN_UNIT_TEST = prevAllowStateless;
            }
        }

        console.log('[PASS] aiRoutes input validation rejects out-of-range parameters');
    } finally {
        if (prevJwtSecret === undefined) {
            delete process.env.JWT_SECRET;
        } else {
            process.env.JWT_SECRET = prevJwtSecret;
        }
    }
}

async function runIntegrationChecks() {
    console.log('--- Phase 8 Integration Checks ---');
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
    const FocusSession = require('../models/FocusSession');

    const suffix = Date.now();
    let userA;
    let userB;
    const originalFetch = global.fetch;

    try {
        userA = await User.create({
            name: 'Phase8 User A',
            email: `phase8_a_${suffix}@test.local`,
            password: 'TestPassword123!',
            authProvider: 'local',
            isActive: true,
            role: 'student'
        });
        userB = await User.create({
            name: 'Phase8 User B',
            email: `phase8_b_${suffix}@test.local`,
            password: 'TestPassword123!',
            authProvider: 'local',
            isActive: true,
            role: 'student'
        });

        await Task.create({
            user: userA._id,
            title: 'User A Calculus Problem Set',
            priority: 'high',
            dueDate: '2026-12-03',
            completed: false
        });
        const completedTaskA = await Task.create({
            user: userA._id,
            title: 'User A Completed Lab',
            priority: 'medium',
            dueDate: '2026-12-01',
            completed: true
        });
        await Task.create({
            user: userB._id,
            title: 'User B Private Essay',
            priority: 'medium',
            dueDate: '2026-12-04',
            completed: false
        });

        await FocusSession.create({
            user: userA._id,
            task: completedTaskA._id,
            taskTitle: completedTaskA.title,
            mode: 'focus',
            durationMinutes: 25,
            clientSessionKey: `phase8-focus-${suffix}-1`,
            startedAt: new Date(Date.now() - 1500000),
            completedAt: new Date()
        });

        const secret = process.env.JWT_SECRET;
        const tokenA = jwt.sign({ id: userA._id.toString(), role: 'student', tokenType: 'access', otpVerified: true }, secret, { expiresIn: '10m' });
        const tokenB = jwt.sign({ id: userB._id.toString(), role: 'student', tokenType: 'access', otpVerified: true }, secret, { expiresIn: '10m' });

        // Mock FastAPI response if local FastAPI is not running
        let liveFastApi = false;
        try {
            const healthRes = await originalFetch(`${process.env.AI_SERVICE_URL || 'http://127.0.0.1:8000'}/health`);
            liveFastApi = healthRes.ok;
        } catch {
            liveFastApi = false;
        }

        if (!liveFastApi) {
            global.fetch = async (url, opts) => {
                const payload = JSON.parse(opts.body);
                assert.strictEqual(payload.tasks.length, 1, 'User A must only send User A tasks to AI service');
                assert.strictEqual(payload.tasks[0].title, 'User A Calculus Problem Set');
                assert.strictEqual(payload.history_observations.length, 1, 'Completed task with FocusSession must produce 1 observation');
                assert.strictEqual(payload.history_observations[0].completed_task, true);
                assert.strictEqual(payload.history_observations[0].actual_focus_minutes, 25);
                return {
                    ok: true,
                    status: 200,
                    json: async () => ({
                        model_version: 'taskflow-planner-v1.0.0',
                        mode: 'heuristic',
                        training_samples: 0,
                        available_minutes: payload.available_minutes,
                        total_planned_minutes: 30,
                        total_study_minutes: 25,
                        total_break_minutes: 5,
                        total_estimated_workload_minutes: 45,
                        unscheduled_minutes: 20,
                        ranked_tasks: [{
                            task_id: payload.tasks[0].id,
                            title: payload.tasks[0].title,
                            priority: payload.tasks[0].priority,
                            due_date: payload.tasks[0].due_date,
                            overdue: false,
                            days_until_due: 1,
                            urgency_score: 75,
                            estimated_minutes: 45,
                            estimation_source: 'heuristic',
                            explanation: 'High priority due tomorrow'
                        }],
                        schedule: [{
                            block_type: 'study',
                            task_id: payload.tasks[0].id,
                            title: payload.tasks[0].title,
                            priority: 'high',
                            start_offset_minutes: 0,
                            end_offset_minutes: 25,
                            duration_minutes: 25,
                            remaining_after_block_minutes: 20,
                            reason: 'Highest urgency task'
                        }],
                        unscheduled_tasks: [{
                            task_id: payload.tasks[0].id,
                            title: payload.tasks[0].title,
                            remaining_minutes: 20,
                            priority: 'high',
                            due_date: payload.tasks[0].due_date
                        }],
                        warnings: []
                    })
                };
            };
        }

        const postHandlers = getRouteHandlers(aiRoutes, 'post', '/generate-plan');
        const reqA = {
            headers: { authorization: `Bearer ${tokenA}` },
            body: { availableMinutes: 90, preferredBlockMinutes: 25, breakMinutes: 5 },
            ip: '127.0.0.1'
        };
        const resA = createMockRes();
        for (const handler of [verifyToken, ...postHandlers]) {
            const out = await invokeMiddleware(handler, reqA, resA);
            if (out === 'sent') break;
        }
        assert.strictEqual(resA.statusCode, 201, 'POST /generate-plan must return 201');
        assert(resA.body.plan && resA.body.plan._id, 'Plan must be persisted in MongoDB');

        // Verify User B cannot see User A's plan in /history
        const historyHandlers = getRouteHandlers(aiRoutes, 'get', '/history');
        const reqB = {
            headers: { authorization: `Bearer ${tokenB}` },
            query: { limit: '10' },
            ip: '127.0.0.1'
        };
        const resB = createMockRes();
        for (const handler of [verifyToken, ...historyHandlers]) {
            const out = await invokeMiddleware(handler, reqB, resB);
            if (out === 'sent') break;
        }
        assert.strictEqual(resB.statusCode, 200);
        assert.strictEqual(resB.body.items.length, 0, 'User B must see zero plans from User A');

        console.log(`[PASS] Phase 8 MongoDB persistence & user isolation (${liveFastApi ? 'live FastAPI' : 'mocked FastAPI'})`);
    } finally {
        global.fetch = originalFetch;
        if (userA || userB) {
            const ids = [userA?._id, userB?._id].filter(Boolean);
            await StudyPlan.deleteMany({ user: { $in: ids } });
            await FocusSession.deleteMany({ user: { $in: ids } });
            await Task.deleteMany({ user: { $in: ids } });
            await User.deleteMany({ _id: { $in: ids } });
        }
        await mongoose.disconnect();
    }
}

(async () => {
    try {
        await runUnitChecks();
        if (!UNIT_ONLY) {
            await runIntegrationChecks();
        }
        console.log('Phase 8 verification completed successfully.');
        process.exit(0);
    } catch (err) {
        console.error('Phase 8 verification failed:', err);
        process.exit(1);
    }
})();

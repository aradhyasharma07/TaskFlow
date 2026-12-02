/**
 * Phase 8A Task Export & Reports Verification Script
 *
 * Modes:
 *   node scripts/testPhase8A.js --unit-only   (socket-free unit tests for sandbox/CI)
 *   node scripts/testPhase8A.js               (full integration tests against taskflow_test_verify)
 */

const path = require('path');
const assert = require('assert');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const UNIT_ONLY = process.argv.includes('--unit-only');

const reportService = require('../services/reportService');
const reportRoutes = require('../routes/reportRoutes');
const { verifyToken } = require('../middleware/auth');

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
    console.log('--- Phase 8A Unit Checks ---');

    // 1. Filter parsing & validation
    const valid = reportService.parseReportFilters({
        status: 'overdue',
        priority: 'high',
        from: '2026-12-01',
        to: '2026-12-31',
        today: '2026-12-10'
    });
    assert.strictEqual(valid.status, 'overdue');
    assert.strictEqual(valid.priority, 'high');

    assert.throws(
        () => reportService.parseReportFilters({ status: 'bogus' }),
        (err) => err.statusCode === 400
    );
    assert.throws(
        () => reportService.parseReportFilters({ priority: 'urgent' }),
        (err) => err.statusCode === 400
    );
    assert.throws(
        () => reportService.parseReportFilters({ from: '2026-12-20', to: '2026-12-01' }),
        (err) => err.statusCode === 400
    );
    assert.throws(
        () => reportService.parseReportFilters({ from: '2026-02-30' }),
        (err) => err.statusCode === 400
    );
    console.log('[PASS] Report filter parsing & 400 validation');

    // 2. Filtering & statistics calculation
    const sampleTasks = [
        { title: 'Done High', priority: 'high', dueDate: '2026-12-05', completed: true, createdAt: '2026-12-01' },
        { title: 'Overdue Med', priority: 'medium', dueDate: '2026-12-08', completed: false, createdAt: '2026-12-01' },
        { title: 'Pending Low', priority: 'low', dueDate: '2026-12-15', completed: false, createdAt: '2026-12-02' }
    ];
    const allFilters = reportService.parseReportFilters({ today: '2026-12-10' });
    const allFiltered = reportService.filterTasks(sampleTasks, allFilters);
    const allStats = reportService.calculateReportStats(allFiltered, '2026-12-10');
    assert.strictEqual(allStats.totalTasks, 3);
    assert.strictEqual(allStats.completedTasks, 1);
    assert.strictEqual(allStats.pendingTasks, 2);
    assert.strictEqual(allStats.overdueTasks, 1);
    assert.strictEqual(allStats.completionPercentage, 33);
    assert.deepStrictEqual(allStats.priorityDistribution, { high: 1, medium: 1, low: 1 });

    const overdueOnly = reportService.filterTasks(
        sampleTasks,
        reportService.parseReportFilters({ status: 'overdue', today: '2026-12-10' })
    );
    assert.strictEqual(overdueOnly.length, 1);
    assert.strictEqual(overdueOnly[0].title, 'Overdue Med');
    console.log('[PASS] Report filtering & statistics');

    // 3. CSV escaping & formula injection protection
    const csvTasks = [
        {
            title: '=CMD("calc")',
            description: 'Unicode: Résumé 算法, comma\nline2 "quoted"',
            priority: 'high',
            dueDate: '2026-12-10',
            completed: false,
            createdAt: '2026-12-01T10:00:00.000Z'
        },
        {
            title: '+1+1',
            description: '@SUM(A1:A2)',
            priority: 'low',
            dueDate: '2026-12-12',
            completed: true,
            createdAt: '2026-12-02T10:00:00.000Z'
        },
        {
            title: '-2+3',
            description: '\t=HYPERLINK("http://evil")',
            priority: 'medium',
            dueDate: '',
            completed: false,
            createdAt: '2026-12-02T10:00:00.000Z'
        }
    ];
    const csvOut = reportService.buildTasksCsv(csvTasks, '2026-12-11');
    assert(csvOut.startsWith('\uFEFFTitle,Description,Priority,Due Date,Status,Created Date'));
    assert(csvOut.includes(`"'=CMD(""calc"")"`), 'Leading = formula must be neutralized');
    assert(csvOut.includes(`"'+1+1"`), 'Leading + formula must be neutralized');
    assert(csvOut.includes(`"'@SUM(A1:A2)"`), 'Leading @ formula must be neutralized');
    assert(csvOut.includes(`"'-2+3"`), 'Leading - formula must be neutralized');
    assert(csvOut.includes('Unicode: Résumé 算法, comma\nline2 ""quoted""'), 'Unicode, commas, quotes, newlines must be preserved safely');
    console.log('[PASS] CSV escaping, Unicode preservation & formula injection protection');

    // 4. PDF generation (empty report & multi-page long titles)
    const emptyPdf = await reportService.buildTasksPdfBuffer({
        userName: 'Test Student',
        generatedAt: '2026-12-10 12:00:00 UTC',
        filters: allFilters,
        stats: reportService.calculateReportStats([], '2026-12-10'),
        tasks: [],
        todayKey: '2026-12-10'
    });
    assert(Buffer.isBuffer(emptyPdf) && emptyPdf.slice(0, 5).toString() === '%PDF-', 'Empty report must be a valid PDF');
    assert(emptyPdf.length > 500, 'Empty PDF should contain rendered document content');

    const manyTasks = Array.from({ length: 45 }, (_, idx) => ({
        title: `Task ${idx + 1}: Very long academic assignment title designed to wrap across multiple lines cleanly in the PDF table without overlapping`,
        priority: idx % 3 === 0 ? 'high' : idx % 2 === 0 ? 'medium' : 'low',
        dueDate: '2026-12-20',
        completed: idx % 2 === 0,
        createdAt: '2026-12-01'
    }));
    const multiPagePdf = await reportService.buildTasksPdfBuffer({
        userName: 'Test Student',
        generatedAt: '2026-12-10 12:00:00 UTC',
        filters: allFilters,
        stats: reportService.calculateReportStats(manyTasks, '2026-12-10'),
        tasks: manyTasks,
        todayKey: '2026-12-10'
    });
    assert(multiPagePdf.slice(0, 5).toString() === '%PDF-', 'Multi-page report must be a valid PDF');
    const pageMatches = multiPagePdf.toString('latin1').match(/\/Type\s*\/Page\b/g) || [];
    assert(pageMatches.length >= 2, `Expected multi-page PDF (>= 2 pages), got ${pageMatches.length}`);
    console.log(`[PASS] PDF generation (empty report + multi-page report with ${pageMatches.length} pages)`);

    // 5. Authentication, pending-OTP rejection & route validation
    assert(typeof reportRoutes.reportRateLimiter === 'function', 'reportRoutes must export reportRateLimiter');
    const prevJwtSecret = process.env.JWT_SECRET;
    const secret = prevJwtSecret || 'unit_test_secret';
    process.env.JWT_SECRET = secret;

    try {
        const noAuthRes = createMockRes();
        await invokeMiddleware(verifyToken, { headers: {} }, noAuthRes);
        assert.strictEqual(noAuthRes.statusCode, 401, 'Missing token must return 401');

        const pendingToken = jwt.sign(
            { id: new mongoose.Types.ObjectId().toString(), tokenType: 'otp_pending' },
            secret,
            { expiresIn: '10m' }
        );
        const pendingRes = createMockRes();
        await invokeMiddleware(verifyToken, { headers: { authorization: `Bearer ${pendingToken}` } }, pendingRes);
        assert.strictEqual(pendingRes.statusCode, 401, 'Pending-OTP token must return 401');

        const summaryHandlers = getRouteHandlers(reportRoutes, 'get', '/summary');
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
            const req = {
                headers: { authorization: `Bearer ${userToken}` },
                query: { status: 'invalid_status' },
                ip: '127.0.0.1'
            };
            const res = createMockRes();
            for (const handler of [verifyToken, ...summaryHandlers]) {
                const outcome = await invokeMiddleware(handler, req, res);
                if (outcome === 'sent') break;
            }
            assert.strictEqual(res.statusCode, 400, 'Invalid report query status must return 400');
        } finally {
            if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
            else process.env.NODE_ENV = prevNodeEnv;
            if (prevAllowStateless === undefined) delete process.env.ALLOW_STATELESS_JWT_IN_UNIT_TEST;
            else process.env.ALLOW_STATELESS_JWT_IN_UNIT_TEST = prevAllowStateless;
        }
        console.log('[PASS] Auth, pending-OTP rejection & report route 400 validation');
    } finally {
        if (prevJwtSecret === undefined) delete process.env.JWT_SECRET;
        else process.env.JWT_SECRET = prevJwtSecret;
    }
}

async function runIntegrationChecks() {
    console.log('--- Phase 8A Integration Checks ---');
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

    const suffix = Date.now();
    let userA;
    let userB;

    try {
        userA = await User.create({
            name: 'Report User A',
            email: `phase8a_a_${suffix}@test.local`,
            password: 'TestPassword123!',
            authProvider: 'local',
            isActive: true,
            role: 'student'
        });
        userB = await User.create({
            name: 'Report User B',
            email: `phase8a_b_${suffix}@test.local`,
            password: 'TestPassword123!',
            authProvider: 'local',
            isActive: true,
            role: 'student'
        });

        await Task.create([
            {
                user: userA._id,
                title: 'User A Completed Report Task',
                description: '=1+1',
                priority: 'high',
                dueDate: '2026-12-05',
                completed: true
            },
            {
                user: userA._id,
                title: 'User A Pending Task',
                description: 'Read chapter 4',
                priority: 'medium',
                dueDate: '2026-12-20',
                completed: false
            },
            {
                user: userB._id,
                title: 'User B Private Secret Task',
                description: 'Confidential',
                priority: 'high',
                dueDate: '2026-12-06',
                completed: false
            }
        ]);

        const secret = process.env.JWT_SECRET;
        const tokenA = jwt.sign({ id: userA._id.toString(), role: 'student', tokenType: 'access', otpVerified: true }, secret, { expiresIn: '10m' });
        const tokenB = jwt.sign({ id: userB._id.toString(), role: 'student', tokenType: 'access', otpVerified: true }, secret, { expiresIn: '10m' });

        const summaryHandlers = getRouteHandlers(reportRoutes, 'get', '/summary');
        const csvHandlers = getRouteHandlers(reportRoutes, 'get', '/export/csv');
        const pdfHandlers = getRouteHandlers(reportRoutes, 'get', '/export/pdf');

        // User A summary
        const reqA = { headers: { authorization: `Bearer ${tokenA}` }, query: { status: 'all', priority: 'all', today: '2026-12-10' }, ip: '127.0.0.1' };
        const resA = createMockRes();
        for (const h of [verifyToken, ...summaryHandlers]) {
            if ((await invokeMiddleware(h, reqA, resA)) === 'sent') break;
        }
        assert.strictEqual(resA.statusCode, 200);
        assert.strictEqual(resA.body.stats.totalTasks, 2);
        assert(resA.body.tasks.every((t) => !t.title.includes('User B')));

        // User A CSV
        const csvResA = createMockRes();
        for (const h of [verifyToken, ...csvHandlers]) {
            if ((await invokeMiddleware(h, { ...reqA }, csvResA)) === 'sent') break;
        }
        assert.strictEqual(csvResA.statusCode, 200);
        assert(csvResA.getHeader('content-type').includes('text/csv'));
        assert(csvResA.body.includes("'=1+1"));
        assert(!csvResA.body.includes('User B Private Secret Task'));

        // User B PDF
        const reqB = { headers: { authorization: `Bearer ${tokenB}` }, query: { status: 'all', priority: 'all', today: '2026-12-10' }, ip: '127.0.0.1' };
        const pdfResB = createMockRes();
        for (const h of [verifyToken, ...pdfHandlers]) {
            if ((await invokeMiddleware(h, reqB, pdfResB)) === 'sent') break;
        }
        assert.strictEqual(pdfResB.statusCode, 200);
        assert.strictEqual(pdfResB.getHeader('content-type'), 'application/pdf');
        assert(Buffer.isBuffer(pdfResB.body) && pdfResB.body.slice(0, 5).toString() === '%PDF-');

        console.log('[PASS] Phase 8A MongoDB isolation, CSV & PDF integration checks');
    } finally {
        if (userA || userB) {
            const ids = [userA?._id, userB?._id].filter(Boolean);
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
        console.log('Phase 8A verification completed successfully.');
        process.exit(0);
    } catch (err) {
        console.error('Phase 8A verification failed:', err);
        process.exit(1);
    }
})();

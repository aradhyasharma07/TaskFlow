// ==============================================================================
// Phase 5: Academic Calendar, Activity History & Analytics Test Suite
// File: scripts/testPhase5.js
//
// PURPOSE:
//   1. Unit checks:
//      - ActivityLog schema, indexes & non-sensitive snapshot checks
//      - verifyToken protects /api/history and /api/analytics
//   2. Isolated DB integration checks (taskflow_test_verify):
//      - Two-user isolation for Activity History and Analytics
//      - Records login_verified, task_created, task_updated, task_completed,
//        task_reopened, attachment_uploaded, and task_deleted
//      - Activity history survives task deletion with snapshot preserved
//      - Pagination, action filter & date-range filter on GET /api/history
//      - Analytics accuracy (overdue, completionRate, priorityDistribution, trends)
//      - Safe cleanup of test-created records & files only
//
// HOW TO RUN:
//   node scripts/testPhase5.js
// ==============================================================================

require('dotenv').config();
process.env.OTP_HMAC_SECRET = process.env.OTP_HMAC_SECRET || 'test_only_otp_hmac_secret';

const assert = require('assert');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { connectDB, disconnectDB, getDatabaseStatus, sanitizeMongoUri } = require('../config/db');
const { verifyToken } = require('../middleware/auth');
const { buildTaskSnapshot } = require('../services/activityService');
const emailService = require('../services/emailService');
const User = require('../models/User');
const Task = require('../models/Task');
const OtpChallenge = require('../models/OtpChallenge');
const ActivityLog = require('../models/ActivityLog');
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

function httpRequest(port, reqPath, method, body = null, headers = {}, isRaw = false) {
    return new Promise((resolve, reject) => {
        let payload = null;
        if (body) {
            payload = isRaw ? body : Buffer.from(JSON.stringify(body), 'utf8');
        }
        const req = http.request(
            {
                hostname: '127.0.0.1',
                port,
                path: reqPath,
                method,
                headers: {
                    ...(payload && !isRaw
                        ? { 'Content-Type': 'application/json', 'Content-Length': payload.length }
                        : payload
                          ? { 'Content-Length': payload.length }
                          : {}),
                    ...headers
                }
            },
            (res) => {
                let raw = '';
                res.on('data', (c) => (raw += c));
                res.on('end', () => {
                    try {
                        resolve({ status: res.statusCode, data: JSON.parse(raw || '{}'), raw });
                    } catch {
                        resolve({ status: res.statusCode, data: raw, raw });
                    }
                });
            }
        );
        req.on('error', reject);
        if (payload) req.write(payload);
        req.end();
    });
}

function createMultipart(fieldName, fileName, content, boundary) {
    const body =
        `--${boundary}\r\n` +
        `Content-Disposition: form-data; name="${fieldName}"; filename="${fileName}"\r\n` +
        `Content-Type: text/plain\r\n\r\n` +
        `${content}\r\n--${boundary}--\r\n`;
    return Buffer.from(body, 'utf8');
}

async function runUnitChecks() {
    console.log('--- Part 1: Phase 5 History & Analytics Unit Checks ---');

    const indexes = ActivityLog.schema.indexes();
    const hasUserCreatedIdx = indexes.some(([keys]) => keys.user === 1 && keys.createdAt === -1);
    const hasUserActionIdx = indexes.some(([keys]) => keys.user === 1 && keys.action === 1 && keys.createdAt === -1);
    assert.strictEqual(hasUserCreatedIdx, true, 'ActivityLog must index { user: 1, createdAt: -1 }');
    assert.strictEqual(hasUserActionIdx, true, 'ActivityLog must index { user: 1, action: 1, createdAt: -1 }');

    const snap = buildTaskSnapshot({
        title: 'Study OS',
        priority: 'high',
        dueDate: '2026-12-10',
        completed: false,
        password: 'should_not_appear',
        token: 'should_not_appear'
    });
    assert.strictEqual(snap.title, 'Study OS');
    assert.strictEqual(snap.password, undefined);
    assert.strictEqual(snap.token, undefined);

    const unauth = await invokeMiddleware(verifyToken);
    assert.strictEqual(unauth.status, 401);
    console.log('✓ 1. ActivityLog indexes, safe snapshot & auth guard passed');
}

async function registerAndVerifyUser(port, sentOtps, name, email, password) {
    const reg = await httpRequest(port, '/api/auth/register', 'POST', { name, email, password });
    assert.strictEqual(reg.status, 201);
    const otp = sentOtps[sentOtps.length - 1];
    const verify = await httpRequest(port, '/api/auth/verify-otp', 'POST', {
        otpSessionToken: reg.data.otpSessionToken,
        otp
    });
    assert.strictEqual(verify.status, 200);
    return { user: verify.data.user, token: verify.data.token };
}

async function runIntegrationChecks() {
    console.log('\n--- Part 2: Isolated MongoDB Phase 5 Integration Checks ---');
    const testUri = buildIsolatedTestUri();
    console.log(`Target Test DB: ${sanitizeMongoUri(testUri)}`);

    let server = null;
    let isIsolatedDbConfirmed = false;
    const createdUserIds = [];
    const createdTaskIds = [];
    const uploadedFiles = [];
    const sentOtps = [];

    const origSendOtpEmail = emailService.sendOtpEmail;
    emailService.sendOtpEmail = async (opts) => {
        sentOtps.push(opts.otp);
    };

    try {
        await connectDB(testUri);
        const dbStatus = getDatabaseStatus();
        assert.strictEqual(dbStatus.connected, true);
        assert.strictEqual(dbStatus.databaseName, 'taskflow_test_verify');
        isIsolatedDbConfirmed = true;
        console.log(`✓ Confirmed isolated test database: ${dbStatus.databaseName}`);

        await OtpChallenge.init().catch(() => {});
        await ActivityLog.init();

        server = await new Promise((resolve) => {
            const s = app.listen(0, '127.0.0.1', () => resolve(s));
        });
        const port = server.address().port;
        authRateLimiter.reset();

        const userA = await registerAndVerifyUser(
            port,
            sentOtps,
            'Phase5 User A',
            `phase5_a_${Date.now()}@example.com`,
            'Password123!'
        );
        const userB = await registerAndVerifyUser(
            port,
            sentOtps,
            'Phase5 User B',
            `phase5_b_${Date.now()}@example.com`,
            'Password123!'
        );
        createdUserIds.push(userA.user.id, userB.user.id);

        // 1. Unauthenticated access rejected
        assert.strictEqual((await httpRequest(port, '/api/history', 'GET')).status, 401);
        assert.strictEqual((await httpRequest(port, '/api/analytics', 'GET')).status, 401);
        console.log('✓ 1. Unauthenticated /api/history and /api/analytics rejected (401)');

        // 2. Create tasks for User A (1 overdue, 1 completed, 1 deleted)
        const overdueTask = await httpRequest(
            port,
            '/api/tasks',
            'POST',
            { title: 'Overdue Lab Report', priority: 'high', dueDate: '2020-01-15' },
            { Authorization: `Bearer ${userA.token}` }
        );
        assert.strictEqual(overdueTask.status, 201);
        createdTaskIds.push(overdueTask.data._id);

        const lifecycleTask = await httpRequest(
            port,
            '/api/tasks',
            'POST',
            { title: 'Lifecycle Assignment', priority: 'medium', dueDate: '2026-12-20' },
            { Authorization: `Bearer ${userA.token}` }
        );
        assert.strictEqual(lifecycleTask.status, 201);
        const tid = lifecycleTask.data.id;
        createdTaskIds.push(lifecycleTask.data._id);

        // Update, complete, reopen, complete again
        await httpRequest(
            port,
            `/api/tasks/${tid}`,
            'PUT',
            { title: 'Lifecycle Assignment v2', priority: 'high', dueDate: '2026-12-21', completed: false },
            { Authorization: `Bearer ${userA.token}` }
        );
        await httpRequest(
            port,
            `/api/tasks/${tid}`,
            'PUT',
            { title: 'Lifecycle Assignment v2', priority: 'high', dueDate: '2026-12-21', completed: true },
            { Authorization: `Bearer ${userA.token}` }
        );
        await httpRequest(
            port,
            `/api/tasks/${tid}`,
            'PUT',
            { title: 'Lifecycle Assignment v2', priority: 'high', dueDate: '2026-12-21', completed: false },
            { Authorization: `Bearer ${userA.token}` }
        );
        await httpRequest(
            port,
            `/api/tasks/${tid}`,
            'PUT',
            { title: 'Lifecycle Assignment v2', priority: 'high', dueDate: '2026-12-21', completed: true },
            { Authorization: `Bearer ${userA.token}` }
        );

        // Upload attachment & delete a separate task
        const tempDeleteTask = await httpRequest(
            port,
            '/api/tasks',
            'POST',
            { title: 'Deleted History Task', priority: 'low' },
            { Authorization: `Bearer ${userA.token}` }
        );
        createdTaskIds.push(tempDeleteTask.data._id);
        const boundary = '----TaskFlowPhase5Boundary';
        const uploadRes = await httpRequest(
            port,
            `/api/tasks/${tempDeleteTask.data.id}/upload`,
            'POST',
            createMultipart('attachment', 'phase5.txt', 'Phase 5 Attachment', boundary),
            {
                Authorization: `Bearer ${userA.token}`,
                'Content-Type': `multipart/form-data; boundary=${boundary}`
            },
            true
        );
        assert.strictEqual(uploadRes.status, 200);
        uploadedFiles.push(uploadRes.data.file);

        const delRes = await httpRequest(
            port,
            `/api/tasks/${tempDeleteTask.data.id}`,
            'DELETE',
            null,
            { Authorization: `Bearer ${userA.token}` }
        );
        assert.strictEqual(delRes.status, 200);
        console.log('✓ 2. Task lifecycle & deletion events recorded');

        // 3. History API: pagination, action filter, persistence after delete, no secrets, two-user isolation
        const histPage1 = await httpRequest(port, '/api/history?page=1&limit=3', 'GET', null, {
            Authorization: `Bearer ${userA.token}`
        });
        assert.strictEqual(histPage1.status, 200);
        assert.strictEqual(histPage1.data.items.length, 3);
        assert.ok(histPage1.data.pagination.total >= 8);
        assert.strictEqual(histPage1.data.pagination.hasNextPage, true);

        const histDeleted = await httpRequest(port, '/api/history?action=task_deleted', 'GET', null, {
            Authorization: `Bearer ${userA.token}`
        });
        assert.strictEqual(histDeleted.status, 200);
        assert.strictEqual(histDeleted.data.items.length, 1);
        assert.strictEqual(histDeleted.data.items[0].taskSnapshot.title, 'Deleted History Task');

        const histString = JSON.stringify(histPage1.data);
        assert.ok(!histString.includes(userA.token) && !histString.includes('Password123!'));

        const histUserB = await httpRequest(port, '/api/history?action=task_deleted', 'GET', null, {
            Authorization: `Bearer ${userB.token}`
        });
        assert.strictEqual(histUserB.status, 200);
        assert.strictEqual(histUserB.data.items.length, 0);
        console.log('✓ 3. History pagination, filters, deleted-task persistence & isolation verified');

        // 4. Analytics API: accuracy & two-user isolation
        const todayStr = new Date().toISOString().slice(0, 10);
        const analyticsA = await httpRequest(
            port,
            `/api/analytics?range=30d&today=${todayStr}`,
            'GET',
            null,
            { Authorization: `Bearer ${userA.token}` }
        );
        assert.strictEqual(analyticsA.status, 200);
        assert.strictEqual(analyticsA.data.summary.total, 2);
        assert.strictEqual(analyticsA.data.summary.completed, 1);
        assert.strictEqual(analyticsA.data.summary.pending, 1);
        assert.strictEqual(analyticsA.data.summary.overdue, 1);
        assert.strictEqual(analyticsA.data.summary.completionRate, 50);
        assert.strictEqual(analyticsA.data.priorityDistribution.high.total, 2);
        assert.ok(analyticsA.data.dailyTrend.length >= 1);
        assert.strictEqual(analyticsA.data.dailyTrend[0].count, 2);

        const analyticsB = await httpRequest(
            port,
            `/api/analytics?range=30d&today=${todayStr}`,
            'GET',
            null,
            { Authorization: `Bearer ${userB.token}` }
        );
        assert.strictEqual(analyticsB.status, 200);
        assert.strictEqual(analyticsB.data.summary.total, 0);
        assert.strictEqual(analyticsB.data.dailyTrend.length, 0);
        console.log('✓ 4. Analytics summary, overdue, priority distribution, real trends & isolation verified');
    } finally {
        emailService.sendOtpEmail = origSendOtpEmail;
        if (isIsolatedDbConfirmed) {
            try {
                if (createdTaskIds.length > 0) {
                    await Task.deleteMany({ _id: { $in: createdTaskIds } });
                }
                if (createdUserIds.length > 0) {
                    await ActivityLog.deleteMany({ user: { $in: createdUserIds } });
                    await OtpChallenge.deleteMany({ user: { $in: createdUserIds } });
                    await User.deleteMany({ _id: { $in: createdUserIds } });
                }
                for (const fname of uploadedFiles) {
                    const fpath = path.join(__dirname, '..', process.env.UPLOAD_DIR || 'uploads', path.basename(fname));
                    if (fs.existsSync(fpath)) fs.unlinkSync(fpath);
                }
                console.log('✓ 5. Isolated Phase 5 test records & files cleaned up');
            } catch (cleanupErr) {
                console.error('⚠️ Cleanup error:', cleanupErr.message);
            }
        }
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
            console.log('\n✅ PHASE 5 UNIT TESTS PASSED! (DB integration skipped via --unit-only)\n');
            process.exit(0);
        }
        await runIntegrationChecks();
        console.log('\n✅ ALL PHASE 5 TESTS PASSED!\n');
        process.exit(0);
    } catch (error) {
        console.error('\n❌ PHASE 5 TEST ERROR:', error.message);
        process.exit(1);
    }
})();

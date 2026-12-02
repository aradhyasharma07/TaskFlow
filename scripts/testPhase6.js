// ==============================================================================
// Phase 6: Focus Zone & Real-Time Notifications Test Suite
// File: scripts/testPhase6.js
//
// PURPOSE:
//   1. Unit checks:
//      - FocusSession & Notification schema validation & indexes
//      - authenticateSocket rejects missing, pending-OTP, legacy & invalid JWTs
//   2. Isolated DB integration checks (taskflow_test_verify, mocked email):
//      - Unauthenticated & pending-OTP requests rejected on /api/focus & /api/notifications
//      - Focus session validation, task ownership check, duplicate key (409) & stats
//      - ActivityLog records focus_completed without breaking task analytics
//      - Deadline & overdue reminder deduplication
//      - Notification CRUD, unread count & cross-user rejection (404)
//      - Socket.IO auth, private room event delivery & deactivation disconnect
//      - Safe cleanup of test-created records only
//
// HOW TO RUN:
//   node scripts/testPhase6.js
// ==============================================================================

require('dotenv').config();
process.env.OTP_HMAC_SECRET = process.env.OTP_HMAC_SECRET || 'test_only_otp_hmac_secret';

const assert = require('assert');
const http = require('http');
const path = require('path');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { io: ioClient } = require(path.join(__dirname, '..', 'frontend', 'node_modules', 'socket.io-client'));
const { connectDB, disconnectDB, getDatabaseStatus, sanitizeMongoUri } = require('../config/db');
const { generateToken, generateOtpSessionToken } = require('../middleware/auth');
const { authenticateSocket, initSocket, closeSocket, disconnectUserSockets } = require('../services/socketService');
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
                        resolve({ status: res.statusCode, data: JSON.parse(raw || '{}') });
                    } catch {
                        resolve({ status: res.statusCode, data: raw });
                    }
                });
            }
        );
        req.on('error', reject);
        if (payload) req.write(payload);
        req.end();
    });
}

function invokeSocketAuth(token) {
    return new Promise((resolve) => {
        const fakeSocket = {
            handshake: {
                auth: token ? { token } : {},
                headers: {}
            }
        };
        authenticateSocket(fakeSocket, (err) => {
            resolve({ err: err || null, user: fakeSocket.user || null });
        });
    });
}

async function runUnitChecks() {
    console.log('--- Part 1: Phase 6 Models & Socket Auth Unit Checks ---');
    const origSecret = process.env.JWT_SECRET;
    process.env.JWT_SECRET = origSecret || 'phase6_unit_test_secret';

    // 1. FocusSession schema validation
    const badDur = new FocusSession({
        user: new mongoose.Types.ObjectId(),
        mode: 'focus',
        durationMinutes: 0,
        clientSessionKey: 'k1',
        startedAt: new Date()
    });
    assert.ok(badDur.validateSync());

    const goodSession = new FocusSession({
        user: new mongoose.Types.ObjectId(),
        mode: 'focus',
        durationMinutes: 25,
        clientSessionKey: 'k2',
        startedAt: new Date()
    });
    assert.strictEqual(goodSession.validateSync(), undefined);

    // 2. Notification sparse unique dedupeKey index
    const notifIndexes = Notification.schema.indexes();
    const hasDedupeIdx = notifIndexes.some(
        ([keys, opts]) => keys.user === 1 && keys.dedupeKey === 1 && opts.unique === true && opts.sparse === true
    );
    assert.strictEqual(hasDedupeIdx, true, 'Notification must have sparse unique { user: 1, dedupeKey: 1 } index');

    // 3. Socket authentication guards
    assert.ok((await invokeSocketAuth(null)).err, 'Missing token must fail socket auth');

    const pendingTok = generateOtpSessionToken({ id: 'u1', email: 'a@b.com', challengeId: 'c1' });
    assert.ok((await invokeSocketAuth(pendingTok)).err, 'Pending-OTP token must fail socket auth');

    const legacyTok = jwt.sign({ id: 'u1', email: 'a@b.com' }, process.env.JWT_SECRET, { expiresIn: '1h' });
    assert.ok((await invokeSocketAuth(legacyTok)).err, 'Legacy token must fail socket auth');

    const validTok = generateToken({ id: 'u1', email: 'a@b.com', role: 'student' });
    const validRes = await invokeSocketAuth(validTok);
    assert.strictEqual(validRes.err, null);
    assert.strictEqual(validRes.user.id, 'u1');

    process.env.JWT_SECRET = origSecret;
    console.log('✓ 1. FocusSession/Notification schemas & Socket.IO auth guards passed');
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
    return { user: verify.data.user, token: verify.data.token, pendingToken: reg.data.otpSessionToken };
}

function connectSocket(port, token) {
    return new Promise((resolve, reject) => {
        const client = ioClient(`http://127.0.0.1:${port}`, {
            auth: { token },
            transports: ['websocket'],
            reconnection: false
        });
        client.once('socket:ready', () => resolve(client));
        client.once('connect_error', (err) => {
            client.disconnect();
            reject(err);
        });
    });
}

async function runIntegrationChecks() {
    console.log('\n--- Part 2: Isolated MongoDB Phase 6 Integration Checks ---');
    const testUri = buildIsolatedTestUri();
    console.log(`Target Test DB: ${sanitizeMongoUri(testUri)}`);

    let httpServer = null;
    let isIsolatedDbConfirmed = false;
    const createdUserIds = [];
    const createdTaskIds = [];
    const sentOtps = [];
    const openSockets = [];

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

        httpServer = http.createServer(app);
        initSocket(httpServer);
        await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
        const port = httpServer.address().port;
        authRateLimiter.reset();

        const userA = await registerAndVerifyUser(
            port,
            sentOtps,
            'Focus Student A',
            `phase6_a_${Date.now()}@example.com`,
            'Password123!'
        );
        const userB = await registerAndVerifyUser(
            port,
            sentOtps,
            'Focus Student B',
            `phase6_b_${Date.now()}@example.com`,
            'Password123!'
        );
        createdUserIds.push(userA.user.id, userB.user.id);

        // 1. Unauthenticated & pending-OTP rejected
        assert.strictEqual((await httpRequest(port, '/api/focus/stats', 'GET')).status, 401);
        assert.strictEqual((await httpRequest(port, '/api/notifications', 'GET')).status, 401);
        assert.strictEqual(
            (await httpRequest(port, '/api/focus/sessions', 'GET', null, {
                Authorization: `Bearer ${userA.pendingToken}`
            })).status,
            401
        );
        console.log('✓ 1. Unauthenticated & pending-OTP requests rejected (401)');

        // 2. Create User A & User B tasks; validate focus session & cross-user task link
        const taskA = await httpRequest(
            port,
            '/api/tasks',
            'POST',
            { title: 'Study Algorithms', priority: 'high', dueDate: '2020-01-10' },
            { Authorization: `Bearer ${userA.token}` }
        );
        const taskB = await httpRequest(
            port,
            '/api/tasks',
            'POST',
            { title: 'User B Task', priority: 'low' },
            { Authorization: `Bearer ${userB.token}` }
        );
        createdTaskIds.push(taskA.data._id, taskB.data._id);

        const badDur = await httpRequest(
            port,
            '/api/focus/sessions',
            'POST',
            { mode: 'focus', durationMinutes: 0, clientSessionKey: 'bad_dur_1' },
            { Authorization: `Bearer ${userA.token}` }
        );
        assert.strictEqual(badDur.status, 400);

        const crossTaskLink = await httpRequest(
            port,
            '/api/focus/sessions',
            'POST',
            { mode: 'focus', durationMinutes: 25, clientSessionKey: 'cross_task_1', taskId: taskB.data._id },
            { Authorization: `Bearer ${userA.token}` }
        );
        assert.strictEqual(crossTaskLink.status, 404);

        const sessionKey = `sess_${Date.now()}`;
        const createFocus = await httpRequest(
            port,
            '/api/focus/sessions',
            'POST',
            {
                mode: 'focus',
                durationMinutes: 25,
                clientSessionKey: sessionKey,
                taskId: taskA.data._id
            },
            { Authorization: `Bearer ${userA.token}` }
        );
        assert.strictEqual(createFocus.status, 201);

        // Duplicate prevention
        const dupFocus = await httpRequest(
            port,
            '/api/focus/sessions',
            'POST',
            {
                mode: 'focus',
                durationMinutes: 25,
                clientSessionKey: sessionKey
            },
            { Authorization: `Bearer ${userA.token}` }
        );
        assert.strictEqual(dupFocus.status, 409);

        const focusStatsA = await httpRequest(port, '/api/focus/stats', 'GET', null, {
            Authorization: `Bearer ${userA.token}`
        });
        assert.strictEqual(focusStatsA.status, 200);
        assert.strictEqual(focusStatsA.data.stats.todayMinutes, 25);
        assert.strictEqual(focusStatsA.data.stats.completedSessions, 1);

        const focusStatsB = await httpRequest(port, '/api/focus/stats', 'GET', null, {
            Authorization: `Bearer ${userB.token}`
        });
        assert.strictEqual(focusStatsB.data.stats.completedSessions, 0);

        const focusLogs = await ActivityLog.countDocuments({ user: userA.user.id, action: 'focus_completed' });
        assert.strictEqual(focusLogs, 1);
        console.log('✓ 2. Focus validation, duplicate prevention (409), isolation & activity log passed');

        // 3. Notifications, deadline deduplication & cross-user isolation
        const notifRes1 = await httpRequest(port, '/api/notifications?today=2026-12-01', 'GET', null, {
            Authorization: `Bearer ${userA.token}`
        });
        assert.strictEqual(notifRes1.status, 200);
        // Should contain 1 focus_completed + 1 task_overdue
        assert.strictEqual(notifRes1.data.items.length, 2);
        assert.strictEqual(notifRes1.data.unreadCount, 2);

        // Second call must NOT duplicate overdue notification
        const notifRes2 = await httpRequest(port, '/api/notifications?today=2026-12-01', 'GET', null, {
            Authorization: `Bearer ${userA.token}`
        });
        assert.strictEqual(notifRes2.data.items.length, 2);

        const targetNotifId = notifRes1.data.items[0]._id;
        const crossRead = await httpRequest(port, `/api/notifications/${targetNotifId}/read`, 'PATCH', null, {
            Authorization: `Bearer ${userB.token}`
        });
        assert.strictEqual(crossRead.status, 404);

        const markRead = await httpRequest(port, `/api/notifications/${targetNotifId}/read`, 'PATCH', null, {
            Authorization: `Bearer ${userA.token}`
        });
        assert.strictEqual(markRead.status, 200);
        assert.strictEqual(markRead.data.unreadCount, 1);
        console.log('✓ 3. Deadline deduplication, notification CRUD & cross-user rejection passed');

        // 4. Socket.IO auth, private room event delivery & deactivation disconnect
        await assert.rejects(() => connectSocket(port, userA.pendingToken));
        const sockA = await connectSocket(port, userA.token);
        const sockB = await connectSocket(port, userB.token);
        openSockets.push(sockA, sockB);

        let userBReceived = 0;
        sockB.on('notification:new', () => {
            userBReceived += 1;
        });

        const sockAEventPromise = new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(new Error('Timed out waiting for User A socket notification')), 4000);
            sockA.once('notification:new', (payload) => {
                clearTimeout(timer);
                resolve(payload);
            });
        });

        await httpRequest(
            port,
            '/api/focus/sessions',
            'POST',
            { mode: 'short_break', durationMinutes: 5, clientSessionKey: `rt_${Date.now()}` },
            { Authorization: `Bearer ${userA.token}` }
        );

        const receivedPayload = await sockAEventPromise;
        assert.strictEqual(receivedPayload.notification.type, 'focus_completed');
        assert.strictEqual(userBReceived, 0, 'User B must NOT receive User A private notifications');

        // Disconnect on deactivation
        const disconnectPromise = new Promise((resolve) => sockA.once('disconnect', resolve));
        await User.updateOne({ _id: userA.user.id }, { $set: { isActive: false } });
        await disconnectUserSockets(userA.user.id);
        await disconnectPromise;
        await assert.rejects(() => connectSocket(port, userA.token));
        console.log('✓ 4. Socket.IO auth, private room delivery & deactivation disconnect passed');
    } finally {
        emailService.sendOtpEmail = origSendOtpEmail;
        emailService.sendWelcomeEmail = origSendWelcomeEmail;
        for (const s of openSockets) {
            try {
                s.disconnect();
            } catch {
                // Ignore
            }
        }
        closeSocket();
        if (isIsolatedDbConfirmed) {
            try {
                if (createdTaskIds.length > 0) {
                    await Task.deleteMany({ _id: { $in: createdTaskIds } });
                }
                if (createdUserIds.length > 0) {
                    await Notification.deleteMany({ user: { $in: createdUserIds } });
                    await FocusSession.deleteMany({ user: { $in: createdUserIds } });
                    await ActivityLog.deleteMany({ user: { $in: createdUserIds } });
                    await OtpChallenge.deleteMany({ user: { $in: createdUserIds } });
                    await User.deleteMany({ _id: { $in: createdUserIds } });
                }
                console.log('✓ 5. Isolated Phase 6 test records cleaned up');
            } catch (cleanupErr) {
                console.error('⚠️ Cleanup error:', cleanupErr.message);
            }
        }
        if (httpServer) {
            try {
                await new Promise((resolve) => httpServer.close(resolve));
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
    if (process.argv.includes('--unit-only')) {
        process.env.NODE_ENV = 'test';
        process.env.ALLOW_STATELESS_JWT_IN_UNIT_TEST = '1';
    }
    try {
        await runUnitChecks();
        if (process.argv.includes('--unit-only')) {
            console.log('\n✅ PHASE 6 UNIT TESTS PASSED! (DB integration skipped via --unit-only)\n');
            process.exit(0);
        }
        await runIntegrationChecks();
        console.log('\n✅ ALL PHASE 6 TESTS PASSED!\n');
        process.exit(0);
    } catch (error) {
        console.error('\n❌ PHASE 6 TEST ERROR:', error.message);
        process.exit(1);
    }
})();

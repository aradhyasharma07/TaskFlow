// ==============================================================================
// Phase 3: User-Specific Task Isolation & Attachment Security Test Suite
// File: scripts/testTaskIsolation.js
//
// PURPOSE:
//   1. Unit checks:
//      - verifyToken rejects unauthenticated, pending-OTP, and legacy tokens
//      - server.js does not expose /uploads publicly
//   2. Isolated DB integration checks (taskflow_test_verify):
//      - Unauthenticated & pending-OTP requests rejected (401)
//      - Two separate users (User A, User B) + ownerless legacy task
//      - Server assigns ownership exclusively from req.user.id (ignores body.user)
//      - User A & User B task list + /api/tasks/stats isolation
//      - Cross-user GET, PUT, DELETE, upload, attachment download rejected (404)
//      - Public /uploads/:file bypass returns 404; authenticated download returns 200
//      - Cleans up ONLY test-created DB records and test-uploaded files
//
// HOW TO RUN:
//   node scripts/testTaskIsolation.js
// ==============================================================================

require('dotenv').config();
process.env.OTP_HMAC_SECRET = process.env.OTP_HMAC_SECRET || 'test_only_otp_hmac_secret';

const assert = require('assert');
const http = require('http');
const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');
const { connectDB, disconnectDB, getDatabaseStatus, sanitizeMongoUri } = require('../config/db');
const { generateOtpSessionToken, verifyToken } = require('../middleware/auth');
const emailService = require('../services/emailService');
const User = require('../models/User');
const Task = require('../models/Task');
const OtpChallenge = require('../models/OtpChallenge');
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
    console.log('--- Part 1: Task Isolation & Attachment Security Unit Checks ---');
    const origSecret = process.env.JWT_SECRET;
    process.env.JWT_SECRET = origSecret || 'phase3_unit_test_secret';

    const unauth = await invokeMiddleware(verifyToken);
    assert.strictEqual(unauth.status, 401);

    const pendingToken = generateOtpSessionToken({ id: 'u1', email: 'a@b.com', challengeId: 'c1' });
    const pendingRes = await invokeMiddleware(verifyToken, {
        headers: { authorization: `Bearer ${pendingToken}` }
    });
    assert.strictEqual(pendingRes.status, 401);

    const legacyToken = jwt.sign({ id: 'u1', email: 'a@b.com' }, process.env.JWT_SECRET, { expiresIn: '1h' });
    const legacyRes = await invokeMiddleware(verifyToken, {
        headers: { authorization: `Bearer ${legacyToken}` }
    });
    assert.strictEqual(legacyRes.status, 401);

    const serverSource = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
    assert.ok(!serverSource.includes("app.use('/uploads'"), 'Public /uploads static route must be removed');
    assert.ok(!serverSource.includes('express.static(__dirname)'), 'Unrestricted project-root static serving must be removed');
    console.log('✓ 1. Auth guards & removal of unrestricted static /uploads verified');

    process.env.JWT_SECRET = origSecret;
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
    return {
        user: verify.data.user,
        token: verify.data.token,
        pendingToken: reg.data.otpSessionToken
    };
}

async function runIntegrationChecks() {
    console.log('\n--- Part 2: Isolated MongoDB Task Isolation Integration Checks ---');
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

        server = await new Promise((resolve) => {
            const s = app.listen(0, '127.0.0.1', () => resolve(s));
        });
        const port = server.address().port;
        authRateLimiter.reset();

        const userA = await registerAndVerifyUser(
            port,
            sentOtps,
            'Student A',
            `isolation_a_${Date.now()}@example.com`,
            'Password123!'
        );
        const userB = await registerAndVerifyUser(
            port,
            sentOtps,
            'Student B',
            `isolation_b_${Date.now()}@example.com`,
            'Password123!'
        );
        createdUserIds.push(userA.user.id, userB.user.id);

        // Create an ownerless legacy task in isolated DB to verify it stays isolated
        const legacyTask = await Task.create({
            id: Date.now() + 999,
            title: '[TEST_ISOLATION] Ownerless Legacy Task',
            user: null
        });
        createdTaskIds.push(legacyTask._id);

        // 1. Unauthenticated & pending-OTP requests rejected
        const unauthGet = await httpRequest(port, '/api/tasks', 'GET');
        assert.strictEqual(unauthGet.status, 401);
        const unauthPost = await httpRequest(port, '/api/tasks', 'POST', { title: 'Unauth Task' });
        assert.strictEqual(unauthPost.status, 401);
        const unauthStats = await httpRequest(port, '/api/tasks/stats', 'GET');
        assert.strictEqual(unauthStats.status, 401);

        const pendingGet = await httpRequest(port, '/api/tasks', 'GET', null, {
            Authorization: `Bearer ${userA.pendingToken}`
        });
        assert.strictEqual(pendingGet.status, 401);
        console.log('✓ 1. Unauthenticated & pending-OTP task requests rejected (401)');

        // 2. User A creates task (spoofed body.user must be ignored)
        const createA = await httpRequest(
            port,
            '/api/tasks',
            'POST',
            { title: 'User A Private Task', priority: 'high', user: userB.user.id },
            { Authorization: `Bearer ${userA.token}` }
        );
        assert.strictEqual(createA.status, 201);
        assert.strictEqual(String(createA.data.user), String(userA.user.id), 'Ownership must come from req.user.id');
        createdTaskIds.push(createA.data._id);
        const taskANumericId = createA.data.id;
        const taskAMongoId = createA.data._id;
        console.log('✓ 2. Task created with server-verified ownership (spoofed user ignored)');

        // 3. List & stats isolation (User A sees 1, User B sees 0, legacy task excluded)
        const listA = await httpRequest(port, '/api/tasks', 'GET', null, {
            Authorization: `Bearer ${userA.token}`
        });
        assert.strictEqual(listA.status, 200);
        assert.strictEqual(listA.data.length, 1);
        assert.strictEqual(listA.data[0].title, 'User A Private Task');

        const listB = await httpRequest(port, '/api/tasks', 'GET', null, {
            Authorization: `Bearer ${userB.token}`
        });
        assert.strictEqual(listB.status, 200);
        assert.strictEqual(listB.data.length, 0);

        const statsA = await httpRequest(port, '/api/tasks/stats', 'GET', null, {
            Authorization: `Bearer ${userA.token}`
        });
        assert.strictEqual(statsA.status, 200);
        assert.strictEqual(statsA.data.stats.total, 1);

        const statsB = await httpRequest(port, '/api/tasks/stats', 'GET', null, {
            Authorization: `Bearer ${userB.token}`
        });
        assert.strictEqual(statsB.status, 200);
        assert.strictEqual(statsB.data.stats.total, 0);
        console.log('✓ 3. Task list, stats, and ownerless legacy task isolation verified');

        // 4. Cross-user CRUD attempts by User B (both numeric id and Mongo _id) -> 404
        for (const idRef of [taskANumericId, taskAMongoId, legacyTask.id]) {
            const getCross = await httpRequest(port, `/api/tasks/${idRef}`, 'GET', null, {
                Authorization: `Bearer ${userB.token}`
            });
            assert.strictEqual(getCross.status, 404);

            const putCross = await httpRequest(
                port,
                `/api/tasks/${idRef}`,
                'PUT',
                { title: 'Hacked Title' },
                { Authorization: `Bearer ${userB.token}` }
            );
            assert.strictEqual(putCross.status, 404);

            const delCross = await httpRequest(port, `/api/tasks/${idRef}`, 'DELETE', null, {
                Authorization: `Bearer ${userB.token}`
            });
            assert.strictEqual(delCross.status, 404);
        }
        console.log('✓ 4. Cross-user & legacy-task GET/PUT/DELETE blocked (404)');

        // 5. Attachment upload & authorization
        const boundary = '----TaskFlowPhase3Boundary12345';
        const uploadPayload = createMultipart('attachment', 'private_notes.txt', 'Secret User A Notes', boundary);

        // Cross-user upload rejected BEFORE saving
        const crossUpload = await httpRequest(
            port,
            `/api/tasks/${taskANumericId}/upload`,
            'POST',
            uploadPayload,
            {
                Authorization: `Bearer ${userB.token}`,
                'Content-Type': `multipart/form-data; boundary=${boundary}`
            },
            true
        );
        assert.strictEqual(crossUpload.status, 404);

        // Owner upload succeeds
        const ownerUpload = await httpRequest(
            port,
            `/api/tasks/${taskANumericId}/upload`,
            'POST',
            uploadPayload,
            {
                Authorization: `Bearer ${userA.token}`,
                'Content-Type': `multipart/form-data; boundary=${boundary}`
            },
            true
        );
        assert.strictEqual(ownerUpload.status, 200);
        const savedFilename = ownerUpload.data.file;
        uploadedFiles.push(savedFilename);

        // Public /uploads/:file and private project files must NOT be exposed (404)
        for (const privatePath of [
            `/uploads/${savedFilename}`,
            '/.env',
            '/server.js',
            '/config/db.js',
            '/data/tasks.json',
            '/package.json'
        ]) {
            const blockedRes = await httpRequest(port, privatePath, 'GET');
            assert.strictEqual(blockedRes.status, 404, `Expected 404 for private path ${privatePath}, got ${blockedRes.status}`);
        }

        // Allowed public frontend assets & academic demo remain reachable
        for (const publicPath of ['/', '/style.css', '/script.js', '/demo-advanced-js.html']) {
            const okRes = await httpRequest(port, publicPath, 'GET');
            assert.strictEqual(okRes.status, 200, `Expected 200 for public path ${publicPath}, got ${okRes.status}`);
        }

        // Unauthenticated & cross-user attachment download rejected
        const unauthDl = await httpRequest(port, `/api/tasks/${taskANumericId}/attachment`, 'GET');
        assert.strictEqual(unauthDl.status, 401);

        const crossDl = await httpRequest(port, `/api/tasks/${taskANumericId}/attachment`, 'GET', null, {
            Authorization: `Bearer ${userB.token}`
        });
        assert.strictEqual(crossDl.status, 404);

        // Owner attachment download succeeds
        const ownerDl = await httpRequest(port, `/api/tasks/${taskANumericId}/attachment`, 'GET', null, {
            Authorization: `Bearer ${userA.token}`
        });
        assert.strictEqual(ownerDl.status, 200);
        assert.ok(ownerDl.raw.includes('Secret User A Notes'));
        console.log('✓ 5. Attachment upload & download isolation verified (public /uploads removed)');

        // 6. Persistence check
        const persisted = await Task.findById(taskAMongoId);
        assert.ok(persisted && persisted.attachment === savedFilename);
        console.log('✓ 6. Task & attachment persistence verified');
    } finally {
        emailService.sendOtpEmail = origSendOtpEmail;
        if (isIsolatedDbConfirmed) {
            try {
                if (createdTaskIds.length > 0) {
                    await Task.deleteMany({ _id: { $in: createdTaskIds } });
                }
                if (createdUserIds.length > 0) {
                    await OtpChallenge.deleteMany({ user: { $in: createdUserIds } });
                    await User.deleteMany({ _id: { $in: createdUserIds } });
                }
                for (const fname of uploadedFiles) {
                    const fpath = path.join(__dirname, '..', process.env.UPLOAD_DIR || 'uploads', path.basename(fname));
                    if (fs.existsSync(fpath)) fs.unlinkSync(fpath);
                }
                console.log('✓ 7. Isolated test tasks, users, challenges & files cleaned up');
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
    if (process.argv.includes('--unit-only')) {
        process.env.NODE_ENV = 'test';
        process.env.ALLOW_STATELESS_JWT_IN_UNIT_TEST = '1';
    }
    try {
        await runUnitChecks();
        if (process.argv.includes('--unit-only')) {
            console.log('\n✅ PHASE 3 TASK ISOLATION UNIT TESTS PASSED! (DB integration skipped via --unit-only)\n');
            process.exit(0);
        }
        await runIntegrationChecks();
        console.log('\n✅ ALL PHASE 3 TASK ISOLATION TESTS PASSED!\n');
        process.exit(0);
    } catch (error) {
        console.error('\n❌ PHASE 3 TASK ISOLATION TEST ERROR:', error.message);
        process.exit(1);
    }
})();

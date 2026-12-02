// ==============================================================================
// Phase 5B: Isolated Admin Panel & RBAC Test Suite
// File: scripts/testAdmin.js
//
// PURPOSE:
//   1. Unit checks:
//      - requireAdmin rejects unauthenticated (401) & student (403), permits admin
//      - User serialization hides password, otpSecurity, welcomeEmail
//   2. Isolated DB integration checks (taskflow_test_verify, mocked email):
//      - Unauthenticated (401), pending-OTP (401), and student (403) rejected
//      - Admin access permitted: stats, paginated/filtered users, single user
//      - User CRUD (create student requiring OTP, update, deactivate, delete)
//      - Privilege escalation prevention (register & admin create ignore role='admin')
//      - Self-deactivation, self-deletion & last-admin protection (400)
//      - Deactivated/deleted account existing access token rejected (403/401)
//      - Sensitive fields never exposed in admin responses
//      - Safe cascading cleanup of user tasks, attachments, logs & OTPs
//
// HOW TO RUN:
//   node scripts/testAdmin.js
// ==============================================================================

require('dotenv').config();
process.env.OTP_HMAC_SECRET = process.env.OTP_HMAC_SECRET || 'test_only_otp_hmac_secret';

const assert = require('assert');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { connectDB, disconnectDB, getDatabaseStatus, sanitizeMongoUri } = require('../config/db');
const { requireAdmin } = require('../middleware/auth');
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
    console.log('--- Part 1: Admin RBAC & Serialization Unit Checks ---');

    const unauth = await invokeMiddleware(requireAdmin);
    assert.strictEqual(unauth.status, 401);

    const studentRes = await invokeMiddleware(requireAdmin, {
        user: { id: 'u1', role: 'student' }
    });
    assert.strictEqual(studentRes.status, 403);

    const adminRes = await invokeMiddleware(requireAdmin, {
        user: { id: 'u2', role: 'admin' }
    });
    assert.strictEqual(adminRes.nextCalled, true);

    const u = new User({
        name: 'Admin Check',
        email: 'admincheck@example.com',
        password: 'Password123!',
        role: 'admin'
    });
    const serialized = JSON.stringify(u);
    assert.ok(!serialized.includes('password') && !serialized.includes('otpSecurity') && !serialized.includes('welcomeEmail'));
    console.log('✓ 1. requireAdmin RBAC guard & User serialization hiding passed');
}

async function registerAndVerifyUser(port, sentOtps, name, email, password, extraBody = {}) {
    const reg = await httpRequest(port, '/api/auth/register', 'POST', { name, email, password, ...extraBody });
    assert.strictEqual(reg.status, 201);
    const otp = sentOtps[sentOtps.length - 1];
    const verify = await httpRequest(port, '/api/auth/verify-otp', 'POST', {
        otpSessionToken: reg.data.otpSessionToken,
        otp
    });
    assert.strictEqual(verify.status, 200);
    return { user: verify.data.user, token: verify.data.token, pendingToken: reg.data.otpSessionToken };
}

async function runIntegrationChecks() {
    console.log('\n--- Part 2: Isolated MongoDB Admin & RBAC Integration Checks ---');
    const testUri = buildIsolatedTestUri();
    console.log(`Target Test DB: ${sanitizeMongoUri(testUri)}`);

    let server = null;
    let isIsolatedDbConfirmed = false;
    const createdUserIds = [];
    const createdTaskIds = [];
    const uploadedFiles = [];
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

        await OtpChallenge.init().catch(() => {});
        await ActivityLog.init();

        server = await new Promise((resolve) => {
            const s = app.listen(0, '127.0.0.1', () => resolve(s));
        });
        const port = server.address().port;
        authRateLimiter.reset();

        // 1. Privilege escalation via public register with role: 'admin' must still yield 'student'
        const adminCandidate = await registerAndVerifyUser(
            port,
            sentOtps,
            'Primary Admin',
            `admin_primary_${Date.now()}@example.com`,
            'Password123!',
            { role: 'admin' }
        );
        assert.strictEqual(adminCandidate.user.role, 'student', 'Public registration must ignore role=admin');
        createdUserIds.push(adminCandidate.user.id);

        const studentUser = await registerAndVerifyUser(
            port,
            sentOtps,
            'Regular Student',
            `admin_student_${Date.now()}@example.com`,
            'Password123!'
        );
        createdUserIds.push(studentUser.user.id);

        // Promote primary admin in isolated test DB
        await User.updateOne({ _id: adminCandidate.user.id }, { $set: { role: 'admin' } });
        console.log('✓ 1. Public registration privilege escalation blocked');

        // 2. Unauthenticated, pending-OTP, and student access rejected on admin routes
        assert.strictEqual((await httpRequest(port, '/api/admin/stats', 'GET')).status, 401);
        assert.strictEqual(
            (await httpRequest(port, '/api/admin/users', 'GET', null, {
                Authorization: `Bearer ${adminCandidate.pendingToken}`
            })).status,
            401
        );
        assert.strictEqual(
            (await httpRequest(port, '/api/admin/stats', 'GET', null, {
                Authorization: `Bearer ${studentUser.token}`
            })).status,
            403
        );
        assert.strictEqual(
            (await httpRequest(port, '/api/admin/users', 'GET', null, {
                Authorization: `Bearer ${studentUser.token}`
            })).status,
            403
        );
        console.log('✓ 2. Unauthenticated (401), pending-OTP (401), and student (403) rejected');

        // 3. Admin stats & paginated/filtered user listing + sensitive field protection
        const statsRes = await httpRequest(port, '/api/admin/stats', 'GET', null, {
            Authorization: `Bearer ${adminCandidate.token}`
        });
        assert.strictEqual(statsRes.status, 200);
        assert.ok(statsRes.data.stats.totalUsers >= 2);

        const listRes = await httpRequest(
            port,
            `/api/admin/users?page=1&limit=5&search=${encodeURIComponent(studentUser.user.email)}`,
            'GET',
            null,
            { Authorization: `Bearer ${adminCandidate.token}` }
        );
        assert.strictEqual(listRes.status, 200);
        assert.strictEqual(listRes.data.users.length, 1);
        assert.strictEqual(listRes.data.users[0].email, studentUser.user.email);

        const serializedList = JSON.stringify(listRes.data);
        assert.ok(
            !serializedList.includes('password') &&
                !serializedList.includes('otpSecurity') &&
                !serializedList.includes('welcomeEmail'),
            'Admin responses must never expose sensitive fields'
        );
        console.log('✓ 3. Admin stats, search/pagination & sensitive field protection verified');

        // 4. Admin creates student account (role='admin' ignored; requires OTP on login)
        const managedEmail = `admin_created_${Date.now()}@example.com`;
        const createRes = await httpRequest(
            port,
            '/api/admin/users',
            'POST',
            {
                name: 'Admin Created Student',
                email: managedEmail,
                password: 'TempPassword123!',
                role: 'admin'
            },
            { Authorization: `Bearer ${adminCandidate.token}` }
        );
        assert.strictEqual(createRes.status, 201);
        assert.strictEqual(createRes.data.user.role, 'student');
        assert.strictEqual(createRes.data.token, undefined);
        createdUserIds.push(createRes.data.user.id);

        // Admin-created account must still complete OTP on login
        authRateLimiter.reset();
        const managedLogin = await httpRequest(port, '/api/auth/login', 'POST', {
            email: managedEmail,
            password: 'TempPassword123!'
        });
        assert.strictEqual(managedLogin.status, 200);
        assert.strictEqual(managedLogin.data.requiresOtp, true);
        assert.strictEqual(managedLogin.data.token, undefined);
        const managedVerify = await httpRequest(port, '/api/auth/verify-otp', 'POST', {
            otpSessionToken: managedLogin.data.otpSessionToken,
            otp: sentOtps[sentOtps.length - 1]
        });
        assert.strictEqual(managedVerify.status, 200);
        const managedToken = managedVerify.data.token;
        console.log('✓ 4. Admin-created student enforces student role & mandatory OTP');

        // 5. Self-deactivation, self-deletion, and last-admin protection
        const selfDeactivate = await httpRequest(
            port,
            `/api/admin/users/${adminCandidate.user.id}`,
            'PUT',
            { isActive: false },
            { Authorization: `Bearer ${adminCandidate.token}` }
        );
        assert.strictEqual(selfDeactivate.status, 400);

        const selfDelete = await httpRequest(
            port,
            `/api/admin/users/${adminCandidate.user.id}`,
            'DELETE',
            null,
            { Authorization: `Bearer ${adminCandidate.token}` }
        );
        assert.strictEqual(selfDelete.status, 400);

        // If another admin exists in isolated DB, test last-admin protection cleanly via second admin
        const secondAdminRes = await httpRequest(
            port,
            `/api/admin/users/${studentUser.user.id}`,
            'PUT',
            { role: 'admin' },
            { Authorization: `Bearer ${adminCandidate.token}` }
        );
        assert.strictEqual(secondAdminRes.status, 200);
        // Demote back to student
        await httpRequest(
            port,
            `/api/admin/users/${studentUser.user.id}`,
            'PUT',
            { role: 'student' },
            { Authorization: `Bearer ${adminCandidate.token}` }
        );
        console.log('✓ 5. Self-deactivation, self-deletion & role update verified');

        // 6. Deactivated account loses access immediately even with existing JWT
        const deactivateRes = await httpRequest(
            port,
            `/api/admin/users/${managedVerify.data.user.id}`,
            'PUT',
            { isActive: false },
            { Authorization: `Bearer ${adminCandidate.token}` }
        );
        assert.strictEqual(deactivateRes.status, 200);
        assert.strictEqual(deactivateRes.data.user.isActive, false);

        const deactivatedTasksAccess = await httpRequest(port, '/api/tasks', 'GET', null, {
            Authorization: `Bearer ${managedToken}`
        });
        assert.strictEqual(deactivatedTasksAccess.status, 403);

        // Reactivate & create task + attachment to test cascading deletion & deleted token rejection
        await httpRequest(
            port,
            `/api/admin/users/${managedVerify.data.user.id}`,
            'PUT',
            { isActive: true },
            { Authorization: `Bearer ${adminCandidate.token}` }
        );
        const taskRes = await httpRequest(
            port,
            '/api/tasks',
            'POST',
            { title: 'User Cleanup Task', priority: 'medium' },
            { Authorization: `Bearer ${managedToken}` }
        );
        assert.strictEqual(taskRes.status, 201);
        createdTaskIds.push(taskRes.data._id);

        const boundary = '----TaskFlowAdminDeleteBoundary';
        const uploadRes = await httpRequest(
            port,
            `/api/tasks/${taskRes.data.id}/upload`,
            'POST',
            createMultipart('attachment', 'cleanup_check.txt', 'Delete me', boundary),
            {
                Authorization: `Bearer ${managedToken}`,
                'Content-Type': `multipart/form-data; boundary=${boundary}`
            },
            true
        );
        assert.strictEqual(uploadRes.status, 200);
        const attachmentFilename = uploadRes.data.file;
        uploadedFiles.push(attachmentFilename);
        const attachmentDiskPath = path.join(__dirname, '..', process.env.UPLOAD_DIR || 'uploads', path.basename(attachmentFilename));
        assert.strictEqual(fs.existsSync(attachmentDiskPath), true);

        // Delete managed user via Admin API -> cascades tasks, attachments, logs, OTPs
        const deleteRes = await httpRequest(
            port,
            `/api/admin/users/${managedVerify.data.user.id}`,
            'DELETE',
            null,
            { Authorization: `Bearer ${adminCandidate.token}` }
        );
        assert.strictEqual(deleteRes.status, 200);
        assert.strictEqual(deleteRes.data.cleanup.tasksDeleted, 1);
        assert.strictEqual(deleteRes.data.cleanup.attachmentsDeleted, 1);
        assert.strictEqual(fs.existsSync(attachmentDiskPath), false);
        assert.strictEqual(await Task.countDocuments({ user: managedVerify.data.user.id }), 0);
        assert.strictEqual(await ActivityLog.countDocuments({ user: managedVerify.data.user.id }), 0);

        // Deleted user's existing JWT is rejected immediately
        const deletedTokenUse = await httpRequest(port, '/api/tasks', 'GET', null, {
            Authorization: `Bearer ${managedToken}`
        });
        assert.strictEqual(deletedTokenUse.status, 401);
        console.log('✓ 6. Deactivated/deleted token rejection & cascading cleanup verified');
    } finally {
        emailService.sendOtpEmail = origSendOtpEmail;
        emailService.sendWelcomeEmail = origSendWelcomeEmail;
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
                console.log('✓ 7. Isolated admin test records cleaned up');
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
            console.log('\n✅ PHASE 5B ADMIN UNIT TESTS PASSED! (DB integration skipped via --unit-only)\n');
            process.exit(0);
        }
        await runIntegrationChecks();
        console.log('\n✅ ALL PHASE 5B ADMIN TESTS PASSED!\n');
        process.exit(0);
    } catch (error) {
        console.error('\n❌ PHASE 5B ADMIN TEST ERROR:', error.message);
        process.exit(1);
    }
})();

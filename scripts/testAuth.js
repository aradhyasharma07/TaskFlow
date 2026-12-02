// ==============================================================================
// Phase 2A: Focused Authentication Test Suite (Isolated Test Database)
// File: scripts/testAuth.js
//
// PURPOSE:
//   1. Verifies auth validation, JWT generation/expiration/invalid handling,
//      rate limiting (429), and password-hash stripping in User serialization.
//   2. Verifies end-to-end /api/auth/register, /api/auth/login, and /api/auth/me
//      against an isolated test database (`taskflow_test_verify`).
//
// HOW TO RUN:
//   node scripts/testAuth.js
// ==============================================================================

require('dotenv').config();
process.env.OTP_HMAC_SECRET = process.env.OTP_HMAC_SECRET || 'test_only_otp_hmac_secret';
const assert = require('assert');
const http = require('http');
const { connectDB, disconnectDB, getDatabaseStatus, sanitizeMongoUri } = require('../config/db');
const { generateToken, verifyToken } = require('../middleware/auth');
const { validateRegisterInput, validateLoginInput } = require('../middleware/validate');
const { createRateLimiter } = require('../middleware/rateLimiter');
const User = require('../models/User');
const OtpChallenge = require('../models/OtpChallenge');
const emailService = require('../services/emailService');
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
        const headers = {};
        let statusCode = 200;
        const res = {
            statusCode: 200,
            setHeader(k, v) { headers[k.toLowerCase()] = v; },
            status(code) { statusCode = code; this.statusCode = code; return this; },
            json(payload) { resolve({ nextCalled: false, status: statusCode, headers, body: payload }); }
        };
        mw(req, res, (err) => resolve({ nextCalled: true, err, req, status: statusCode, headers }));
    });
}

function httpRequest(port, path, method, body = null, headers = {}) {
    return new Promise((resolve, reject) => {
        const payload = body ? JSON.stringify(body) : null;
        const req = http.request(
            {
                hostname: '127.0.0.1',
                port,
                path,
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
                        resolve({ status: res.statusCode, headers: res.headers, data: JSON.parse(raw || '{}') });
                    } catch {
                        resolve({ status: res.statusCode, headers: res.headers, data: raw });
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
    console.log('--- Part 1: Auth Middleware & Schema Unit Checks ---');

    // 1. Validation checks
    const badEmail = await invokeMiddleware(validateRegisterInput, {
        body: { name: 'Alice', email: 'not-an-email', password: 'password123' }
    });
    assert.strictEqual(badEmail.status, 400);

    const shortPass = await invokeMiddleware(validateRegisterInput, {
        body: { name: 'Alice', email: 'alice@example.com', password: '123' }
    });
    assert.strictEqual(shortPass.status, 400);

    const badName = await invokeMiddleware(validateRegisterInput, {
        body: { name: 'A', email: 'alice@example.com', password: 'password123' }
    });
    assert.strictEqual(badName.status, 400);

    const validLogin = await invokeMiddleware(validateLoginInput, {
        body: { email: '  ALICE@Example.COM ', password: 'password123' }
    });
    assert.strictEqual(validLogin.nextCalled, true);
    assert.strictEqual(validLogin.req.body.email, 'alice@example.com');
    console.log('✓ 1. Input validation & email normalization passed');

    // 2. JWT verification: missing, invalid, expired, valid
    const origSecret = process.env.JWT_SECRET;
    process.env.JWT_SECRET = origSecret || 'phase2a_unit_test_secret';

    const missingTok = await invokeMiddleware(verifyToken);
    assert.strictEqual(missingTok.status, 401);
    assert.strictEqual(missingTok.body.code, 'TOKEN_MISSING');

    const invalidTok = await invokeMiddleware(verifyToken, {
        headers: { authorization: 'Bearer invalid.jwt.token' }
    });
    assert.strictEqual(invalidTok.status, 401);
    assert.strictEqual(invalidTok.body.code, 'TOKEN_INVALID');

    const expiredJwt = generateToken({ id: 'u1', email: 'a@b.com' }, '-10s');
    const expiredTok = await invokeMiddleware(verifyToken, {
        headers: { authorization: `Bearer ${expiredJwt}` }
    });
    assert.strictEqual(expiredTok.status, 401);
    assert.strictEqual(expiredTok.body.code, 'TOKEN_EXPIRED');

    const validJwt = generateToken({ id: 'u1', email: 'a@b.com', role: 'student' }, '1h');
    const validTok = await invokeMiddleware(verifyToken, {
        headers: { authorization: `Bearer ${validJwt}` }
    });
    assert.strictEqual(validTok.nextCalled, true);
    assert.strictEqual(validTok.req.user.email, 'a@b.com');
    console.log('✓ 2. JWT missing, invalid, expired, and valid token handling passed');

    // 3. Rate limiter check
    const limiter = createRateLimiter({ windowMs: 60000, maxRequests: 2 });
    const r1 = await invokeMiddleware(limiter);
    const r2 = await invokeMiddleware(limiter);
    const r3 = await invokeMiddleware(limiter);
    assert.strictEqual(r1.nextCalled, true);
    assert.strictEqual(r2.nextCalled, true);
    assert.strictEqual(r3.status, 429);
    assert.ok(r3.headers['retry-after']);
    console.log('✓ 3. Rate limiter (429 + Retry-After) passed');

    // 4. User.toJSON strips password hash
    const u = new User({ name: 'Test User', email: 'strip@example.com', password: 'hashed_or_plain_value' });
    const serialized = JSON.stringify(u);
    assert.ok(!serialized.includes('password'), 'User JSON serialization must never include password');
    console.log('✓ 4. User model toJSON password-stripping passed');

    process.env.JWT_SECRET = origSecret;
}

async function runIntegrationChecks() {
    console.log('\n--- Part 2: Isolated MongoDB Auth Integration Checks ---');
    const testUri = buildIsolatedTestUri();
    console.log(`Target Test DB: ${sanitizeMongoUri(testUri)}`);

    let server = null;
    let isIsolatedDbConfirmed = false;
    const createdEmails = [];
    const sentOtps = [];
    const origSendOtpEmail = emailService.sendOtpEmail;
    emailService.sendOtpEmail = async (opts) => {
        sentOtps.push(opts.otp);
    };

    try {
        await connectDB(testUri);
        const dbStatus = getDatabaseStatus();
        assert.strictEqual(dbStatus.connected, true, 'Expected database to be connected');
        assert.strictEqual(
            dbStatus.databaseName,
            'taskflow_test_verify',
            `Refusing to run against non-isolated database: ${dbStatus.databaseName}`
        );
        isIsolatedDbConfirmed = true;
        console.log(`✓ Confirmed isolated test database: ${dbStatus.databaseName}`);
        await OtpChallenge.init();

        server = await new Promise((resolve) => {
            const s = app.listen(0, '127.0.0.1', () => resolve(s));
        });
        const port = server.address().port;
        authRateLimiter.reset();

        const email = `phase2a_${Date.now()}@example.com`;
        createdEmails.push(email);

        // 1. Register (requires OTP, no full-access JWT before OTP)
        const reg = await httpRequest(port, '/api/auth/register', 'POST', {
            name: 'Phase2A Student',
            email,
            password: 'Password123!'
        });
        assert.strictEqual(reg.status, 201);
        assert.strictEqual(reg.data.requiresOtp, true);
        assert.strictEqual(reg.data.token, undefined);
        assert.ok(reg.data.otpSessionToken);
        assert.strictEqual(reg.data.user.email, email);
        assert.strictEqual(reg.data.user.password, undefined);
        console.log('✓ 1. POST /api/auth/register (201, requiresOtp: true, no pre-OTP JWT)');

        // 1b. Verify OTP for registration
        const regOtp = sentOtps[sentOtps.length - 1];
        const regVerify = await httpRequest(port, '/api/auth/verify-otp', 'POST', {
            otpSessionToken: reg.data.otpSessionToken,
            otp: regOtp
        });
        assert.strictEqual(regVerify.status, 200);
        assert.ok(regVerify.data.token);
        console.log('✓ 1b. POST /api/auth/verify-otp issued JWT after registration');

        // 2. Duplicate email
        const dup = await httpRequest(port, '/api/auth/register', 'POST', {
            name: 'Phase2A Duplicate',
            email,
            password: 'Password123!'
        });
        assert.strictEqual(dup.status, 409);
        console.log('✓ 2. Duplicate email rejected with 409 Conflict');

        // 3. Wrong password
        const badLogin = await httpRequest(port, '/api/auth/login', 'POST', {
            email,
            password: 'WrongPassword!'
        });
        assert.strictEqual(badLogin.status, 401);
        console.log('✓ 3. Wrong password rejected with 401');

        // 4. Valid login (requires OTP, no full-access JWT before OTP)
        const login = await httpRequest(port, '/api/auth/login', 'POST', {
            email,
            password: 'Password123!'
        });
        assert.strictEqual(login.status, 200);
        assert.strictEqual(login.data.requiresOtp, true);
        assert.strictEqual(login.data.token, undefined);
        assert.ok(login.data.otpSessionToken);
        assert.strictEqual(login.data.user.password, undefined);
        console.log('✓ 4. POST /api/auth/login (200, requiresOtp: true, no pre-OTP JWT)');

        // 4b. Verify OTP for login
        const loginOtp = sentOtps[sentOtps.length - 1];
        const loginVerify = await httpRequest(port, '/api/auth/verify-otp', 'POST', {
            otpSessionToken: login.data.otpSessionToken,
            otp: loginOtp
        });
        assert.strictEqual(loginVerify.status, 200);
        assert.ok(loginVerify.data.token);
        console.log('✓ 4b. POST /api/auth/verify-otp issued JWT after login');

        // 5. Protected GET /api/auth/me
        const me = await httpRequest(port, '/api/auth/me', 'GET', null, {
            Authorization: `Bearer ${loginVerify.data.token}`
        });
        assert.strictEqual(me.status, 200);
        assert.strictEqual(me.data.user.email, email);
        assert.strictEqual(me.data.user.password, undefined);
        console.log('✓ 5. GET /api/auth/me with valid Bearer token (200)');

        // 6. Google-only user login guard
        const googleEmail = `phase2a_google_${Date.now()}@example.com`;
        createdEmails.push(googleEmail);
        await User.create({
            name: 'Google Student',
            email: googleEmail,
            authProvider: 'google',
            googleId: `gid_${Date.now()}`
        });
        const googleLogin = await httpRequest(port, '/api/auth/login', 'POST', {
            email: googleEmail,
            password: 'AnyPassword123'
        });
        assert.strictEqual(googleLogin.status, 401);
        console.log('✓ 6. Google-only user local login safely rejected with 401');

        // 7. Unknown /api route returns JSON 404
        const notFound = await httpRequest(port, '/api/auth/nonexistent', 'GET');
        assert.strictEqual(notFound.status, 404);
        assert.strictEqual(notFound.data.success, false);
        console.log('✓ 7. Unknown /api route returns JSON 404');
    } finally {
        emailService.sendOtpEmail = origSendOtpEmail;
        if (isIsolatedDbConfirmed && createdEmails.length > 0) {
            try {
                await OtpChallenge.deleteMany({ email: { $in: createdEmails } });
                await User.deleteMany({ email: { $in: createdEmails } });
                console.log('✓ 8. Isolated test users cleaned up');
            } catch (cleanupErr) {
                console.error('⚠️ Failed to clean up isolated test users:', cleanupErr.message);
            }
        }
        if (server) {
            try {
                await new Promise((resolve) => server.close(resolve));
            } catch (closeErr) {
                console.error('⚠️ Failed to close test HTTP server:', closeErr.message);
            }
        }
        try {
            await disconnectDB();
        } catch (disconnectErr) {
            console.error('⚠️ Failed to disconnect test database:', disconnectErr.message);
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
            console.log('\n✅ PHASE 2A AUTH UNIT TESTS PASSED! (DB integration skipped via --unit-only)\n');
            process.exit(0);
        }
        await runIntegrationChecks();
        console.log('\n✅ ALL PHASE 2A AUTH TESTS PASSED!\n');
        process.exit(0);
    } catch (error) {
        console.error('\n❌ PHASE 2A AUTH TEST ERROR:', error.message);
        process.exit(1);
    }
})();

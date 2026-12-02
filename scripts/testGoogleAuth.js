// ==============================================================================
// Phase 2B: Isolated Google Authentication Test Suite
// File: scripts/testGoogleAuth.js
//
// PURPOSE:
//   1. Unit tests:
//      - Missing/malformed idToken validation (400)
//      - Missing GOOGLE_CLIENT_ID config (500)
//      - Invalid signature / malformed token rejection via google-auth-library (401)
//      - Wrong audience, wrong issuer, expired token, unverified email (401/403)
//      - otpSessionToken rejected by verifyToken() (no full-access JWT before OTP)
//   2. Isolated DB integration tests (taskflow_test_verify):
//      - New Google user creation (requiresOtp: true, no access token issued)
//      - Returning Google user login updates profile without duplicate creation
//      - Existing local account with same email rejected (409, no unsafe auto-link)
//
// HOW TO RUN:
//   node scripts/testGoogleAuth.js
// ==============================================================================

require('dotenv').config();
process.env.OTP_HMAC_SECRET = process.env.OTP_HMAC_SECRET || 'test_only_otp_hmac_secret';
const assert = require('assert');
const http = require('http');
const { connectDB, disconnectDB, getDatabaseStatus, sanitizeMongoUri } = require('../config/db');
const { validateGooglePayload, verifyGoogleIdToken } = require('../services/googleAuthService');
const { validateGoogleAuthInput } = require('../middleware/validate');
const { generateOtpSessionToken, verifyToken } = require('../middleware/auth');
const emailService = require('../services/emailService');
const User = require('../models/User');
const OtpChallenge = require('../models/OtpChallenge');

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

async function runUnitChecks() {
    console.log('--- Part 1: Google Auth Unit & Security Checks ---');

    // 1. Input validation checks
    const missingToken = await invokeMiddleware(validateGoogleAuthInput, { body: {} });
    assert.strictEqual(missingToken.status, 400);

    const malformedToken = await invokeMiddleware(validateGoogleAuthInput, {
        body: { idToken: 'not-a-jwt' }
    });
    assert.strictEqual(malformedToken.status, 400);

    const validFormat = await invokeMiddleware(validateGoogleAuthInput, {
        body: { idToken: 'headerSegment123456.payloadSegment123456.signatureSegment123456' }
    });
    assert.strictEqual(validFormat.nextCalled, true);
    console.log('✓ 1. Google idToken input validation passed');

    // 2. Claim validation: wrong audience, wrong issuer, expired, unverified email, valid
    const expectedAud = 'test-client-id.apps.googleusercontent.com';
    const futureExp = Math.floor(Date.now() / 1000) + 3600;

    assert.throws(
        () => validateGooglePayload({
            aud: 'wrong-client.apps.googleusercontent.com',
            iss: 'https://accounts.google.com',
            exp: futureExp,
            email_verified: true,
            sub: 'g123',
            email: 'student@example.com'
        }, expectedAud),
        (err) => err.statusCode === 401 && err.message.includes('audience')
    );

    assert.throws(
        () => validateGooglePayload({
            aud: expectedAud,
            iss: 'https://evil.example.com',
            exp: futureExp,
            email_verified: true,
            sub: 'g123',
            email: 'student@example.com'
        }, expectedAud),
        (err) => err.statusCode === 401 && err.message.includes('issuer')
    );

    assert.throws(
        () => validateGooglePayload({
            aud: expectedAud,
            iss: 'https://accounts.google.com',
            exp: Math.floor(Date.now() / 1000) - 60,
            email_verified: true,
            sub: 'g123',
            email: 'student@example.com'
        }, expectedAud),
        (err) => err.statusCode === 401 && err.message.includes('expired')
    );

    assert.throws(
        () => validateGooglePayload({
            aud: expectedAud,
            iss: 'accounts.google.com',
            exp: futureExp,
            email_verified: false,
            sub: 'g123',
            email: 'student@example.com'
        }, expectedAud),
        (err) => err.statusCode === 403 && err.message.includes('not verified')
    );

    const parsed = validateGooglePayload({
        aud: expectedAud,
        iss: 'https://accounts.google.com',
        exp: futureExp,
        email_verified: true,
        sub: 'google-sub-999',
        email: '  Student@College.EDU ',
        name: 'Student Name',
        picture: 'https://lh3.googleusercontent.com/avatar.png'
    }, expectedAud);
    assert.strictEqual(parsed.googleId, 'google-sub-999');
    assert.strictEqual(parsed.email, 'student@college.edu');
    console.log('✓ 2. Payload claim enforcement (aud, iss, exp, email_verified) passed');

    // 3. Server-side verifyGoogleIdToken rejects invalid signature / missing config
    const origClientId = process.env.GOOGLE_CLIENT_ID;
    process.env.GOOGLE_CLIENT_ID = '';
    await assert.rejects(
        () => verifyGoogleIdToken('a.b.c'),
        (err) => err.statusCode === 500
    );

    process.env.GOOGLE_CLIENT_ID = origClientId || expectedAud;
    await assert.rejects(
        () => verifyGoogleIdToken('eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiIxMjMifQ.invalidsignature'),
        (err) => err.statusCode === 401
    );
    process.env.GOOGLE_CLIENT_ID = origClientId;
    console.log('✓ 3. Missing config (500) & invalid token signature rejection (401) passed');

    // 4. otpSessionToken must NOT be accepted by verifyToken()
    const origSecret = process.env.JWT_SECRET;
    process.env.JWT_SECRET = origSecret || 'phase2b_unit_test_secret';
    const otpToken = generateOtpSessionToken({ id: 'u1', email: 'g@example.com', authProvider: 'google' });
    const protectedAttempt = await invokeMiddleware(verifyToken, {
        headers: { authorization: `Bearer ${otpToken}` }
    });
    assert.strictEqual(protectedAttempt.status, 401);
    assert.strictEqual(protectedAttempt.body.code, 'TOKEN_INVALID');
    process.env.JWT_SECRET = origSecret;
    console.log('✓ 4. Pending-OTP session token rejected by verifyToken() (no pre-OTP access)');
}

async function runIntegrationChecks() {
    console.log('\n--- Part 2: Isolated MongoDB Google Account Handling Checks ---');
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

    // Stub verifyGoogleIdToken in require.cache before requiring server/authRoutes
    const googleServicePath = require.resolve('../services/googleAuthService');
    const originalService = require(googleServicePath);
    let mockProfile = null;
    require.cache[googleServicePath].exports = {
        ...originalService,
        verifyGoogleIdToken: async (token) => {
            if (token === 'trigger_invalid_token_1234567890.aaa.bbb') {
                const err = new Error('Invalid or expired Google ID token.');
                err.statusCode = 401;
                throw err;
            }
            return mockProfile;
        }
    };

    const { app } = require('../server');
    const { authRateLimiter } = require('../routes/authRoutes');

    try {
        await connectDB(testUri);
        const dbStatus = getDatabaseStatus();
        assert.strictEqual(dbStatus.connected, true);
        assert.strictEqual(dbStatus.databaseName, 'taskflow_test_verify');
        isIsolatedDbConfirmed = true;
        console.log(`✓ Confirmed isolated test database: ${dbStatus.databaseName}`);
        await OtpChallenge.init();

        server = await new Promise((resolve) => {
            const s = app.listen(0, '127.0.0.1', () => resolve(s));
        });
        const port = server.address().port;
        authRateLimiter.reset();

        const gEmail = `google_user_${Date.now()}@example.com`;
        const gId = `google_sub_${Date.now()}`;
        createdEmails.push(gEmail);

        mockProfile = {
            googleId: gId,
            email: gEmail,
            name: 'Google Test Student',
            avatar: 'https://example.com/avatar.png'
        };

        // 1. New Google user -> 201, requiresOtp: true, NO full-access token
        const createRes = await httpRequest(port, '/api/auth/google', 'POST', {
            idToken: 'valid_stub_token_1234567890.payload.signature'
        });
        assert.strictEqual(createRes.status, 201);
        assert.strictEqual(createRes.data.requiresOtp, true);
        assert.strictEqual(createRes.data.isNewUser, true);
        assert.strictEqual(createRes.data.token, undefined, 'Full-access JWT must NOT be issued before OTP');
        assert.ok(createRes.data.otpSessionToken);
        assert.strictEqual(createRes.data.user.authProvider, 'google');
        console.log('✓ 1. New Google user created (201, requiresOtp: true, no access JWT)');

        // 2. Returning Google user -> 200, isNewUser: false, then verify OTP -> full JWT
        mockProfile.name = 'Google Test Student Updated';
        const returnRes = await httpRequest(port, '/api/auth/google', 'POST', {
            idToken: 'valid_stub_token_1234567890.payload.signature'
        });
        assert.strictEqual(returnRes.status, 200);
        assert.strictEqual(returnRes.data.isNewUser, false);
        assert.strictEqual(returnRes.data.requiresOtp, true);
        assert.strictEqual(returnRes.data.token, undefined);
        assert.strictEqual(returnRes.data.user.name, 'Google Test Student Updated');
        const gOtp = sentOtps[sentOtps.length - 1];
        const gVerify = await httpRequest(port, '/api/auth/verify-otp', 'POST', {
            otpSessionToken: returnRes.data.otpSessionToken,
            otp: gOtp
        });
        assert.strictEqual(gVerify.status, 200);
        assert.ok(gVerify.data.token);
        console.log('✓ 2. Returning Google user updated & issued JWT only after OTP');

        // 3. Existing local user with same email -> 409 Conflict (no unsafe auto-linking)
        const localEmail = `local_conflict_${Date.now()}@example.com`;
        createdEmails.push(localEmail);
        await User.create({
            name: 'Local Student',
            email: localEmail,
            password: 'LocalPassword123!',
            authProvider: 'local'
        });

        mockProfile = {
            googleId: `another_sub_${Date.now()}`,
            email: localEmail,
            name: 'Attempted Link',
            avatar: null
        };
        const conflictRes = await httpRequest(port, '/api/auth/google', 'POST', {
            idToken: 'valid_stub_token_1234567890.payload.signature'
        });
        assert.strictEqual(conflictRes.status, 409);
        console.log('✓ 3. Unsafe automatic linking to existing local account blocked (409)');

        // 4. Invalid token -> 401
        const invalidRes = await httpRequest(port, '/api/auth/google', 'POST', {
            idToken: 'trigger_invalid_token_1234567890.aaa.bbb'
        });
        assert.strictEqual(invalidRes.status, 401);
        console.log('✓ 4. Invalid Google token rejected with 401');
    } finally {
        emailService.sendOtpEmail = origSendOtpEmail;
        require.cache[googleServicePath].exports = originalService;
        if (isIsolatedDbConfirmed && createdEmails.length > 0) {
            try {
                await OtpChallenge.deleteMany({ email: { $in: createdEmails } });
                await User.deleteMany({ email: { $in: createdEmails } });
                console.log('✓ 5. Isolated Google test users cleaned up');
            } catch (err) {
                console.error('⚠️ Cleanup error:', err.message);
            }
        }
        if (server) {
            try {
                await new Promise((resolve) => server.close(resolve));
            } catch (err) {
                console.error('⚠️ Server close error:', err.message);
            }
        }
        try {
            await disconnectDB();
        } catch (err) {
            console.error('⚠️ DB disconnect error:', err.message);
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
            console.log('\n✅ PHASE 2B GOOGLE AUTH UNIT TESTS PASSED! (DB integration skipped via --unit-only)\n');
            process.exit(0);
        }
        await runIntegrationChecks();
        console.log('\n✅ ALL PHASE 2B GOOGLE AUTH TESTS PASSED!\n');
        process.exit(0);
    } catch (error) {
        console.error('\n❌ PHASE 2B GOOGLE AUTH TEST ERROR:', error.message);
        process.exit(1);
    }
})();

// ==============================================================================
// Phase 2C: Isolated Email OTP Authentication Test Suite
// File: scripts/testOtp.js
//
// PURPOSE:
//   1. Unit tests:
//      - Cryptographic 6-digit OTP generation
//      - Keyed HMAC-SHA256 hashing & timingSafeEqual (never plaintext)
//      - Validation for /verify-otp and /resend-otp
//      - verifyOtpSessionToken() & verifyToken() scope separation
//      - Email service missing-config error handling
//   2. Isolated DB integration tests (taskflow_test_verify, mocked email):
//      - Mandatory OTP on register, login, Google (no JWT before OTP)
//      - Pre-OTP access to /api/auth/me rejected (401)
//      - Incorrect OTP increments attempts; max attempts (5) locks challenge (429)
//      - Resend cooldown (60s -> 429 + Retry-After) & resend preserves attempt count
//      - Resending invalidates previous OTP
//      - Expired OTP rejected (401)
//      - Replay protection (re-using consumed OTP rejected)
//      - Concurrent verification (Promise.all -> exactly 1 succeeds)
//      - SMTP failure does NOT bypass OTP (returns 503, no JWT)
//
// HOW TO RUN:
//   node scripts/testOtp.js
// ==============================================================================

require('dotenv').config();
const assert = require('assert');
const http = require('http');
const { connectDB, disconnectDB, getDatabaseStatus, sanitizeMongoUri } = require('../config/db');
const jwt = require('jsonwebtoken');
const { generateSixDigitOtp, computeOtpHmac, verifyOtpHmac, consumeAccountIssueQuota, recordAccountVerificationFailure, issueOtpChallenge, verifyOtpChallenge } = require('../services/otpService');
const nodemailer = require('nodemailer');
const { optionalAuth } = require('../middleware/auth');
const { validateOtpVerifyInput, validateOtpResendInput } = require('../middleware/validate');
const { generateOtpSessionToken, verifyOtpSessionToken, verifyToken } = require('../middleware/auth');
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
    console.log('--- Part 1: OTP Cryptographic & Validation Unit Checks ---');

    const origSecret = process.env.JWT_SECRET;
    const origHmacSecret = process.env.OTP_HMAC_SECRET;
    process.env.JWT_SECRET = origSecret || 'phase2c_unit_test_secret';
    process.env.OTP_HMAC_SECRET = origHmacSecret || 'phase2c_unit_hmac_secret';

    // 0. Dedicated OTP_HMAC_SECRET required (must NOT fall back to JWT_SECRET)
    const savedHmac = process.env.OTP_HMAC_SECRET;
    delete process.env.OTP_HMAC_SECRET;
    assert.throws(
        () => computeOtpHmac('507f1f77bcf86cd799439011', '123456'),
        (err) => err.statusCode === 500 && err.message.includes('OTP_HMAC_SECRET')
    );
    process.env.OTP_HMAC_SECRET = savedHmac;
    console.log('✓ 0. Dedicated OTP_HMAC_SECRET enforced (no JWT_SECRET fallback)');

    // 1. 6-digit OTP generation
    for (let i = 0; i < 20; i++) {
        const otp = generateSixDigitOtp();
        assert.match(otp, /^\d{6}$/, 'OTP must always be 6 numeric digits');
    }
    console.log('✓ 1. Cryptographic 6-digit OTP generation passed');

    // 2. Keyed HMAC storage & constant-time verification
    const cid = '507f1f77bcf86cd799439011';
    const otp = '482910';
    const digest = computeOtpHmac(cid, otp);
    assert.strictEqual(digest.length, 64, 'HMAC-SHA256 hex must be 64 chars');
    assert.ok(!digest.includes(otp), 'HMAC digest must never contain plaintext OTP');
    assert.strictEqual(verifyOtpHmac(cid, otp, digest), true);
    assert.strictEqual(verifyOtpHmac(cid, '000000', digest), false);
    assert.strictEqual(verifyOtpHmac('507f1f77bcf86cd799439012', otp, digest), false);
    console.log('✓ 2. Keyed HMAC-SHA256 & challenge binding passed');

    // 3. Input validation for verify-otp and resend-otp
    const badOtp = await invokeMiddleware(validateOtpVerifyInput, {
        body: { otpSessionToken: 'a'.repeat(30), otp: '12ab' }
    });
    assert.strictEqual(badOtp.status, 400);

    const badSession = await invokeMiddleware(validateOtpResendInput, {
        body: { otpSessionToken: 'short' }
    });
    assert.strictEqual(badSession.status, 400);

    const validVerify = await invokeMiddleware(validateOtpVerifyInput, {
        body: { otpSessionToken: 'a'.repeat(30), otp: ' 123456 ' }
    });
    assert.strictEqual(validVerify.nextCalled, true);
    assert.strictEqual(validVerify.req.body.otp, '123456');
    console.log('✓ 3. OTP verify/resend input validation passed');

    // 4. Token scope separation
    const pendingToken = generateOtpSessionToken({
        id: 'u1',
        email: 'student@example.com',
        challengeId: cid,
        purpose: 'login'
    });
    const decodedPending = verifyOtpSessionToken(pendingToken);
    assert.strictEqual(decodedPending.challengeId, cid);

    const protectedReject = await invokeMiddleware(verifyToken, {
        headers: { authorization: `Bearer ${pendingToken}` }
    });
    assert.strictEqual(protectedReject.status, 401);

    // Pre-Phase-2C legacy JWT (missing tokenType: 'access') must be rejected
    const legacyJwt = jwt.sign({ id: 'u1', email: 'legacy@example.com' }, process.env.JWT_SECRET, { expiresIn: '1h' });
    const legacyReject = await invokeMiddleware(verifyToken, {
        headers: { authorization: `Bearer ${legacyJwt}` }
    });
    assert.strictEqual(legacyReject.status, 401);
    assert.strictEqual(legacyReject.body.code, 'TOKEN_INVALID');

    const legacyOptional = await invokeMiddleware(optionalAuth, {
        headers: { authorization: `Bearer ${legacyJwt}` }
    });
    assert.strictEqual(legacyOptional.nextCalled, true);
    assert.strictEqual(legacyOptional.req.user, undefined);
    console.log('✓ 4. Challenge-specific & legacy pre-Phase-2C tokens rejected on protected routes');

    // 5. Missing SMTP config fails explicitly
    const origHost = process.env.SMTP_HOST;
    process.env.SMTP_HOST = '';
    assert.throws(() => emailService.getSmtpConfig(), (err) => err.statusCode === 503);
    process.env.SMTP_HOST = origHost;
    console.log('✓ 5. Missing SMTP configuration fails securely with 503');

    // 6. SMTP TLS, timeouts, error sanitization, and zero-accepted rejection
    const startTlsOpts = emailService.buildTransportOptions({
        host: 'smtp.example.com',
        port: 587,
        secure: false,
        user: 'sender@example.com',
        pass: 'DummySmtpPass99!',
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000
    });
    assert.strictEqual(startTlsOpts.requireTLS, true);
    assert.strictEqual(startTlsOpts.tls.minVersion, 'TLSv1.2');
    assert.strictEqual(startTlsOpts.connectionTimeout, 10000);
    assert.strictEqual(startTlsOpts.greetingTimeout, 10000);
    assert.strictEqual(startTlsOpts.socketTimeout, 15000);

    const scrubbed = emailService.sanitizeSmtpError(
        new Error('Auth failed for sender@example.com with DummySmtpPass99! AUTH PLAIN dGVzdA=='),
        { user: 'sender@example.com', pass: 'DummySmtpPass99!' }
    );
    assert.ok(!scrubbed.includes('DummySmtpPass99!') && !scrubbed.includes('sender@example.com') && !scrubbed.includes('dGVzdA=='));

    // Zero accepted recipients rejection
    const origCreateTransport = nodemailer.createTransport;
    const origSmtpEnv = {
        host: process.env.SMTP_HOST,
        port: process.env.SMTP_PORT,
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
    };
    process.env.SMTP_HOST = 'smtp.example.com';
    process.env.SMTP_PORT = '587';
    process.env.SMTP_USER = 'sender@example.com';
    process.env.SMTP_PASS = 'DummySmtpPass99!';
    nodemailer.createTransport = () => ({
        sendMail: async () => ({ accepted: [], messageId: 'm1' })
    });
    await assert.rejects(
        () => emailService.sendOtpEmail({ to: 'u@example.com', name: 'U', otp: '123456', purpose: 'login', expiryMinutes: 5 }),
        (err) => err.statusCode === 503
    );
    nodemailer.createTransport = origCreateTransport;
    Object.assign(process.env, origSmtpEnv);

    // User.toJSON strips otpSecurity
    const userJson = JSON.stringify(new User({ name: 'Test', email: 't@example.com', password: 'secret' }));
    assert.ok(!userJson.includes('otpSecurity') && !userJson.includes('password'));
    console.log('✓ 6. SMTP TLS/timeouts, error sanitization, zero-accepted rejection & otpSecurity hiding passed');

    process.env.JWT_SECRET = origSecret;
    process.env.OTP_HMAC_SECRET = origHmacSecret;
}

async function runIntegrationChecks() {
    console.log('\n--- Part 2: Isolated MongoDB OTP Integration Checks ---');
    const testUri = buildIsolatedTestUri();
    process.env.OTP_HMAC_SECRET = process.env.OTP_HMAC_SECRET || 'test_only_otp_hmac_secret';
    console.log(`Target Test DB: ${sanitizeMongoUri(testUri)}`);

    let server = null;
    let isIsolatedDbConfirmed = false;
    const createdUserIds = [];
    const sentEmails = [];
    let simulateSmtpFailure = false;

    // Mock email delivery only inside automated test
    const emailServicePath = require.resolve('../services/emailService');
    const origSendOtpEmail = emailService.sendOtpEmail;
    require.cache[emailServicePath].exports.sendOtpEmail = async (opts) => {
        if (simulateSmtpFailure) {
            const err = new Error('Unable to deliver verification email. Please try again later.');
            err.statusCode = 503;
            throw err;
        }
        sentEmails.push(opts);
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

        // Inspect & repair conflicting non-unique user index in isolated test DB BEFORE init/sync
        let indexes = [];
        try {
            indexes = await OtpChallenge.collection.indexes();
        } catch (idxErr) {
            if (idxErr && idxErr.code !== 26) throw idxErr; // 26 = NamespaceNotFound
        }

        let userIdx = indexes.find((idx) => idx.key && idx.key.user === 1);
        const hasExpectedPartialUnique = Boolean(
            userIdx &&
            userIdx.unique === true &&
            userIdx.partialFilterExpression &&
            userIdx.partialFilterExpression.consumedAt === null &&
            userIdx.partialFilterExpression.invalidatedAt === null
        );

        if (userIdx && !hasExpectedPartialUnique && dbStatus.databaseName === 'taskflow_test_verify') {
            console.log(`ℹ️ Dropping conflicting index "${userIdx.name}" in isolated test DB (${dbStatus.databaseName})...`);
            await OtpChallenge.collection.dropIndex(userIdx.name);
        }

        // Wait out any background autoIndex promise (which may have rejected prior to drop)
        await OtpChallenge.init().catch(() => {});
        // Reset cached rejected $init if present, then sync schema indexes directly
        OtpChallenge.$init = null;
        await OtpChallenge.syncIndexes();

        indexes = await OtpChallenge.collection.indexes();
        userIdx = indexes.find((idx) => idx.key && idx.key.user === 1);

        assert.ok(userIdx, 'Expected MongoDB index on { user: 1 }');
        assert.strictEqual(userIdx.unique, true, 'Expected { user: 1 } index to be unique');
        assert.deepStrictEqual(
            userIdx.partialFilterExpression,
            { consumedAt: null, invalidatedAt: null },
            'Expected partialFilterExpression { consumedAt: null, invalidatedAt: null }'
        );
        console.log('✓ Verified MongoDB partial unique index on OtpChallenge.user');

        server = await new Promise((resolve) => {
            const s = app.listen(0, '127.0.0.1', () => resolve(s));
        });
        const port = server.address().port;
        authRateLimiter.reset();

        const email = `otp_test_${Date.now()}@example.com`;

        // 1. Register triggers OTP, no JWT issued, /me rejected
        const reg = await httpRequest(port, '/api/auth/register', 'POST', {
            name: 'OTP Student',
            email,
            password: 'Password123!'
        });
        assert.strictEqual(reg.status, 201);
        assert.strictEqual(reg.data.requiresOtp, true);
        assert.strictEqual(reg.data.token, undefined);
        assert.ok(reg.data.otpSessionToken);
        createdUserIds.push(reg.data.user.id);

        const meBeforeOtp = await httpRequest(port, '/api/auth/me', 'GET', null, {
            Authorization: `Bearer ${reg.data.otpSessionToken}`
        });
        assert.strictEqual(meBeforeOtp.status, 401);
        const regOtp = sentEmails[sentEmails.length - 1].otp;
        console.log('✓ 1. Register requires OTP; pre-OTP /api/auth/me rejected (401)');

        // 2. Verify OTP issues JWT, replay rejected
        const verifyReg = await httpRequest(port, '/api/auth/verify-otp', 'POST', {
            otpSessionToken: reg.data.otpSessionToken,
            otp: regOtp
        });
        assert.strictEqual(verifyReg.status, 200);
        assert.ok(verifyReg.data.token);

        const replay = await httpRequest(port, '/api/auth/verify-otp', 'POST', {
            otpSessionToken: reg.data.otpSessionToken,
            otp: regOtp
        });
        assert.strictEqual(replay.status, 401);
        console.log('✓ 2. OTP verified (JWT issued) & replay blocked (401)');

        // 3. Login + resend cooldown + resend preserves attempt count + invalidates previous OTP
        authRateLimiter.reset();
        const login = await httpRequest(port, '/api/auth/login', 'POST', {
            email,
            password: 'Password123!'
        });
        assert.strictEqual(login.status, 200);
        assert.strictEqual(login.data.requiresOtp, true);
        const firstLoginOtp = sentEmails[sentEmails.length - 1].otp;

        // Immediate resend blocked by 60s cooldown
        const earlyResend = await httpRequest(port, '/api/auth/resend-otp', 'POST', {
            otpSessionToken: login.data.otpSessionToken
        });
        assert.strictEqual(earlyResend.status, 429);
        assert.ok(earlyResend.headers['retry-after']);

        // Record 2 wrong attempts before resend
        await httpRequest(port, '/api/auth/verify-otp', 'POST', {
            otpSessionToken: login.data.otpSessionToken,
            otp: '000000' === firstLoginOtp ? '111111' : '000000'
        });
        await httpRequest(port, '/api/auth/verify-otp', 'POST', {
            otpSessionToken: login.data.otpSessionToken,
            otp: '000000' === firstLoginOtp ? '111111' : '000000'
        });

        // Age lastSentAt past cooldown to allow resend
        await OtpChallenge.updateMany(
            { user: reg.data.user.id, consumedAt: null, invalidatedAt: null },
            { $set: { lastSentAt: new Date(Date.now() - 65 * 1000) } }
        );

        const resend = await httpRequest(port, '/api/auth/resend-otp', 'POST', {
            otpSessionToken: login.data.otpSessionToken
        });
        assert.strictEqual(resend.status, 200);
        const secondLoginOtp = sentEmails[sentEmails.length - 1].otp;

        // Verify attempts stayed at 2 (not reset!)
        const activeChallenge = await OtpChallenge.findOne({
            user: reg.data.user.id,
            consumedAt: null,
            invalidatedAt: null
        });
        assert.strictEqual(activeChallenge.attempts, 2, 'Resend must NOT reset failed attempt count');
        assert.strictEqual(activeChallenge.resendCount, 1);

        // Previous OTP invalidated if different
        if (firstLoginOtp !== secondLoginOtp) {
            const oldOtpAttempt = await httpRequest(port, '/api/auth/verify-otp', 'POST', {
                otpSessionToken: login.data.otpSessionToken,
                otp: firstLoginOtp
            });
            assert.strictEqual(oldOtpAttempt.status, 401);
        }
        console.log('✓ 3. Resend cooldown (429), attempt preservation, & old OTP invalidation passed');

        // 4. Concurrent verification: only 1 succeeds
        authRateLimiter.reset();
        const [c1, c2] = await Promise.all([
            httpRequest(port, '/api/auth/verify-otp', 'POST', {
                otpSessionToken: login.data.otpSessionToken,
                otp: secondLoginOtp
            }),
            httpRequest(port, '/api/auth/verify-otp', 'POST', {
                otpSessionToken: login.data.otpSessionToken,
                otp: secondLoginOtp
            })
        ]);
        const statuses = [c1.status, c2.status].sort();
        assert.deepStrictEqual(statuses, [200, 401], 'Exactly one concurrent verification may succeed');
        console.log('✓ 4. Concurrent verification race-condition protection passed');

        // 5. Expiry & Max Attempts (5) lockout
        authRateLimiter.reset();
        const login2 = await httpRequest(port, '/api/auth/login', 'POST', {
            email,
            password: 'Password123!'
        });
        const otp2 = sentEmails[sentEmails.length - 1].otp;
        await OtpChallenge.updateMany(
            { user: reg.data.user.id, consumedAt: null, invalidatedAt: null },
            { $set: { expiresAt: new Date(Date.now() - 1000) } }
        );
        const expiredRes = await httpRequest(port, '/api/auth/verify-otp', 'POST', {
            otpSessionToken: login2.data.otpSessionToken,
            otp: otp2
        });
        assert.strictEqual(expiredRes.status, 401);

        // Max attempts lockout
        authRateLimiter.reset();
        const login3 = await httpRequest(port, '/api/auth/login', 'POST', {
            email,
            password: 'Password123!'
        });
        const otp3 = sentEmails[sentEmails.length - 1].otp;
        const wrongOtp = otp3 === '999999' ? '888888' : '999999';
        for (let i = 0; i < 4; i++) {
            const r = await httpRequest(port, '/api/auth/verify-otp', 'POST', {
                otpSessionToken: login3.data.otpSessionToken,
                otp: wrongOtp
            });
            assert.strictEqual(r.status, 401);
        }
        const fifth = await httpRequest(port, '/api/auth/verify-otp', 'POST', {
            otpSessionToken: login3.data.otpSessionToken,
            otp: wrongOtp
        });
        assert.strictEqual(fifth.status, 429);
        console.log('✓ 5. Expired OTP (401) & max 5 attempts lockout (429) passed');

        // 6. SMTP failure does NOT bypass OTP
        authRateLimiter.reset();
        simulateSmtpFailure = true;
        const smtpFailLogin = await httpRequest(port, '/api/auth/login', 'POST', {
            email,
            password: 'Password123!'
        });
        assert.strictEqual(smtpFailLogin.status, 503);
        assert.strictEqual(smtpFailLogin.data.token, undefined);
        console.log('✓ 6. SMTP delivery failure returns 503 and never bypasses OTP');

        // 7. Hardening regressions:
        // 7a. Concurrent issueOtpChallenge leaves at most 1 active challenge
        simulateSmtpFailure = false;
        await User.updateOne({ _id: reg.data.user.id }, { $set: { otpSecurity: { windowStart: null, issuedInWindow: 0, failedAttemptsInWindow: 0, lockedUntil: null } } });
        const userDoc = await User.findById(reg.data.user.id);
        await Promise.allSettled([
            issueOtpChallenge({ user: userDoc, purpose: 'login' }),
            issueOtpChallenge({ user: userDoc, purpose: 'login' }),
            issueOtpChallenge({ user: userDoc, purpose: 'login' })
        ]);
        const activeCount = await OtpChallenge.countDocuments({
            user: reg.data.user.id,
            consumedAt: null,
            invalidatedAt: null
        });
        assert.ok(activeCount <= 1, `Expected at most 1 active challenge, got ${activeCount}`);

        // 7b. Conditional version-based rollback on resend failure preserves cooldown & resendCount
        const currentActive = await OtpChallenge.findOne({ user: reg.data.user.id, consumedAt: null, invalidatedAt: null });
        const tokenForResend = generateOtpSessionToken({
            id: userDoc._id,
            email: userDoc.email,
            authProvider: 'local',
            purpose: 'login',
            challengeId: currentActive._id.toString()
        });
        await OtpChallenge.updateOne(
            { _id: currentActive._id },
            { $set: { lastSentAt: new Date(Date.now() - 65 * 1000) } }
        );
        const otpBeforeFailedResend = sentEmails[sentEmails.length - 1].otp;
        simulateSmtpFailure = true;
        const failedResend = await httpRequest(port, '/api/auth/resend-otp', 'POST', {
            otpSessionToken: tokenForResend
        });
        assert.strictEqual(failedResend.status, 503);
        const afterFailedResend = await OtpChallenge.findById(currentActive._id);
        assert.strictEqual(afterFailedResend.resendCount, 1);
        assert.ok(Date.now() - afterFailedResend.lastSentAt.getTime() < 10000, 'Cooldown must be preserved after failed resend');

        // Prior OTP remains valid after conditional rollback
        simulateSmtpFailure = false;
        const verifyAfterRollback = await verifyOtpChallenge({
            otpSessionToken: tokenForResend,
            otp: otpBeforeFailedResend
        });
        assert.strictEqual(String(verifyAfterRollback.user._id), String(userDoc._id));

        // 7c. Persistent per-account abuse limit across fresh login challenges
        process.env.OTP_ACCOUNT_MAX_ISSUES = '2';
        authRateLimiter.reset();
        await httpRequest(port, '/api/auth/login', 'POST', { email, password: 'Password123!' });
        await httpRequest(port, '/api/auth/login', 'POST', { email, password: 'Password123!' });
        const thirdFreshLogin = await httpRequest(port, '/api/auth/login', 'POST', { email, password: 'Password123!' });
        assert.strictEqual(thirdFreshLogin.status, 429);
        delete process.env.OTP_ACCOUNT_MAX_ISSUES;

        // 7d. Atomic concurrent account-level quota & failure counter regressions
        await User.updateOne(
            { _id: reg.data.user.id },
            { $set: { otpSecurity: { windowStart: null, issuedInWindow: 0, failedAttemptsInWindow: 0, lockedUntil: null, activeChallengeId: null } } }
        );
        process.env.OTP_ACCOUNT_MAX_ISSUES = '3';
        const quotaResults = await Promise.allSettled([
            consumeAccountIssueQuota(reg.data.user.id),
            consumeAccountIssueQuota(reg.data.user.id),
            consumeAccountIssueQuota(reg.data.user.id),
            consumeAccountIssueQuota(reg.data.user.id),
            consumeAccountIssueQuota(reg.data.user.id)
        ]);
        const quotaFulfilled = quotaResults.filter((r) => r.status === 'fulfilled').length;
        const quotaRejected429 = quotaResults.filter((r) => r.status === 'rejected' && r.reason.statusCode === 429).length;
        assert.strictEqual(quotaFulfilled, 3, `Expected exactly 3 quota passes, got ${quotaFulfilled}`);
        assert.strictEqual(quotaRejected429, 2, `Expected exactly 2 quota rejections, got ${quotaRejected429}`);
        delete process.env.OTP_ACCOUNT_MAX_ISSUES;

        // Concurrent failure counter & lock enforcement
        await User.updateOne(
            { _id: reg.data.user.id },
            { $set: { otpSecurity: { windowStart: null, issuedInWindow: 0, failedAttemptsInWindow: 0, lockedUntil: null, activeChallengeId: null } } }
        );
        process.env.OTP_ACCOUNT_MAX_FAILURES = '3';
        await Promise.all([
            recordAccountVerificationFailure(reg.data.user.id),
            recordAccountVerificationFailure(reg.data.user.id),
            recordAccountVerificationFailure(reg.data.user.id)
        ]);
        const lockedUser = await User.findById(reg.data.user.id).select('otpSecurity');
        assert.strictEqual(lockedUser.otpSecurity.failedAttemptsInWindow, 3);
        assert.ok(lockedUser.otpSecurity.lockedUntil && lockedUser.otpSecurity.lockedUntil.getTime() > Date.now());
        delete process.env.OTP_ACCOUNT_MAX_FAILURES;

        // 7e. Bounded resend email expiry text matches remaining sessionExpiresAt
        await User.updateOne(
            { _id: reg.data.user.id },
            { $set: { otpSecurity: { windowStart: null, issuedInWindow: 0, failedAttemptsInWindow: 0, lockedUntil: null, activeChallengeId: null } } }
        );
        const boundedLogin = await httpRequest(port, '/api/auth/login', 'POST', { email, password: 'Password123!' });
        const boundedChallenge = await OtpChallenge.findOne({ user: reg.data.user.id, consumedAt: null, invalidatedAt: null });
        await OtpChallenge.updateOne(
            { _id: boundedChallenge._id },
            {
                $set: {
                    lastSentAt: new Date(Date.now() - 65 * 1000),
                    sessionExpiresAt: new Date(Date.now() + 90 * 1000)
                }
            }
        );
        const boundedResend = await httpRequest(port, '/api/auth/resend-otp', 'POST', {
            otpSessionToken: boundedLogin.data.otpSessionToken
        });
        assert.strictEqual(boundedResend.status, 200);
        assert.ok(sentEmails[sentEmails.length - 1].expiryMinutes <= 2, 'Resend email expiryMinutes must match bounded session');
        console.log('✓ 7. Hardening regressions (1 active challenge, conditional rollback, atomic counters, bounded resend) passed');
    } finally {
        emailService.sendOtpEmail = origSendOtpEmail;
        if (isIsolatedDbConfirmed && createdUserIds.length > 0) {
            try {
                await OtpChallenge.deleteMany({ user: { $in: createdUserIds } });
                await User.deleteMany({ _id: { $in: createdUserIds } });
                console.log('✓ 7. Isolated OTP test records cleaned up');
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
            console.log('\n✅ PHASE 2C OTP UNIT TESTS PASSED! (DB integration skipped via --unit-only)\n');
            process.exit(0);
        }
        await runIntegrationChecks();
        console.log('\n✅ ALL PHASE 2C OTP TESTS PASSED!\n');
        process.exit(0);
    } catch (error) {
        console.error('\n❌ PHASE 2C OTP TEST ERROR:', error.message);
        process.exit(1);
    }
})();

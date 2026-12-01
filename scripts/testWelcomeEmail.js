// ==============================================================================
// Phase 5A: Isolated Welcome Email Test Suite
// File: scripts/testWelcomeEmail.js
//
// PURPOSE:
//   1. Unit checks:
//      - escapeHtml prevents XSS in user-supplied names
//      - sendWelcomeEmail formats personalized HTML + plain-text fallback safely
//      - User.toJSON strips internal welcomeEmail status
//   2. Isolated DB integration checks (taskflow_test_verify, mocked email):
//      - New local user receives welcome email once after first OTP verification
//      - Repeat login does NOT resend welcome email
//      - New Google user receives welcome email once after first OTP verification
//      - Concurrent sendWelcomeEmailIfEligible calls send at most 1 email
//      - Welcome email delivery failure persists 'failed', respects max retries,
//        and NEVER blocks OTP verification or JWT issuance
//      - Existing pre-Phase-5A verified user receives NO retroactive welcome email
//
// HOW TO RUN:
//   node scripts/testWelcomeEmail.js
// ==============================================================================

require('dotenv').config();
process.env.OTP_HMAC_SECRET = process.env.OTP_HMAC_SECRET || 'test_only_otp_hmac_secret';

const assert = require('assert');
const http = require('http');
const nodemailer = require('nodemailer');
const { connectDB, disconnectDB, getDatabaseStatus, sanitizeMongoUri } = require('../config/db');
const emailService = require('../services/emailService');
const { sendWelcomeEmailIfEligible } = require('../services/welcomeEmailService');
const User = require('../models/User');
const OtpChallenge = require('../models/OtpChallenge');
const ActivityLog = require('../models/ActivityLog');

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

async function runUnitChecks() {
    console.log('--- Part 1: Welcome Email Security & Formatting Unit Checks ---');

    // 1. HTML escaping
    const escaped = emailService.escapeHtml('<script>alert("xss")</script> & \'test\'');
    assert.ok(!escaped.includes('<script>') && !escaped.includes('"'));
    assert.ok(escaped.includes('&lt;script&gt;') && escaped.includes('&amp;') && escaped.includes('&#39;'));

    // 2. sendWelcomeEmail HTML + plain-text + XSS escaping via mocked nodemailer transport
    const origCreateTransport = nodemailer.createTransport;
    const origSmtpEnv = {
        host: process.env.SMTP_HOST,
        port: process.env.SMTP_PORT,
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
    };
    process.env.SMTP_HOST = 'smtp.example.com';
    process.env.SMTP_PORT = '465';
    process.env.SMTP_USER = 'sender@example.com';
    process.env.SMTP_PASS = 'DummySmtpPass99!';

    let capturedMail = null;
    nodemailer.createTransport = () => ({
        sendMail: async (mail) => {
            capturedMail = mail;
            return { accepted: [mail.to], messageId: 'welcome-msg-1' };
        }
    });

    await emailService.sendWelcomeEmail({
        to: 'student@example.com',
        name: 'Alex <img src=x onerror=alert(1)>',
        authProvider: 'local'
    });
    assert.ok(capturedMail);
    assert.ok(capturedMail.text.includes('Welcome to TaskFlow'));
    assert.ok(!capturedMail.html.includes('<img src=x'));
    assert.ok(capturedMail.html.includes('&lt;img src=x'));

    nodemailer.createTransport = origCreateTransport;
    Object.assign(process.env, origSmtpEnv);

    // 3. User.toJSON strips welcomeEmail
    const u = new User({
        name: 'Test',
        email: 'hide@example.com',
        password: 'Password123!',
        welcomeEmail: { status: 'sent', attempts: 1 }
    });
    assert.ok(!JSON.stringify(u).includes('welcomeEmail'));
    console.log('✓ 1. HTML escaping, plain-text fallback & User serialization hiding passed');
}

async function runIntegrationChecks() {
    console.log('\n--- Part 2: Isolated MongoDB Welcome Email Integration Checks ---');
    const testUri = buildIsolatedTestUri();
    console.log(`Target Test DB: ${sanitizeMongoUri(testUri)}`);

    let server = null;
    let isIsolatedDbConfirmed = false;
    const createdUserIds = [];
    const sentOtps = [];
    const sentWelcomes = [];
    let simulateWelcomeFailure = false;

    const origSendOtpEmail = emailService.sendOtpEmail;
    const origSendWelcomeEmail = emailService.sendWelcomeEmail;
    emailService.sendOtpEmail = async (opts) => {
        sentOtps.push(opts.otp);
    };
    emailService.sendWelcomeEmail = async (opts) => {
        if (simulateWelcomeFailure) {
            throw new Error('Simulated SMTP outage');
        }
        sentWelcomes.push(opts);
    };

    // Stub Google ID token verifier for new Google user check
    const googleServicePath = require.resolve('../services/googleAuthService');
    const originalGoogleService = require(googleServicePath);
    let mockGoogleProfile = null;
    require.cache[googleServicePath].exports = {
        ...originalGoogleService,
        verifyGoogleIdToken: async () => mockGoogleProfile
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

        await OtpChallenge.init().catch(() => {});
        await ActivityLog.init();

        server = await new Promise((resolve) => {
            const s = app.listen(0, '127.0.0.1', () => resolve(s));
        });
        const port = server.address().port;
        authRateLimiter.reset();

        // 1. New local user -> welcome email sent only AFTER OTP verification
        const localEmail = `welcome_local_${Date.now()}@example.com`;
        const reg = await httpRequest(port, '/api/auth/register', 'POST', {
            name: 'Local Welcome Student',
            email: localEmail,
            password: 'Password123!'
        });
        assert.strictEqual(reg.status, 201);
        assert.strictEqual(sentWelcomes.length, 0, 'Welcome email must NOT send before OTP verification');
        createdUserIds.push(reg.data.user.id);

        const verifyLocal = await httpRequest(port, '/api/auth/verify-otp', 'POST', {
            otpSessionToken: reg.data.otpSessionToken,
            otp: sentOtps[sentOtps.length - 1]
        });
        assert.strictEqual(verifyLocal.status, 200);
        assert.strictEqual(sentWelcomes.length, 1);
        assert.strictEqual(sentWelcomes[0].to, localEmail);

        const localDoc = await User.findById(reg.data.user.id);
        assert.strictEqual(localDoc.welcomeEmail.status, 'sent');
        assert.strictEqual(localDoc.welcomeEmail.attempts, 1);
        assert.ok(localDoc.welcomeEmail.sentAt);
        console.log('✓ 1. New local user received welcome email once after OTP verification');

        // 2. Subsequent login -> NO duplicate welcome email
        authRateLimiter.reset();
        const login = await httpRequest(port, '/api/auth/login', 'POST', {
            email: localEmail,
            password: 'Password123!'
        });
        assert.strictEqual(login.status, 200);
        const verifyLogin = await httpRequest(port, '/api/auth/verify-otp', 'POST', {
            otpSessionToken: login.data.otpSessionToken,
            otp: sentOtps[sentOtps.length - 1]
        });
        assert.strictEqual(verifyLogin.status, 200);
        assert.strictEqual(sentWelcomes.length, 1, 'Subsequent login must NOT resend welcome email');
        console.log('✓ 2. Subsequent login did not resend welcome email');

        // 3. New Google user -> welcome email sent once after OTP verification
        authRateLimiter.reset();
        const gEmail = `welcome_google_${Date.now()}@example.com`;
        mockGoogleProfile = {
            googleId: `wg_${Date.now()}`,
            email: gEmail,
            name: 'Google Welcome Student',
            avatar: null
        };
        const gStart = await httpRequest(port, '/api/auth/google', 'POST', {
            idToken: 'valid_stub_token_1234567890.payload.signature'
        });
        assert.strictEqual(gStart.status, 201);
        assert.strictEqual(sentWelcomes.length, 1);
        createdUserIds.push(gStart.data.user.id);

        const gVerify = await httpRequest(port, '/api/auth/verify-otp', 'POST', {
            otpSessionToken: gStart.data.otpSessionToken,
            otp: sentOtps[sentOtps.length - 1]
        });
        assert.strictEqual(gVerify.status, 200);
        assert.strictEqual(sentWelcomes.length, 2);
        assert.strictEqual(sentWelcomes[1].authProvider, 'google');
        console.log('✓ 3. New Google user received welcome email once after OTP verification');

        // 4. Concurrent sends -> atomic lock ensures at most 1 send
        const concurrentUser = await User.create({
            name: 'Concurrent Student',
            email: `welcome_concurrent_${Date.now()}@example.com`,
            password: 'Password123!',
            welcomeEmail: { status: 'pending', attempts: 0 }
        });
        createdUserIds.push(concurrentUser._id);
        const beforeConcurrent = sentWelcomes.length;
        await Promise.all([
            sendWelcomeEmailIfEligible(concurrentUser),
            sendWelcomeEmailIfEligible(concurrentUser),
            sendWelcomeEmailIfEligible(concurrentUser)
        ]);
        assert.strictEqual(sentWelcomes.length - beforeConcurrent, 1, 'Concurrent calls must send exactly 1 email');
        console.log('✓ 4. Concurrent welcome email calls deduplicated');

        // 5. Delivery failure -> does NOT block OTP verification & bounded retries
        authRateLimiter.reset();
        simulateWelcomeFailure = true;
        const failEmail = `welcome_fail_${Date.now()}@example.com`;
        const regFail = await httpRequest(port, '/api/auth/register', 'POST', {
            name: 'Fail Welcome Student',
            email: failEmail,
            password: 'Password123!'
        });
        createdUserIds.push(regFail.data.user.id);

        const verifyFail = await httpRequest(port, '/api/auth/verify-otp', 'POST', {
            otpSessionToken: regFail.data.otpSessionToken,
            otp: sentOtps[sentOtps.length - 1]
        });
        assert.strictEqual(verifyFail.status, 200, 'Welcome email failure must NEVER block OTP verification');
        assert.ok(verifyFail.data.token);

        const failedDoc = await User.findById(regFail.data.user.id);
        assert.strictEqual(failedDoc.welcomeEmail.status, 'failed');
        assert.strictEqual(failedDoc.welcomeEmail.attempts, 1);

        // Exhaust bounded retries (attempts 2 and 3; 4th skipped)
        await sendWelcomeEmailIfEligible(failedDoc);
        await sendWelcomeEmailIfEligible(failedDoc);
        const fourth = await sendWelcomeEmailIfEligible(failedDoc);
        assert.strictEqual(fourth.skipped, true);
        const maxedDoc = await User.findById(regFail.data.user.id);
        assert.strictEqual(maxedDoc.welcomeEmail.attempts, 3);
        simulateWelcomeFailure = false;
        console.log('✓ 5. Delivery failure persisted, bounded retries enforced, OTP verification unblocked');

        // 6. Existing pre-Phase-5A user (no welcomeEmail.status) -> NO retroactive email
        authRateLimiter.reset();
        const legacyEmail = `welcome_legacy_${Date.now()}@example.com`;
        const legacyUser = await User.create({
            name: 'Existing Pre-5A User',
            email: legacyEmail,
            password: 'Password123!'
        });
        createdUserIds.push(legacyUser._id);
        const beforeLegacy = sentWelcomes.length;

        const legacyLogin = await httpRequest(port, '/api/auth/login', 'POST', {
            email: legacyEmail,
            password: 'Password123!'
        });
        const legacyVerify = await httpRequest(port, '/api/auth/verify-otp', 'POST', {
            otpSessionToken: legacyLogin.data.otpSessionToken,
            otp: sentOtps[sentOtps.length - 1]
        });
        assert.strictEqual(legacyVerify.status, 200);
        assert.strictEqual(sentWelcomes.length, beforeLegacy, 'Existing users must NOT receive retroactive welcome email');
        console.log('✓ 6. Existing pre-Phase-5A user received no retroactive welcome email');
    } finally {
        emailService.sendOtpEmail = origSendOtpEmail;
        emailService.sendWelcomeEmail = origSendWelcomeEmail;
        require.cache[googleServicePath].exports = originalGoogleService;
        if (isIsolatedDbConfirmed && createdUserIds.length > 0) {
            try {
                await ActivityLog.deleteMany({ user: { $in: createdUserIds } });
                await OtpChallenge.deleteMany({ user: { $in: createdUserIds } });
                await User.deleteMany({ _id: { $in: createdUserIds } });
                console.log('✓ 7. Isolated welcome-email test records cleaned up');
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
            console.log('\n✅ PHASE 5A WELCOME EMAIL UNIT TESTS PASSED! (DB integration skipped via --unit-only)\n');
            process.exit(0);
        }
        await runIntegrationChecks();
        console.log('\n✅ ALL PHASE 5A WELCOME EMAIL TESTS PASSED!\n');
        process.exit(0);
    } catch (error) {
        console.error('\n❌ PHASE 5A WELCOME EMAIL TEST ERROR:', error.message);
        process.exit(1);
    }
})();

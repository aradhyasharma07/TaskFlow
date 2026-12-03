/**
 * Phase 40A: Targeted Unit Tests for Brevo HTTPS Email & Provider Abstraction
 *
 * Completely mocked (uses mocked global.fetch and mocked nodemailer.createTransport).
 * Never reads .env secrets, never sends real emails, and never touches MongoDB.
 */

const assert = require('assert');
const nodemailer = require('nodemailer');
const { OAuth2Client } = require('google-auth-library');
const emailService = require('../services/emailService');

function withEnv(vars, fn) {
    const prev = {};
    for (const key of Object.keys(vars)) {
        prev[key] = process.env[key];
        if (vars[key] === undefined) {
            delete process.env[key];
        } else {
            process.env[key] = vars[key];
        }
    }
    return Promise.resolve()
        .then(fn)
        .finally(() => {
            for (const key of Object.keys(vars)) {
                if (prev[key] === undefined) {
                    delete process.env[key];
                } else {
                    process.env[key] = prev[key];
                }
            }
        });
}

async function runTests() {
    console.log('--- Phase 40A Email Provider Unit Tests ---');

    const origFetch = global.fetch;
    const origCreateTransport = nodemailer.createTransport;
    const origGetAccessToken = OAuth2Client.prototype.getAccessToken;
    const origConsoleError = console.error;

    try {
        // 1. Default provider is smtp (backward compatibility)
        await withEnv(
            {
                EMAIL_PROVIDER: undefined,
                SMTP_HOST: 'smtp.example.test',
                SMTP_PORT: '465',
                SMTP_USER: 'sender@example.test',
                SMTP_PASS: 'smtp_dummy_pass',
                SMTP_FROM_NAME: 'TaskFlow'
            },
            async () => {
                assert.strictEqual(emailService.getEmailProvider(), 'smtp');
                let sentMailOptions = null;
                nodemailer.createTransport = () => ({
                    sendMail: async (opts) => {
                        sentMailOptions = opts;
                        return { accepted: ['student@example.test'], messageId: '<smtp-123>' };
                    }
                });

                const res = await emailService.sendOtpEmail({
                    to: 'student@example.test',
                    name: 'Test Student',
                    otp: '654321',
                    purpose: 'login',
                    expiryMinutes: 5
                });
                assert.strictEqual(res.provider, 'smtp');
                assert.strictEqual(res.accepted, true);
                assert.strictEqual(res.status, 'accepted_by_provider');
                assert.strictEqual(sentMailOptions.to, 'student@example.test');
            }
        );
        console.log('[PASS] 1. SMTP default provider compatibility');

        // 2. Unsupported provider rejected
        await withEnv({ EMAIL_PROVIDER: 'unknown_provider' }, async () => {
            assert.throws(() => emailService.getEmailProvider(), (err) => err.statusCode === 503);
        });
        console.log('[PASS] 2. Unsupported EMAIL_PROVIDER rejected with 503');

        // 3. Brevo missing configuration rejected (503) & never falls back to SMTP
        await withEnv(
            {
                EMAIL_PROVIDER: 'brevo',
                BREVO_API_KEY: '',
                BREVO_SENDER_EMAIL: 'verified@example.test',
                SMTP_HOST: 'smtp.example.test',
                SMTP_PORT: '465',
                SMTP_USER: 'sender@example.test',
                SMTP_PASS: 'smtp_dummy_pass'
            },
            async () => {
                let smtpCalled = false;
                nodemailer.createTransport = () => {
                    smtpCalled = true;
                    return { sendMail: async () => ({ accepted: ['x'] }) };
                };
                await assert.rejects(
                    () => emailService.sendOtpEmail({
                        to: 'student@example.test',
                        name: 'Student',
                        otp: '111222',
                        purpose: 'register',
                        expiryMinutes: 5
                    }),
                    (err) => err.statusCode === 503
                );
                assert.strictEqual(smtpCalled, false, 'Must never fall back to SMTP when EMAIL_PROVIDER=brevo');
            }
        );
        console.log('[PASS] 3. Brevo missing config rejected & no silent SMTP fallback');

        // 4. Brevo successful API acceptance + exact payload & headers + welcome/OTP templates
        await withEnv(
            {
                EMAIL_PROVIDER: 'brevo',
                BREVO_API_KEY: 'xkeysib-dummy-test-key-000',
                BREVO_SENDER_EMAIL: 'noreply@taskflow.test',
                BREVO_SENDER_NAME: 'TaskFlow',
                BREVO_TIMEOUT_MS: '5000'
            },
            async () => {
                const calls = [];
                global.fetch = async (url, opts) => {
                    calls.push({ url, opts });
                    return {
                        ok: true,
                        status: 201,
                        json: async () => ({ messageId: '<brevo-msg-1>' })
                    };
                };

                const otpRes = await emailService.sendOtpEmail({
                    to: 'alice@example.test',
                    name: 'Alice',
                    otp: '987654',
                    purpose: 'google',
                    expiryMinutes: 5
                });
                assert.strictEqual(otpRes.provider, 'brevo');
                assert.strictEqual(otpRes.accepted, true);
                assert.strictEqual(otpRes.status, 'accepted_by_provider');
                assert.strictEqual(otpRes.messageId, '<brevo-msg-1>');

                const { url, opts } = calls[0];
                assert.strictEqual(url, 'https://api.brevo.com/v3/smtp/email');
                assert.strictEqual(opts.method, 'POST');
                assert.strictEqual(opts.headers['api-key'], 'xkeysib-dummy-test-key-000');
                assert.strictEqual(opts.headers['Content-Type'], 'application/json');
                assert.strictEqual(opts.headers.Accept, 'application/json');

                const body = JSON.parse(opts.body);
                assert.deepStrictEqual(body.sender, { name: 'TaskFlow', email: 'noreply@taskflow.test' });
                assert.deepStrictEqual(body.to, [{ email: 'alice@example.test', name: 'Alice' }]);
                assert(body.subject.includes('Verification Code'));
                assert(body.htmlContent.includes('987654'));
                assert(body.textContent.includes('987654'));

                const welcomeRes = await emailService.sendWelcomeEmail({
                    to: 'alice@example.test',
                    name: '<script>Alice</script>',
                    authProvider: 'google'
                });
                assert.strictEqual(welcomeRes.provider, 'brevo');
                const welcomeBody = JSON.parse(calls[1].opts.body);
                assert(!welcomeBody.htmlContent.includes('<script>'), 'Welcome email HTML must escape user name');
                assert(welcomeBody.htmlContent.includes('&lt;script&gt;Alice&lt;/script&gt;'));
            }
        );
        console.log('[PASS] 4. Brevo HTTPS payload, headers, OTP & welcome email integration');

        // 5. Brevo 401/403, 429, network failure, timeout & zero secret leakage / zero retries
        await withEnv(
            {
                EMAIL_PROVIDER: 'brevo',
                BREVO_API_KEY: 'xkeysib-secret-never-leak-999',
                BREVO_SENDER_EMAIL: 'noreply@taskflow.test',
                BREVO_TIMEOUT_MS: '50'
            },
            async () => {
                const loggedLines = [];
                console.error = (...args) => loggedLines.push(args.join(' '));

                // 401 invalid API key
                let callCount = 0;
                global.fetch = async () => {
                    callCount += 1;
                    return { ok: false, status: 401, json: async () => ({ message: 'Key not found' }) };
                };
                await assert.rejects(
                    () => emailService.sendOtpEmail({
                        to: 'bob@example.test',
                        name: 'Bob',
                        otp: '222333',
                        purpose: 'login',
                        expiryMinutes: 5
                    }),
                    (err) => err.statusCode === 503
                );
                assert.strictEqual(callCount, 1, 'Must not automatically retry OTP email on 401');

                // 429 rate limit
                callCount = 0;
                global.fetch = async () => {
                    callCount += 1;
                    return { ok: false, status: 429, json: async () => ({ message: 'Rate limit' }) };
                };
                await assert.rejects(
                    () => emailService.sendOtpEmail({
                        to: 'bob@example.test',
                        name: 'Bob',
                        otp: '222333',
                        purpose: 'login',
                        expiryMinutes: 5
                    }),
                    (err) => err.statusCode === 503 && err.message.includes('rate limit')
                );
                assert.strictEqual(callCount, 1, 'Must not automatically retry OTP email on 429');

                // Network error containing secret
                global.fetch = async () => {
                    throw new Error('ECONNRESET using key xkeysib-secret-never-leak-999');
                };
                await assert.rejects(
                    () => emailService.sendOtpEmail({
                        to: 'bob@example.test',
                        name: 'Bob',
                        otp: '222333',
                        purpose: 'login',
                        expiryMinutes: 5
                    }),
                    (err) => err.statusCode === 503
                );

                // Timeout (AbortError)
                global.fetch = async () => {
                    const err = new Error('The operation was aborted');
                    err.name = 'AbortError';
                    throw err;
                };
                await assert.rejects(
                    () => emailService.sendOtpEmail({
                        to: 'bob@example.test',
                        name: 'Bob',
                        otp: '222333',
                        purpose: 'login',
                        expiryMinutes: 5
                    }),
                    (err) => err.statusCode === 504
                );

                const allLogs = loggedLines.join('\n');
                assert(!allLogs.includes('xkeysib-secret-never-leak-999'), 'API key must never appear in logs');
                assert(!allLogs.includes('222333'), 'OTP must never appear in logs');
            }
        );
        console.log('[PASS] 5. Brevo 401/429/network/timeout handling, zero retries & zero secret leakage');

        // 6. Gmail missing configuration & no silent fallback to SMTP
        await withEnv(
            {
                EMAIL_PROVIDER: 'gmail',
                GMAIL_CLIENT_ID: 'client-id',
                GMAIL_CLIENT_SECRET: '',
                GMAIL_REFRESH_TOKEN: 'refresh-tok',
                GMAIL_SENDER_EMAIL: 'sender@gmail.com',
                SMTP_HOST: 'smtp.example.test',
                SMTP_PORT: '465',
                SMTP_USER: 'sender@example.test',
                SMTP_PASS: 'smtp_dummy_pass'
            },
            async () => {
                let smtpCalled = false;
                nodemailer.createTransport = () => {
                    smtpCalled = true;
                    return { sendMail: async () => ({ accepted: ['x'] }) };
                };
                await assert.rejects(
                    () => emailService.sendOtpEmail({
                        to: 'student@example.test',
                        name: 'Student',
                        otp: '123456',
                        purpose: 'login',
                        expiryMinutes: 5
                    }),
                    (err) => err.statusCode === 503
                );
                assert.strictEqual(smtpCalled, false, 'Must never fall back to SMTP when EMAIL_PROVIDER=gmail');
            }
        );
        console.log('[PASS] 6. Gmail missing config rejected & no silent SMTP fallback');

        // 7. Gmail OAuth token refresh, MIME base64url encoding, header injection guard & successful send
        await withEnv(
            {
                EMAIL_PROVIDER: 'gmail',
                GMAIL_CLIENT_ID: 'gmail-client-id-123',
                GMAIL_CLIENT_SECRET: 'gmail-secret-never-leak',
                GMAIL_REFRESH_TOKEN: 'gmail-refresh-never-leak',
                GMAIL_SENDER_EMAIL: 'sender@gmail.com',
                GMAIL_SENDER_NAME: 'TaskFlow',
                GMAIL_TIMEOUT_MS: '5000'
            },
            async () => {
                // Header injection guard
                assert.throws(
                    () => emailService.buildRawMimeMessage({
                        fromName: 'TaskFlow',
                        fromEmail: 'sender@gmail.com',
                        to: "victim@example.test\r\nBcc: evil@example.test",
                        subject: 'Test',
                        text: 'hi',
                        html: '<p>hi</p>'
                    }),
                    (err) => err.statusCode === 400
                );

                let refreshCalls = 0;
                OAuth2Client.prototype.getAccessToken = async function () {
                    refreshCalls += 1;
                    return { token: 'ya29.mock-refreshed-access-token' };
                };

                const fetchCalls = [];
                global.fetch = async (url, opts) => {
                    fetchCalls.push({ url, opts });
                    return {
                        ok: true,
                        status: 200,
                        json: async () => ({ id: 'gmail-msg-999' })
                    };
                };

                const res = await emailService.sendOtpEmail({
                    to: 'alice@example.test',
                    name: 'Alice',
                    otp: '741852',
                    purpose: 'register',
                    expiryMinutes: 5
                });
                assert.strictEqual(refreshCalls, 1, 'Should refresh OAuth access token via OAuth2Client');
                assert.strictEqual(res.provider, 'gmail');
                assert.strictEqual(res.accepted, true);
                assert.strictEqual(res.status, 'accepted_by_provider');
                assert.strictEqual(res.messageId, 'gmail-msg-999');

                const { url, opts } = fetchCalls[0];
                assert.strictEqual(url, 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send');
                assert.strictEqual(opts.method, 'POST');
                assert.strictEqual(opts.headers.Authorization, 'Bearer ya29.mock-refreshed-access-token');

                const body = JSON.parse(opts.body);
                assert(!body.raw.includes('+') && !body.raw.includes('/') && !body.raw.includes('='), 'MIME raw must be base64url encoded');
                const decodedMime = Buffer.from(body.raw, 'base64url').toString('utf8');
                assert(decodedMime.includes('From: "TaskFlow" <sender@gmail.com>'));
                assert(decodedMime.includes('To: alice@example.test'));
                assert(decodedMime.includes('Content-Type: text/plain; charset="UTF-8"'));
                assert(decodedMime.includes('Content-Type: text/html; charset="UTF-8"'));
                assert(decodedMime.includes('741852'));
            }
        );
        console.log('[PASS] 7. Gmail OAuth token refresh, MIME base64url encoding & header injection guard');

        // 8. Gmail invalid_grant, 401, 429, network error, timeout & zero secret leakage
        await withEnv(
            {
                EMAIL_PROVIDER: 'gmail',
                GMAIL_CLIENT_ID: 'gmail-client-id-123',
                GMAIL_CLIENT_SECRET: 'gmail-secret-never-leak',
                GMAIL_REFRESH_TOKEN: 'gmail-refresh-never-leak',
                GMAIL_SENDER_EMAIL: 'sender@gmail.com',
                GMAIL_TIMEOUT_MS: '50'
            },
            async () => {
                const loggedLines = [];
                console.error = (...args) => loggedLines.push(args.join(' '));

                // invalid_grant on OAuth refresh
                OAuth2Client.prototype.getAccessToken = async function () {
                    throw new Error('invalid_grant: Token has been expired or revoked gmail-refresh-never-leak');
                };
                await assert.rejects(
                    () => emailService.sendWelcomeEmail({ to: 'bob@example.test', name: 'Bob', authProvider: 'local' }),
                    (err) => err.statusCode === 503
                );

                // Valid token, then 401 / 429 / AbortError
                OAuth2Client.prototype.getAccessToken = async function () {
                    return { token: 'ya29.secret-access-token-leak-test' };
                };

                global.fetch = async () => ({ ok: false, status: 401, json: async () => ({}) });
                await assert.rejects(
                    () => emailService.sendOtpEmail({ to: 'bob@example.test', name: 'Bob', otp: '333444', purpose: 'login', expiryMinutes: 5 }),
                    (err) => err.statusCode === 503
                );

                global.fetch = async () => ({ ok: false, status: 429, json: async () => ({}) });
                await assert.rejects(
                    () => emailService.sendOtpEmail({ to: 'bob@example.test', name: 'Bob', otp: '333444', purpose: 'login', expiryMinutes: 5 }),
                    (err) => err.statusCode === 503 && err.message.includes('rate limit')
                );

                global.fetch = async () => {
                    const err = new Error('The operation was aborted');
                    err.name = 'AbortError';
                    throw err;
                };
                await assert.rejects(
                    () => emailService.sendOtpEmail({ to: 'bob@example.test', name: 'Bob', otp: '333444', purpose: 'login', expiryMinutes: 5 }),
                    (err) => err.statusCode === 504
                );

                const allLogs = loggedLines.join('\n');
                assert(!allLogs.includes('gmail-secret-never-leak'), 'Client secret must never appear in logs');
                assert(!allLogs.includes('gmail-refresh-never-leak'), 'Refresh token must never appear in logs');
                assert(!allLogs.includes('ya29.secret-access-token-leak-test'), 'Access token must never appear in logs');
                assert(!allLogs.includes('333444'), 'OTP must never appear in logs');
            }
        );
        console.log('[PASS] 8. Gmail invalid_grant/401/429/timeout handling & zero secret leakage');

        console.log('Phase 40A email provider tests completed successfully.');
        process.exit(0);
    } finally {
        global.fetch = origFetch;
        nodemailer.createTransport = origCreateTransport;
        OAuth2Client.prototype.getAccessToken = origGetAccessToken;
        console.error = origConsoleError;
    }
}

runTests().catch((err) => {
    console.error('Phase 40A tests failed:', err);
    process.exit(1);
});

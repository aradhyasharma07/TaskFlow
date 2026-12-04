// ==============================================================================
// Contact Us Endpoint & Email Delivery Unit Tests (Mocked Network/Provider)
// File: scripts/testContactUs.js
// ==============================================================================

const assert = require('assert');
const { PassThrough, Readable } = require('stream');
const express = require('express');
const { OAuth2Client } = require('google-auth-library');
const contactRoutes = require('../routes/contactRoutes');
const { errorHandler } = require('../middleware/errorHandler');

function makeTestApp() {
    const app = express();
    app.use('/api/contact', contactRoutes);
    app.use(errorHandler);
    return app;
}

function invokeApp(app, payload) {
    return new Promise((resolve, reject) => {
        const rawBody = JSON.stringify(payload);
        const req = new Readable({
            read() {
                this.push(rawBody);
                this.push(null);
            }
        });
        req.method = 'POST';
        req.url = '/api/contact';
        req.originalUrl = '/api/contact';
        req.headers = {
            'content-type': 'application/json',
            'content-length': String(Buffer.byteLength(rawBody))
        };
        req.ip = '203.0.113.10';
        const sock = new PassThrough();
        sock.remoteAddress = '203.0.113.10';
        req.socket = sock;

        const headers = {};
        const res = {
            statusCode: 200,
            setHeader(k, v) {
                headers[k.toLowerCase()] = String(v);
            },
            getHeader(k) {
                return headers[k.toLowerCase()];
            },
            status(code) {
                this.statusCode = code;
                return this;
            },
            json(data) {
                resolve({ status: this.statusCode, headers, data });
                return this;
            },
            send(data) {
                resolve({ status: this.statusCode, headers, data });
                return this;
            }
        };

        app.handle(req, res, (err) => {
            if (err) reject(err);
        });
    });
}

function decodeBase64Url(raw) {
    const padded = raw.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((raw.length + 3) % 4);
    return Buffer.from(padded, 'base64').toString('utf8');
}

async function runTests() {
    const origEnv = { ...process.env };
    const origFetch = global.fetch;
    const origGetAccessToken = OAuth2Client.prototype.getAccessToken;
    const app = makeTestApp();

    const resetEnv = () => {
        process.env.EMAIL_PROVIDER = 'gmail';
        process.env.GMAIL_CLIENT_ID = 'mock-client-id';
        process.env.GMAIL_CLIENT_SECRET = 'mock-client-secret';
        process.env.GMAIL_REFRESH_TOKEN = 'mock-refresh-token';
        process.env.GMAIL_SENDER_EMAIL = 'noreply@taskflow.example';
        process.env.GMAIL_SENDER_NAME = 'TaskFlow';
        process.env.CONTACT_RECIPIENT_EMAIL = 'inbox@taskflow.example';
        contactRoutes.resetAntiSpamStores();
    };

    try {
        console.log('--- Contact Us Endpoint & Email Unit Tests ---');

        // 1. Valid submission -> primary email with Reply-To + visitor confirmation
        resetEnv();
        const sentMessages = [];
        OAuth2Client.prototype.getAccessToken = async () => ({ token: 'mock-access-token' });
        global.fetch = async (url, opts) => {
            if (String(url).startsWith('https://gmail.googleapis.com/')) {
                const body = JSON.parse(opts.body);
                sentMessages.push(decodeBase64Url(body.raw));
                return new Response(JSON.stringify({ id: `msg-${sentMessages.length}` }), { status: 200 });
            }
            return origFetch(url, opts);
        };

        const validRes = await invokeApp(app, {
            name: 'Riya Sharma',
            email: 'riya@student.edu',
            subject: 'Question about Focus Zone',
            message: 'Hello team, I wanted to ask about exporting weekly focus minutes.'
        });
        assert.strictEqual(validRes.status, 200);
        assert.strictEqual(validRes.data.success, true);
        assert.strictEqual(validRes.data.confirmationSent, true);
        assert.strictEqual(sentMessages.length, 2);
        assert(sentMessages[0].includes('To: inbox@taskflow.example'));
        assert(sentMessages[0].includes('Reply-To: riya@student.edu'));
        assert(sentMessages[0].includes('From: "TaskFlow" <noreply@taskflow.example>'));
        assert(sentMessages[0].includes('Question about Focus Zone'));
        assert(sentMessages[1].includes('To: riya@student.edu'));
        assert(sentMessages[1].includes('We received your message | TaskFlow'));
        console.log('[PASS] 1. Valid contact submission sends primary (with Reply-To) & confirmation');

        // 2. Invalid email & empty fields
        resetEnv();
        const emptyRes = await invokeApp(app, { name: '', email: 'bad', subject: 'Hi', message: 'short' });
        assert.strictEqual(emptyRes.status, 400);
        assert.strictEqual(emptyRes.data.success, false);
        const badEmailRes = await invokeApp(app, {
            name: 'Riya',
            email: 'not-an-email',
            subject: 'Valid subject',
            message: 'This is a valid message body with enough characters.'
        });
        assert.strictEqual(badEmailRes.status, 400);
        console.log('[PASS] 2. Empty fields and invalid email rejected with 400');

        // 3. Oversized input rejection
        resetEnv();
        const longRes = await invokeApp(app, {
            name: 'A'.repeat(101),
            email: 'riya@student.edu',
            subject: 'Valid subject',
            message: 'This is a valid message body with enough characters.'
        });
        assert.strictEqual(longRes.status, 400);
        const longMsgRes = await invokeApp(app, {
            name: 'Riya',
            email: 'riya@student.edu',
            subject: 'Valid subject',
            message: 'M'.repeat(2001)
        });
        assert.strictEqual(longMsgRes.status, 400);
        console.log('[PASS] 3. Oversized inputs rejected with 400');

        // 4. Duplicate submission prevention
        resetEnv();
        const payload = {
            name: 'Riya',
            email: 'riya@student.edu',
            subject: 'Duplicate Test',
            message: 'Testing duplicate submission protection for the contact form.'
        };
        const first = await invokeApp(app, payload);
        assert.strictEqual(first.status, 200);
        const dup = await invokeApp(app, payload);
        assert.strictEqual(dup.status, 429);
        assert(dup.data.error.toLowerCase().includes('already submitted'));
        console.log('[PASS] 4. Duplicate submission prevented with 429');

        // 5. Rate limiting (max 5 requests per 15 min)
        resetEnv();
        for (let i = 1; i <= 5; i += 1) {
            const r = await invokeApp(app, {
                name: 'Riya',
                email: `riya${i}@student.edu`,
                subject: `Subject ${i}`,
                message: `Message body number ${i} with enough length.`
            });
            assert.strictEqual(r.status, 200);
        }
        const limited = await invokeApp(app, {
            name: 'Riya',
            email: 'riya6@student.edu',
            subject: 'Subject 6',
            message: 'Message body number 6 with enough length.'
        });
        assert.strictEqual(limited.status, 429);
        assert(limited.headers['retry-after']);
        console.log('[PASS] 5. Rate limiting enforces 429 after 5 requests');

        // 6. Missing CONTACT_RECIPIENT_EMAIL
        resetEnv();
        delete process.env.CONTACT_RECIPIENT_EMAIL;
        const missingInbox = await invokeApp(app, payload);
        assert.strictEqual(missingInbox.status, 503);
        console.log('[PASS] 6. Missing CONTACT_RECIPIENT_EMAIL rejected with 503');

        // 7. Primary succeeds, confirmation fails -> still returns 200 with confirmationSent: false
        resetEnv();
        let callCount = 0;
        global.fetch = async (url, opts) => {
            if (String(url).startsWith('https://gmail.googleapis.com/')) {
                callCount += 1;
                if (callCount === 1) {
                    return new Response(JSON.stringify({ id: 'primary-ok' }), { status: 200 });
                }
                return new Response(JSON.stringify({ error: 'quota' }), { status: 429 });
            }
            return origFetch(url, opts);
        };
        const partialOk = await invokeApp(app, {
            name: 'Riya',
            email: 'riya@student.edu',
            subject: 'Confirmation Failure Test',
            message: 'Testing partial success when confirmation email fails.'
        });
        assert.strictEqual(partialOk.status, 200);
        assert.strictEqual(partialOk.data.success, true);
        assert.strictEqual(partialOk.data.confirmationSent, false);
        assert.strictEqual(callCount, 2);
        console.log('[PASS] 7. Primary succeeds & confirmation fails returns 200 without resending primary');

        // 8. Primary provider failure -> returns 503 & does not send confirmation
        resetEnv();
        let failCalls = 0;
        global.fetch = async (url, opts) => {
            if (String(url).startsWith('https://gmail.googleapis.com/')) {
                failCalls += 1;
                return new Response(JSON.stringify({ error: 'unavailable' }), { status: 500 });
            }
            return origFetch(url, opts);
        };
        const primaryFail = await invokeApp(app, {
            name: 'Riya',
            email: 'riya@student.edu',
            subject: 'Primary Failure Test',
            message: 'Testing primary delivery failure handling.'
        });
        assert.strictEqual(primaryFail.status, 503);
        assert.strictEqual(primaryFail.data.success, false);
        assert.strictEqual(failCalls, 1);
        console.log('[PASS] 8. Primary email failure returns 503 without sending confirmation');

        console.log('Contact Us unit tests completed successfully.');
    } finally {
        process.env = origEnv;
        global.fetch = origFetch;
        OAuth2Client.prototype.getAccessToken = origGetAccessToken;
    }
}

runTests().catch((err) => {
    console.error('❌ Contact Us test failed:', err);
    process.exit(1);
});

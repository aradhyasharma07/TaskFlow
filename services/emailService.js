// ==============================================================================
// Phase 40A: Multi-Provider Email Delivery Service (SMTP + Brevo HTTPS API)
// File: services/emailService.js
//
// PROVIDERS:
//   - smtp  (default, backward-compatible Nodemailer SMTP)
//   - brevo (Brevo transactional HTTPS API: POST https://api.brevo.com/v3/smtp/email)
//
// SECURITY & RELIABILITY:
//   - Never silently falls back to SMTP when EMAIL_PROVIDER=brevo.
//   - Enforces bounded timeouts for both SMTP and Brevo HTTPS requests.
//   - Sanitizes errors before logging; never logs API keys, passwords, OTPs,
//     email content, authorization headers, or raw provider responses.
//   - Avoids automatic retries inside sendEmail so OTP emails are not duplicated.
// ==============================================================================

const crypto = require('crypto');
const nodemailer = require('nodemailer');
const { OAuth2Client } = require('google-auth-library');

const BREVO_API_ENDPOINT = 'https://api.brevo.com/v3/smtp/email';
const GMAIL_SEND_ENDPOINT = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';
const SUPPORTED_PROVIDERS = ['smtp', 'brevo', 'gmail'];

function escapeHtml(value) {
    return String(value || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function getEmailProvider() {
    const raw = String(process.env.EMAIL_PROVIDER || 'smtp').trim().toLowerCase();
    const provider = raw || 'smtp';
    if (!SUPPORTED_PROVIDERS.includes(provider)) {
        const err = new Error('Email delivery provider is misconfigured.');
        err.statusCode = 503;
        throw err;
    }
    return provider;
}

function getSmtpConfig() {
    const host = process.env.SMTP_HOST;
    const port = Number(process.env.SMTP_PORT);
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASS;
    const fromName = process.env.SMTP_FROM_NAME || 'TaskFlow';

    if (!host || !port || !user || !pass) {
        const err = new Error('Email delivery service is not configured.');
        err.statusCode = 503;
        throw err;
    }

    const secureRaw = String(process.env.SMTP_SECURE || '').trim().toLowerCase();
    const secure = secureRaw === 'true' ? true : secureRaw === 'false' ? false : port === 465;

    return {
        host: host.trim(),
        port,
        secure,
        user: user.trim(),
        pass,
        fromName: fromName.trim(),
        connectionTimeout: Number(process.env.SMTP_CONNECTION_TIMEOUT_MS) || 10000,
        greetingTimeout: Number(process.env.SMTP_GREETING_TIMEOUT_MS) || 10000,
        socketTimeout: Number(process.env.SMTP_SOCKET_TIMEOUT_MS) || 15000
    };
}

function getBrevoConfig() {
    const apiKey = String(process.env.BREVO_API_KEY || '').trim();
    const senderEmail = String(process.env.BREVO_SENDER_EMAIL || '').trim();
    const senderName = String(process.env.BREVO_SENDER_NAME || 'TaskFlow').trim() || 'TaskFlow';
    const rawTimeout = Number(process.env.BREVO_TIMEOUT_MS);
    const timeoutMs = Number.isFinite(rawTimeout) && rawTimeout > 0 ? Math.floor(rawTimeout) : 10000;

    if (!apiKey || !senderEmail || !/^\S+@\S+\.\S+$/.test(senderEmail)) {
        const err = new Error('Brevo email delivery service is not configured.');
        err.statusCode = 503;
        throw err;
    }

    return {
        apiKey,
        senderEmail,
        senderName,
        timeoutMs
    };
}

function getGmailConfig() {
    const clientId = String(process.env.GMAIL_CLIENT_ID || '').trim();
    const clientSecret = String(process.env.GMAIL_CLIENT_SECRET || '').trim();
    const refreshToken = String(process.env.GMAIL_REFRESH_TOKEN || '').trim();
    const senderEmail = String(process.env.GMAIL_SENDER_EMAIL || '').trim();
    const senderName = String(process.env.GMAIL_SENDER_NAME || 'TaskFlow').trim() || 'TaskFlow';
    const rawTimeout = Number(process.env.GMAIL_TIMEOUT_MS);
    const timeoutMs = Number.isFinite(rawTimeout) && rawTimeout > 0 ? Math.floor(rawTimeout) : 10000;

    if (!clientId || !clientSecret || !refreshToken || !senderEmail || !/^\S+@\S+\.\S+$/.test(senderEmail)) {
        const err = new Error('Gmail API email delivery service is not configured.');
        err.statusCode = 503;
        throw err;
    }

    return {
        clientId,
        clientSecret,
        refreshToken,
        senderEmail,
        senderName,
        timeoutMs
    };
}

function assertSafeHeaderValue(value, fieldName) {
    const str = String(value ?? '');
    if (/[\r\n]/.test(str)) {
        const err = new Error(`Invalid email header value in ${fieldName}.`);
        err.statusCode = 400;
        throw err;
    }
    return str.trim();
}

function encodeMimeSubject(subject) {
    const safe = assertSafeHeaderValue(subject, 'subject');
    if (/^[\x20-\x7E]*$/.test(safe)) {
        return safe;
    }
    return `=?UTF-8?B?${Buffer.from(safe, 'utf8').toString('base64')}?=`;
}

function buildRawMimeMessage({ fromName, fromEmail, to, replyTo = '', subject, text, html }) {
    const safeFromEmail = assertSafeHeaderValue(fromEmail, 'senderEmail');
    const safeFromName = assertSafeHeaderValue(fromName, 'senderName').replace(/"/g, '');
    const safeTo = assertSafeHeaderValue(to, 'to');
    const safeReplyTo = replyTo ? assertSafeHeaderValue(replyTo, 'replyTo') : '';
    const encodedSubject = encodeMimeSubject(subject);
    const boundary = `taskflow_${crypto.randomBytes(12).toString('hex')}`;

    const lines = [
        `From: "${safeFromName}" <${safeFromEmail}>`,
        `To: ${safeTo}`,
        ...(safeReplyTo ? [`Reply-To: ${safeReplyTo}`] : []),
        `Subject: ${encodedSubject}`,
        'MIME-Version: 1.0',
        `Content-Type: multipart/alternative; boundary="${boundary}"`,
        '',
        `--${boundary}`,
        'Content-Type: text/plain; charset="UTF-8"',
        'Content-Transfer-Encoding: 7bit',
        '',
        String(text || ''),
        '',
        `--${boundary}`,
        'Content-Type: text/html; charset="UTF-8"',
        'Content-Transfer-Encoding: 7bit',
        '',
        String(html || ''),
        '',
        `--${boundary}--`,
        ''
    ];

    return Buffer.from(lines.join('\r\n'), 'utf8').toString('base64url');
}

function buildTransportOptions(cfg) {
    return {
        host: cfg.host,
        port: cfg.port,
        secure: cfg.secure,
        requireTLS: !cfg.secure,
        connectionTimeout: cfg.connectionTimeout,
        greetingTimeout: cfg.greetingTimeout,
        socketTimeout: cfg.socketTimeout,
        tls: {
            minVersion: 'TLSv1.2'
        },
        auth: {
            user: cfg.user,
            pass: cfg.pass
        }
    };
}

function sanitizeSmtpError(err, cfg = null) {
    let msg = (err && err.message) ? String(err.message) : 'Unknown email delivery error';

    if (cfg) {
        if (cfg.pass) msg = msg.split(cfg.pass).join('***');
        if (cfg.apiKey) msg = msg.split(cfg.apiKey).join('[REDACTED_API_KEY]');
        if (cfg.clientSecret) msg = msg.split(cfg.clientSecret).join('[REDACTED_CLIENT_SECRET]');
        if (cfg.refreshToken) msg = msg.split(cfg.refreshToken).join('[REDACTED_REFRESH_TOKEN]');
        if (cfg.accessToken) msg = msg.split(cfg.accessToken).join('[REDACTED_ACCESS_TOKEN]');
        if (cfg.user) {
            msg = msg.split(cfg.user).join('[REDACTED_SMTP_USER]');
            const b64Auth = Buffer.from(`\u0000${cfg.user}\u0000${cfg.pass || ''}`).toString('base64');
            if (b64Auth) msg = msg.split(b64Auth).join('[REDACTED_AUTH]');
        }
    }

    msg = msg.replace(/AUTH\s+(PLAIN|LOGIN)\s+[A-Za-z0-9+/=]+/gi, 'AUTH $1 [REDACTED]');
    msg = msg.replace(/xkeysib-[A-Za-z0-9-]+/gi, '[REDACTED_BREVO_KEY]');
    msg = msg.replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED_TOKEN]');
    return msg;
}

function createTransporter() {
    const cfg = getSmtpConfig();
    const transporter = nodemailer.createTransport(buildTransportOptions(cfg));
    return { transporter, cfg };
}

async function sendViaSmtp({ to, replyTo = '', subject, text, html }) {
    const { transporter, cfg } = createTransporter();

    try {
        const info = await transporter.sendMail({
            from: `"${cfg.fromName}" <${cfg.user}>`,
            to,
            ...(replyTo ? { replyTo: assertSafeHeaderValue(replyTo, 'replyTo') } : {}),
            subject,
            text,
            html
        });

        if (!info || !Array.isArray(info.accepted) || info.accepted.length === 0) {
            throw new Error('Mail server accepted 0 recipients');
        }

        return {
            provider: 'smtp',
            accepted: true,
            status: 'accepted_by_provider',
            messageId: info.messageId || null
        };
    } catch (error) {
        console.error('❌ [SMTP Delivery Failed]:', sanitizeSmtpError(error, cfg));
        const err = new Error('Unable to deliver email. Please try again later.');
        err.statusCode = 503;
        throw err;
    }
}

async function sendViaBrevo({ to, recipientName, replyTo = '', subject, text, html }) {
    const cfg = getBrevoConfig();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), cfg.timeoutMs);

    const payload = {
        sender: {
            name: cfg.senderName,
            email: cfg.senderEmail
        },
        to: [
            {
                email: to,
                ...(recipientName ? { name: recipientName } : {})
            }
        ],
        ...(replyTo ? { replyTo: { email: assertSafeHeaderValue(replyTo, 'replyTo') } } : {}),
        subject,
        htmlContent: html,
        textContent: text
    };

    try {
        const res = await fetch(BREVO_API_ENDPOINT, {
            method: 'POST',
            headers: {
                'api-key': cfg.apiKey,
                'Content-Type': 'application/json',
                Accept: 'application/json'
            },
            body: JSON.stringify(payload),
            signal: controller.signal
        });

        if (res.status === 401 || res.status === 403) {
            console.error(`❌ [Brevo Auth Error]: HTTP ${res.status}`);
            const err = new Error('Email provider authentication failed.');
            err.statusCode = 503;
            throw err;
        }

        if (res.status === 429) {
            console.error('❌ [Brevo Rate Limit]: HTTP 429');
            const err = new Error('Email delivery rate limit reached. Please try again shortly.');
            err.statusCode = 503;
            throw err;
        }

        if (!res.ok) {
            console.error(`❌ [Brevo API Error]: HTTP ${res.status}`);
            const err = new Error('Unable to deliver email via provider. Please try again later.');
            err.statusCode = 503;
            throw err;
        }

        const data = await res.json().catch(() => ({}));
        return {
            provider: 'brevo',
            accepted: true,
            status: 'accepted_by_provider',
            messageId: data && data.messageId ? String(data.messageId) : null
        };
    } catch (error) {
        if (error && error.statusCode) {
            throw error;
        }
        if (error && error.name === 'AbortError') {
            console.error(`❌ [Brevo Timeout]: Request exceeded ${cfg.timeoutMs}ms`);
            const err = new Error('Email delivery request timed out. Please try again later.');
            err.statusCode = 504;
            throw err;
        }
        console.error('❌ [Brevo Network Error]:', sanitizeSmtpError(error, cfg));
        const err = new Error('Unable to reach email delivery service. Please try again later.');
        err.statusCode = 503;
        throw err;
    } finally {
        clearTimeout(timer);
    }
}

async function sendViaGmail({ to, replyTo = '', subject, text, html }) {
    const cfg = getGmailConfig();
    const raw = buildRawMimeMessage({
        fromName: cfg.senderName,
        fromEmail: cfg.senderEmail,
        to,
        replyTo,
        subject,
        text,
        html
    });

    const oauth2Client = new OAuth2Client(cfg.clientId, cfg.clientSecret);
    oauth2Client.setCredentials({ refresh_token: cfg.refreshToken });

    let accessToken;
    try {
        const tokenResponse = await oauth2Client.getAccessToken();
        accessToken = typeof tokenResponse === 'string' ? tokenResponse : tokenResponse?.token;
        if (!accessToken) {
            throw new Error('Failed to obtain Gmail OAuth access token');
        }
    } catch (authErr) {
        console.error('❌ [Gmail OAuth Refresh Error]:', sanitizeSmtpError(authErr, cfg));
        const err = new Error('Unable to authenticate with Gmail delivery service. Please try again later.');
        err.statusCode = 503;
        throw err;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), cfg.timeoutMs);

    try {
        const res = await fetch(GMAIL_SEND_ENDPOINT, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
                Accept: 'application/json'
            },
            body: JSON.stringify({ raw }),
            signal: controller.signal
        });

        if (res.status === 401 || res.status === 403) {
            console.error(`❌ [Gmail API Auth Error]: HTTP ${res.status}`);
            const err = new Error('Gmail email provider authentication failed.');
            err.statusCode = 503;
            throw err;
        }

        if (res.status === 429) {
            console.error('❌ [Gmail API Rate Limit]: HTTP 429');
            const err = new Error('Email delivery rate limit reached. Please try again shortly.');
            err.statusCode = 503;
            throw err;
        }

        if (!res.ok) {
            console.error(`❌ [Gmail API Error]: HTTP ${res.status}`);
            const err = new Error('Unable to deliver email via Gmail API. Please try again later.');
            err.statusCode = 503;
            throw err;
        }

        const data = await res.json().catch(() => ({}));
        return {
            provider: 'gmail',
            accepted: true,
            status: 'accepted_by_provider',
            messageId: data && data.id ? String(data.id) : null
        };
    } catch (error) {
        if (error && error.statusCode) {
            throw error;
        }
        if (error && error.name === 'AbortError') {
            console.error(`❌ [Gmail API Timeout]: Request exceeded ${cfg.timeoutMs}ms`);
            const err = new Error('Email delivery request timed out. Please try again later.');
            err.statusCode = 504;
            throw err;
        }
        console.error('❌ [Gmail API Network Error]:', sanitizeSmtpError(error, { ...cfg, accessToken }));
        const err = new Error('Unable to reach Gmail delivery service. Please try again later.');
        err.statusCode = 503;
        throw err;
    } finally {
        clearTimeout(timer);
    }
}

/**
 * Reusable provider-aware email dispatcher (usable by OTP, Welcome, and future Forgot Password).
 */
async function sendEmail({ to, recipientName = '', replyTo = '', subject, text, html }) {
    const provider = getEmailProvider();
    if (provider === 'brevo') {
        return await sendViaBrevo({ to, recipientName, replyTo, subject, text, html });
    }
    if (provider === 'gmail') {
        return await sendViaGmail({ to, replyTo, subject, text, html });
    }
    return await sendViaSmtp({ to, replyTo, subject, text, html });
}

/**
 * Sends a 6-digit verification OTP to the student's email address.
 */
async function sendOtpEmail({ to, name, otp, purpose, expiryMinutes }) {
    const actionLabel =
        purpose === 'register'
            ? 'complete your registration'
            : purpose === 'google'
              ? 'complete your Google Sign-In'
              : 'complete your sign-in';

    const safeName = (name || 'Student').replace(/[<>]/g, '');

    const text = [
        `Hello ${safeName},`,
        '',
        `Your TaskFlow verification code to ${actionLabel} is: ${otp}`,
        '',
        `This code expires in ${expiryMinutes} minutes. Do not share it with anyone.`,
        '',
        'If you did not request this code, you can safely ignore this email.'
    ].join('\n');

    const html = `
        <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 10px;">
            <h2 style="color: #4f46e5; margin-top: 0;">TaskFlow Verification Code</h2>
            <p>Hello ${safeName},</p>
            <p>Use the one-time code below to ${actionLabel}:</p>
            <div style="font-size: 28px; font-weight: bold; letter-spacing: 6px; text-align: center; padding: 16px; margin: 20px 0; background: #f3f4f6; border-radius: 8px; color: #111827;">
                ${otp}
            </div>
            <p style="color: #4b5563; font-size: 14px;">
                This code expires in <strong>${expiryMinutes} minutes</strong> and can only be used once.
            </p>
            <p style="color: #6b7280; font-size: 12px; margin-top: 24px;">
                If you did not request this verification code, please ignore this email.
            </p>
        </div>
    `;

    return await sendEmail({
        to,
        recipientName: safeName,
        subject: `TaskFlow Verification Code (Expires in ${expiryMinutes} min)`,
        text,
        html
    });
}

/**
 * Verifies SMTP connectivity and sends a test email to the configured SMTP_USER.
 */
async function sendSmtpTestEmail() {
    const { transporter, cfg } = createTransporter();
    try {
        await transporter.verify();

        const info = await transporter.sendMail({
            from: `"${cfg.fromName}" <${cfg.user}>`,
            to: cfg.user,
            subject: 'TaskFlow SMTP Delivery Verification',
            text: `TaskFlow SMTP verification succeeded at ${new Date().toISOString()}.`,
            html: `<p>TaskFlow SMTP verification succeeded at <strong>${new Date().toISOString()}</strong>.</p>`
        });

        const acceptedCount = Array.isArray(info.accepted) ? info.accepted.length : 0;
        if (acceptedCount === 0) {
            throw new Error('SMTP server did not accept the recipient address.');
        }

        return {
            messageId: info.messageId,
            acceptedCount
        };
    } catch (error) {
        const safeMsg = sanitizeSmtpError(error, cfg);
        console.error('❌ [SMTP Test Failed]:', safeMsg);
        throw new Error(safeMsg);
    }
}

/**
 * Sends a personalized welcome email after a student's first verified sign-in.
 */
async function sendWelcomeEmail({ to, name, authProvider }) {
    const rawName = (name && typeof name === 'string' && name.trim()) ? name.trim() : 'Student';
    const plainName = rawName.replace(/[\r\n<>]/g, '');
    const htmlName = escapeHtml(rawName);
    const providerLabel = authProvider === 'google' ? 'Google Sign-In' : 'Email & Password';

    const text = [
        `Welcome to TaskFlow, ${plainName}!`,
        '',
        'Your student account has been verified and is ready to use.',
        `Sign-in method: ${providerLabel} (protected with Email OTP)`,
        '',
        'With TaskFlow, you can:',
        '- Organize academic assignments and deadlines',
        '- Track upcoming tasks on your Academic Calendar',
        '- Review your persistent Activity History and Productivity Analytics',
        '',
        'Wishing you a productive semester!',
        'The TaskFlow Team'
    ].join('\n');

    const html = `
        <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 12px; color: #1f2937;">
            <h2 style="color: #4f46e5; margin-top: 0;">Welcome to TaskFlow, ${htmlName}!</h2>
            <p style="line-height: 1.6;">
                Your student account is now verified and ready. You signed up using <strong>${escapeHtml(providerLabel)}</strong> with Email OTP protection.
            </p>
            <div style="background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 16px; margin: 20px 0;">
                <p style="margin: 0 0 8px 0; font-weight: bold; color: #111827;">What you can do in TaskFlow:</p>
                <ul style="margin: 0; padding-left: 20px; line-height: 1.7; color: #374151;">
                    <li>Organize coursework, priorities, and due dates</li>
                    <li>Visualize deadlines in your Academic Calendar</li>
                    <li>Track progress with Activity History and Analytics</li>
                </ul>
            </div>
            <p style="color: #4b5563; font-size: 14px; margin-bottom: 0;">
                Wishing you a productive semester,<br />
                <strong>The TaskFlow Team</strong>
            </p>
        </div>
    `;

    return await sendEmail({
        to,
        recipientName: plainName,
        subject: 'Welcome to TaskFlow — Your Student Workspace is Ready',
        text,
        html
    });
}

function getContactRecipientEmail() {
    const recipient = (process.env.CONTACT_RECIPIENT_EMAIL || '').trim();
    if (!recipient || !/^[^\s@<>()[\]\\,;:\s"]+@[^\s@<>()[\]\\,;:\s"]+\.[^\s@<>()[\]\\,;:\s"]{2,}$/.test(recipient)) {
        const err = new Error('Contact inbox is not configured. Please try again later.');
        err.statusCode = 503;
        throw err;
    }
    return assertSafeHeaderValue(recipient, 'CONTACT_RECIPIENT_EMAIL');
}

async function sendContactNotificationEmail({ name, email, subject, message }) {
    const recipientEmail = getContactRecipientEmail();
    const safeName = assertSafeHeaderValue(name, 'name');
    const safeEmail = assertSafeHeaderValue(email, 'email');
    const safeSubject = assertSafeHeaderValue(subject, 'subject');
    const safeMessage = String(message || '').trim();

    const text = [
        'New Contact Form Submission — TaskFlow',
        '',
        `Name: ${safeName}`,
        `Email: ${safeEmail}`,
        `Subject: ${safeSubject}`,
        '',
        'Message:',
        safeMessage
    ].join('\n');

    const html = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 12px; color: #1f2937;">
            <h2 style="color: #4f46e5; margin-top: 0;">New Contact Message — TaskFlow</h2>
            <p style="margin: 6px 0;"><strong>Name:</strong> ${escapeHtml(safeName)}</p>
            <p style="margin: 6px 0;"><strong>Email:</strong> ${escapeHtml(safeEmail)}</p>
            <p style="margin: 6px 0;"><strong>Subject:</strong> ${escapeHtml(safeSubject)}</p>
            <div style="background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 14px; margin-top: 16px; white-space: pre-wrap; line-height: 1.6;">${escapeHtml(safeMessage)}</div>
        </div>
    `;

    return await sendEmail({
        to: recipientEmail,
        recipientName: 'TaskFlow Support',
        replyTo: safeEmail,
        subject: `[TaskFlow Contact] ${safeSubject}`,
        text,
        html
    });
}

async function sendContactConfirmationEmail({ to, name, subject, message }) {
    const safeEmail = assertSafeHeaderValue(to, 'email');
    const safeName = assertSafeHeaderValue(name || 'there', 'name');
    const safeSubject = assertSafeHeaderValue(subject, 'subject');
    const summaryMessage = String(message || '').trim().slice(0, 600);

    const text = [
        `Hello ${safeName},`,
        '',
        'Thank you for contacting TaskFlow.',
        'Your message has been received by our team.',
        '',
        `Subject: ${safeSubject}`,
        'Message summary:',
        summaryMessage,
        '',
        'Best regards,',
        'The TaskFlow Team'
    ].join('\n');

    const html = `
        <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 12px; color: #1f2937;">
            <h2 style="color: #4f46e5; margin-top: 0;">We received your message</h2>
            <p>Hello ${escapeHtml(safeName)},</p>
            <p>Thank you for contacting TaskFlow. Your message has been received.</p>
            <div style="background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 14px; margin: 16px 0;">
                <p style="margin: 0 0 8px 0;"><strong>Subject:</strong> ${escapeHtml(safeSubject)}</p>
                <p style="margin: 0; white-space: pre-wrap; color: #374151;">${escapeHtml(summaryMessage)}</p>
            </div>
            <p style="color: #6b7280; font-size: 13px; margin-bottom: 0;">The TaskFlow Team</p>
        </div>
    `;

    return await sendEmail({
        to: safeEmail,
        recipientName: safeName,
        subject: 'We received your message | TaskFlow',
        text,
        html
    });
}

module.exports = {
    BREVO_API_ENDPOINT,
    GMAIL_SEND_ENDPOINT,
    escapeHtml,
    getEmailProvider,
    getSmtpConfig,
    getBrevoConfig,
    getGmailConfig,
    getContactRecipientEmail,
    buildRawMimeMessage,
    buildTransportOptions,
    sanitizeSmtpError,
    sendEmail,
    sendOtpEmail,
    sendWelcomeEmail,
    sendContactNotificationEmail,
    sendContactConfirmationEmail,
    sendSmtpTestEmail
};

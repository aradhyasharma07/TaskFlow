// ==============================================================================
// Phase 2C (Hardened): Reusable Nodemailer Email Service
// File: services/emailService.js
//
// SECURITY:
//   - Uses SMTP environment variables (SMTP_HOST, SMTP_PORT, SMTP_SECURE,
//     SMTP_USER, SMTP_PASS, SMTP_FROM_NAME).
//   - Enforces connection, greeting, and socket timeouts.
//   - Requires TLS (requireTLS: true) when not using implicit TLS (secure: false).
//   - Fails if SMTP server accepts zero recipients.
//   - Sanitizes SMTP errors before logging; never logs OTPs or credentials.
// ==============================================================================

const nodemailer = require('nodemailer');

function escapeHtml(value) {
    return String(value || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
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
    let msg = (err && err.message) ? String(err.message) : 'Unknown SMTP error';

    if (cfg) {
        if (cfg.pass) msg = msg.split(cfg.pass).join('***');
        if (cfg.user) {
            msg = msg.split(cfg.user).join('[REDACTED_SMTP_USER]');
            const b64Auth = Buffer.from(`\u0000${cfg.user}\u0000${cfg.pass || ''}`).toString('base64');
            if (b64Auth) msg = msg.split(b64Auth).join('[REDACTED_AUTH]');
        }
    }

    // Scrub any standard SMTP auth / credential patterns
    msg = msg.replace(/AUTH\s+(PLAIN|LOGIN)\s+[A-Za-z0-9+/=]+/gi, 'AUTH $1 [REDACTED]');
    return msg;
}

function createTransporter() {
    const cfg = getSmtpConfig();
    const transporter = nodemailer.createTransport(buildTransportOptions(cfg));
    return { transporter, cfg };
}

/**
 * Sends a 6-digit verification OTP to the student's email address.
 */
async function sendOtpEmail({ to, name, otp, purpose, expiryMinutes }) {
    const { transporter, cfg } = createTransporter();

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

    try {
        const info = await transporter.sendMail({
            from: `"${cfg.fromName}" <${cfg.user}>`,
            to,
            subject: `TaskFlow Verification Code (Expires in ${expiryMinutes} min)`,
            text,
            html
        });

        if (!info || !Array.isArray(info.accepted) || info.accepted.length === 0) {
            throw new Error('Mail server accepted 0 recipients');
        }
    } catch (error) {
        console.error('❌ [SMTP Delivery Failed]:', sanitizeSmtpError(error, cfg));
        const err = new Error('Unable to deliver verification email. Please try again later.');
        err.statusCode = 503;
        throw err;
    }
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
    const { transporter, cfg } = createTransporter();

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

    try {
        const info = await transporter.sendMail({
            from: `"${cfg.fromName}" <${cfg.user}>`,
            to,
            subject: 'Welcome to TaskFlow — Your Student Workspace is Ready',
            text,
            html
        });

        if (!info || !Array.isArray(info.accepted) || info.accepted.length === 0) {
            throw new Error('Mail server accepted 0 recipients');
        }
    } catch (error) {
        const safeMsg = sanitizeSmtpError(error, cfg);
        console.error('❌ [Welcome Email Delivery Failed]:', safeMsg);
        const err = new Error('Unable to deliver welcome email.');
        err.statusCode = 503;
        throw err;
    }
}

module.exports = {
    escapeHtml,
    getSmtpConfig,
    buildTransportOptions,
    sanitizeSmtpError,
    sendOtpEmail,
    sendWelcomeEmail,
    sendSmtpTestEmail
};

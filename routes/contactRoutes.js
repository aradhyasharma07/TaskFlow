// ==============================================================================
// Public Contact Us Route (Rate-Limited, Validated, Anti-Spam Protected)
// File: routes/contactRoutes.js
// ==============================================================================

const crypto = require('crypto');
const express = require('express');
const { createRateLimiter } = require('../middleware/rateLimiter');
const {
    sendContactNotificationEmail,
    sendContactConfirmationEmail
} = require('../services/emailService');

const router = express.Router();

const EMAIL_REGEX = /^[^\s@<>()[\]\\,;:\s"]+@[^\s@<>()[\]\\,;:\s"]+\.[^\s@<>()[\]\\,;:\s"]{2,}$/;
const DUPLICATE_WINDOW_MS = 2 * 60 * 1000;
const CONFIRM_WINDOW_MS = 15 * 60 * 1000;
const CONFIRM_MAX_PER_EMAIL = 3;

const recentSubmissions = new Map();
const confirmCooldowns = new Map();

const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [key, expiresAt] of recentSubmissions.entries()) {
        if (now >= expiresAt) recentSubmissions.delete(key);
    }
    for (const [key, entry] of confirmCooldowns.entries()) {
        if (now >= entry.resetAt) confirmCooldowns.delete(key);
    }
}, 60 * 1000);
if (typeof cleanupTimer.unref === 'function') cleanupTimer.unref();

const contactRateLimiter = createRateLimiter({
    namespace: 'contact',
    windowMs: Number(process.env.CONTACT_RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
    maxRequests: Number(process.env.CONTACT_RATE_LIMIT_MAX) || 5,
    message: 'Too many contact requests. Please wait a few minutes before trying again.'
});

function sanitizeSingleLine(value) {
    return String(value ?? '')
        .replace(/[\r\n\t\u0000-\u001F\u007F]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function sanitizeMessageBody(value) {
    return String(value ?? '')
        .replace(/\r\n/g, '\n')
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
        .trim();
}

function canSendConfirmation(email) {
    const now = Date.now();
    const key = email.toLowerCase();
    let entry = confirmCooldowns.get(key);
    if (!entry || now >= entry.resetAt) {
        entry = { count: 0, resetAt: now + CONFIRM_WINDOW_MS };
        confirmCooldowns.set(key, entry);
    }
    if (entry.count >= CONFIRM_MAX_PER_EMAIL) {
        return false;
    }
    entry.count += 1;
    return true;
}

router.post(
    '/',
    express.json({ limit: '16kb' }),
    contactRateLimiter,
    async (req, res, next) => {
        try {
            const body = req.body;
            if (!body || typeof body !== 'object' || Array.isArray(body)) {
                return res.status(400).json({ success: false, error: 'Invalid request payload.' });
            }

            const name = sanitizeSingleLine(body.name);
            const email = sanitizeSingleLine(body.email).toLowerCase();
            const subject = sanitizeSingleLine(body.subject);
            const message = sanitizeMessageBody(body.message);

            if (!name || name.length < 2 || name.length > 100) {
                return res.status(400).json({
                    success: false,
                    error: 'Name must be between 2 and 100 characters.'
                });
            }

            if (!email || email.length > 254 || !EMAIL_REGEX.test(email)) {
                return res.status(400).json({
                    success: false,
                    error: 'Please enter a valid email address.'
                });
            }

            if (!subject || subject.length < 3 || subject.length > 150) {
                return res.status(400).json({
                    success: false,
                    error: 'Subject must be between 3 and 150 characters.'
                });
            }

            if (!message || message.length < 10 || message.length > 2000) {
                return res.status(400).json({
                    success: false,
                    error: 'Message must be between 10 and 2000 characters.'
                });
            }

            const fingerprint = crypto
                .createHash('sha256')
                .update(`${email}|${subject}|${message}`)
                .digest('hex');
            const now = Date.now();
            const existingExpiry = recentSubmissions.get(fingerprint);
            if (existingExpiry && now < existingExpiry) {
                return res.status(429).json({
                    success: false,
                    error: 'This message was already submitted recently. Please wait before sending again.'
                });
            }

            // Step A: Primary delivery to configured CONTACT_RECIPIENT_EMAIL
            await sendContactNotificationEmail({ name, email, subject, message });
            recentSubmissions.set(fingerprint, now + DUPLICATE_WINDOW_MS);

            // Step B: Visitor confirmation email (never fails/resends primary if confirmation errors)
            let confirmationSent = false;
            if (canSendConfirmation(email)) {
                try {
                    await sendContactConfirmationEmail({
                        to: email,
                        name,
                        subject,
                        message
                    });
                    confirmationSent = true;
                } catch (confirmErr) {
                    console.error('⚠️ [Contact Confirmation Failed]:', confirmErr.message);
                }
            }

            return res.status(200).json({
                success: true,
                message: 'Your message has been sent successfully.',
                confirmationSent
            });
        } catch (err) {
            return next(err);
        }
    }
);

router.resetAntiSpamStores = () => {
    recentSubmissions.clear();
    confirmCooldowns.clear();
    if (typeof contactRateLimiter.reset === 'function') {
        contactRateLimiter.reset();
    }
};

module.exports = router;

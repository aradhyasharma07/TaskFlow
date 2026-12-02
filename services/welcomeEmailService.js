// ==============================================================================
// Phase 5A: Mandatory Welcome Email Orchestration Service
// File: services/welcomeEmailService.js
//
// SECURITY & RELIABILITY:
//   - Only sends to accounts with welcomeEmail.status in ['pending', 'failed']
//     (never retroactively emails pre-Phase-5A verified users).
//   - Uses atomic MongoDB claim ('pending'|'failed' -> 'sending') to prevent
//     duplicate sends from concurrent requests or OTP replay.
//   - Enforces bounded retries (default max 3 attempts).
//   - Never throws to callers: welcome email failure never blocks OTP login.
// ==============================================================================

const User = require('../models/User');
const emailService = require('./emailService');

function getMaxWelcomeAttempts() {
    const val = Number(process.env.WELCOME_EMAIL_MAX_ATTEMPTS);
    return Number.isFinite(val) && val > 0 ? Math.floor(val) : 3;
}

function getStaleSendingMs() {
    const val = Number(process.env.WELCOME_EMAIL_STALE_SENDING_MS);
    return Number.isFinite(val) && val > 0 ? val : 5 * 60 * 1000;
}

async function sendWelcomeEmailIfEligible(user) {
    if (!user || !user._id) {
        return { sent: false, skipped: true };
    }

    const maxAttempts = getMaxWelcomeAttempts();
    const now = new Date();
    const staleBefore = new Date(now.getTime() - getStaleSendingMs());

    try {
        const claimed = await User.findOneAndUpdate(
            {
                _id: user._id,
                'welcomeEmail.attempts': { $lt: maxAttempts },
                $or: [
                    { 'welcomeEmail.status': { $in: ['pending', 'failed'] } },
                    {
                        'welcomeEmail.status': 'sending',
                        $or: [
                            { 'welcomeEmail.lastAttemptAt': { $lt: staleBefore } },
                            { 'welcomeEmail.lastAttemptAt': null }
                        ]
                    }
                ]
            },
            {
                $set: {
                    'welcomeEmail.status': 'sending',
                    'welcomeEmail.lastAttemptAt': now
                },
                $inc: { 'welcomeEmail.attempts': 1 }
            },
            { returnDocument: 'after' }
        );

        if (!claimed) {
            return { sent: false, skipped: true };
        }

        try {
            await emailService.sendWelcomeEmail({
                to: claimed.email,
                name: claimed.name,
                authProvider: claimed.authProvider
            });

            await User.updateOne(
                { _id: claimed._id, 'welcomeEmail.status': 'sending' },
                {
                    $set: {
                        'welcomeEmail.status': 'sent',
                        'welcomeEmail.sentAt': new Date(),
                        'welcomeEmail.lastError': null
                    }
                }
            );

            return { sent: true };
        } catch (sendErr) {
            const safeError = String(sendErr?.message || 'Welcome email delivery failed').slice(0, 200);
            await User.updateOne(
                { _id: claimed._id, 'welcomeEmail.status': 'sending' },
                {
                    $set: {
                        'welcomeEmail.status': 'failed',
                        'welcomeEmail.lastError': safeError
                    }
                }
            ).catch(() => {});

            return { sent: false, error: safeError };
        }
    } catch (dbErr) {
        console.error('⚠️ [Welcome Email State Error]:', dbErr.message);
        return { sent: false, error: 'Welcome email state update failed' };
    }
}

module.exports = {
    sendWelcomeEmailIfEligible,
    getMaxWelcomeAttempts
};

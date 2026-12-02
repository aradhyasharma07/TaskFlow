// ==============================================================================
// Phase 2C (Hardened): Cryptographic Email OTP Challenge Service
// File: services/otpService.js
//
// SECURITY:
//   - Requires dedicated OTP_HMAC_SECRET (no fallback to JWT_SECRET).
//   - DB-level partial unique index + retry guard enforces 1 active challenge/user.
//   - Challenge version + validated otpHash in atomic consumption filter prevents
//     stale OTP acceptance during concurrent resend/verify.
//   - Atomic pipeline updates for per-account issue & failure counters.
//   - Conditional otpSecurity reset bound to activeChallengeId.
//   - Bounded absolute sessionExpiresAt & accurate current-time expiry checks.
// ==============================================================================

const crypto = require('crypto');
const mongoose = require('mongoose');
const OtpChallenge = require('../models/OtpChallenge');
const User = require('../models/User');
const emailService = require('./emailService');
const { generateOtpSessionToken, verifyOtpSessionToken } = require('../middleware/auth');

function getOtpExpiryMinutes() {
    const val = Number(process.env.OTP_EXPIRY_MINUTES);
    return Number.isFinite(val) && val > 0 ? val : 5;
}

function getOtpMaxAttempts() {
    const val = Number(process.env.OTP_MAX_ATTEMPTS);
    return Number.isFinite(val) && val > 0 ? Math.floor(val) : 5;
}

function getOtpResendCooldownSeconds() {
    const val = Number(process.env.OTP_RESEND_COOLDOWN_SECONDS);
    return Number.isFinite(val) && val >= 0 ? val : 60;
}

function getOtpMaxResends() {
    const val = Number(process.env.OTP_MAX_RESENDS);
    return Number.isFinite(val) && val >= 0 ? Math.floor(val) : 5;
}

function getOtpSessionMaxMinutes() {
    const val = Number(process.env.OTP_SESSION_MAX_MINUTES);
    const expiry = getOtpExpiryMinutes();
    return Number.isFinite(val) && val >= expiry ? val : Math.max(expiry * 3, 15);
}

function getAccountWindowMs() {
    const mins = Number(process.env.OTP_ACCOUNT_WINDOW_MINUTES);
    return (Number.isFinite(mins) && mins > 0 ? mins : 15) * 60 * 1000;
}

function getAccountMaxIssues() {
    const val = Number(process.env.OTP_ACCOUNT_MAX_ISSUES);
    return Number.isFinite(val) && val > 0 ? Math.floor(val) : 5;
}

function getAccountMaxFailures() {
    const val = Number(process.env.OTP_ACCOUNT_MAX_FAILURES);
    return Number.isFinite(val) && val > 0 ? Math.floor(val) : 10;
}

function getAccountLockMs() {
    const mins = Number(process.env.OTP_ACCOUNT_LOCK_MINUTES);
    return (Number.isFinite(mins) && mins > 0 ? mins : 15) * 60 * 1000;
}

function getHmacKey() {
    const key = process.env.OTP_HMAC_SECRET;
    if (!key || typeof key !== 'string' || key.trim() === '') {
        const err = new Error('OTP_HMAC_SECRET environment variable is required but not set.');
        err.statusCode = 500;
        throw err;
    }
    return key.trim();
}

function generateSixDigitOtp() {
    return String(crypto.randomInt(0, 1000000)).padStart(6, '0');
}

function computeOtpHmac(challengeId, otp) {
    const key = getHmacKey();
    return crypto.createHmac('sha256', key).update(`${challengeId}:${otp}`).digest('hex');
}

function verifyOtpHmac(challengeId, otp, expectedHex) {
    const candidateHex = computeOtpHmac(challengeId, otp);
    const a = Buffer.from(candidateHex, 'hex');
    const b = Buffer.from(String(expectedHex || ''), 'hex');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
}

function buildError(message, statusCode, extra = {}) {
    const err = new Error(message);
    err.statusCode = statusCode;
    Object.assign(err, extra);
    return err;
}

async function assertAccountNotLocked(userId, now = new Date()) {
    const user = await User.findById(userId).select('otpSecurity');
    if (!user) {
        throw buildError('User account no longer exists.', 404);
    }
    const lockedUntil = user.otpSecurity && user.otpSecurity.lockedUntil;
    if (lockedUntil && lockedUntil.getTime() > now.getTime()) {
        const retryAfterSeconds = Math.ceil((lockedUntil.getTime() - now.getTime()) / 1000);
        throw buildError(
            `Too many OTP requests or failed attempts for this account. Try again in ${retryAfterSeconds}s.`,
            429,
            { retryAfterSeconds }
        );
    }
    return user;
}

/**
 * Atomically checks lock state and increments per-account OTP issuance counter.
 */
async function consumeAccountIssueQuota(userId, now = new Date()) {
    const windowMs = getAccountWindowMs();
    const maxIssues = getAccountMaxIssues();
    const lockMs = getAccountLockMs();
    const windowCutoff = new Date(now.getTime() - windowMs);
    const lockUntilDate = new Date(now.getTime() + lockMs);

    const updated = await User.findOneAndUpdate(
        {
            _id: userId,
            $or: [
                { 'otpSecurity.lockedUntil': null },
                { 'otpSecurity.lockedUntil': { $exists: false } },
                { 'otpSecurity.lockedUntil': { $lte: now } }
            ]
        },
        [
            {
                $set: {
                    _windowExpired: {
                        $or: [
                            { $eq: [{ $ifNull: ['$otpSecurity.windowStart', null] }, null] },
                            { $lte: ['$otpSecurity.windowStart', windowCutoff] }
                        ]
                    }
                }
            },
            {
                $set: {
                    'otpSecurity.windowStart': {
                        $cond: ['$_windowExpired', now, '$otpSecurity.windowStart']
                    },
                    'otpSecurity.issuedInWindow': {
                        $cond: ['$_windowExpired', 1, { $add: [{ $ifNull: ['$otpSecurity.issuedInWindow', 0] }, 1] }]
                    },
                    'otpSecurity.failedAttemptsInWindow': {
                        $cond: ['$_windowExpired', 0, { $ifNull: ['$otpSecurity.failedAttemptsInWindow', 0] }]
                    },
                    'otpSecurity.lockedUntil': {
                        $let: {
                            vars: {
                                nextIssued: {
                                    $cond: ['$_windowExpired', 1, { $add: [{ $ifNull: ['$otpSecurity.issuedInWindow', 0] }, 1] }]
                                }
                            },
                            in: {
                                $cond: [{ $gt: ['$$nextIssued', maxIssues] }, lockUntilDate, null]
                            }
                        }
                    }
                }
            },
            { $unset: '_windowExpired' }
        ],
        { returnDocument: 'after', updatePipeline: true, select: 'otpSecurity' }
    );

    if (!updated) {
        // Either user does not exist or account is already locked
        await assertAccountNotLocked(userId, now);
        throw buildError('Unable to process OTP request.', 429);
    }

    if (updated.otpSecurity && updated.otpSecurity.issuedInWindow > maxIssues) {
        const retryAfterSeconds = Math.ceil(lockMs / 1000);
        throw buildError('OTP issuance limit exceeded for this account. Please try again later.', 429, {
            retryAfterSeconds
        });
    }

    return updated;
}

/**
 * Atomically increments per-account failed OTP attempts and locks if threshold reached.
 */
async function recordAccountVerificationFailure(userId, now = new Date()) {
    const windowMs = getAccountWindowMs();
    const maxFailures = getAccountMaxFailures();
    const lockMs = getAccountLockMs();
    const windowCutoff = new Date(now.getTime() - windowMs);
    const lockUntilDate = new Date(now.getTime() + lockMs);

    return await User.findOneAndUpdate(
        { _id: userId },
        [
            {
                $set: {
                    _windowExpired: {
                        $or: [
                            { $eq: [{ $ifNull: ['$otpSecurity.windowStart', null] }, null] },
                            { $lte: ['$otpSecurity.windowStart', windowCutoff] }
                        ]
                    }
                }
            },
            {
                $set: {
                    'otpSecurity.windowStart': {
                        $cond: ['$_windowExpired', now, '$otpSecurity.windowStart']
                    },
                    'otpSecurity.issuedInWindow': {
                        $cond: ['$_windowExpired', 0, { $ifNull: ['$otpSecurity.issuedInWindow', 0] }]
                    },
                    'otpSecurity.failedAttemptsInWindow': {
                        $cond: ['$_windowExpired', 1, { $add: [{ $ifNull: ['$otpSecurity.failedAttemptsInWindow', 0] }, 1] }]
                    },
                    'otpSecurity.lockedUntil': {
                        $let: {
                            vars: {
                                nextFailures: {
                                    $cond: ['$_windowExpired', 1, { $add: [{ $ifNull: ['$otpSecurity.failedAttemptsInWindow', 0] }, 1] }]
                                },
                                existingLock: { $ifNull: ['$otpSecurity.lockedUntil', null] }
                            },
                            in: {
                                $cond: [
                                    { $gte: ['$$nextFailures', maxFailures] },
                                    {
                                        $cond: [
                                            { $and: [{ $ne: ['$$existingLock', null] }, { $gt: ['$$existingLock', lockUntilDate] }] },
                                            '$$existingLock',
                                            lockUntilDate
                                        ]
                                    },
                                    '$$existingLock'
                                ]
                            }
                        }
                    }
                }
            },
            { $unset: '_windowExpired' }
        ],
        { returnDocument: 'after', updatePipeline: true, select: 'otpSecurity' }
    );
}

/**
 * Enforces persistent account limits, ensures a single active DB challenge,
 * delivers OTP via email, and returns a bounded challenge-specific session token.
 */
async function issueOtpChallenge({ user, purpose }) {
    const now = new Date();
    await consumeAccountIssueQuota(user._id, now);

    const expiryMinutes = getOtpExpiryMinutes();
    const sessionMaxMinutes = getOtpSessionMaxMinutes();
    const resendCooldownSeconds = getOtpResendCooldownSeconds();

    const expiresAt = new Date(now.getTime() + expiryMinutes * 60 * 1000);
    const sessionExpiresAt = new Date(now.getTime() + sessionMaxMinutes * 60 * 1000);

    let challenge = null;
    let otp = null;

    for (let attempt = 0; attempt < 2; attempt++) {
        await OtpChallenge.updateMany(
            { user: user._id, consumedAt: null, invalidatedAt: null },
            { $set: { invalidatedAt: now } }
        );

        const challengeId = new mongoose.Types.ObjectId();
        otp = generateSixDigitOtp();
        const otpHash = computeOtpHmac(challengeId.toString(), otp);

        try {
            challenge = await OtpChallenge.create({
                _id: challengeId,
                user: user._id,
                email: user.email,
                purpose,
                otpHash,
                version: 0,
                attempts: 0,
                maxAttempts: getOtpMaxAttempts(),
                resendCount: 0,
                maxResends: getOtpMaxResends(),
                lastSentAt: now,
                expiresAt,
                sessionExpiresAt
            });
            break;
        } catch (err) {
            if (err && err.code === 11000 && attempt === 0) {
                continue;
            }
            if (err && err.code === 11000) {
                throw buildError('A verification request is already in progress. Please try again.', 429);
            }
            throw err;
        }
    }

    // Track activeChallengeId so an older challenge cannot reset newer counters
    await User.updateOne(
        { _id: user._id },
        { $set: { 'otpSecurity.activeChallengeId': challenge._id } }
    );

    try {
        await emailService.sendOtpEmail({
            to: user.email,
            name: user.name,
            otp,
            purpose,
            expiryMinutes
        });
    } catch (emailErr) {
        await OtpChallenge.deleteOne({ _id: challenge._id }).catch(() => {});
        throw emailErr;
    }

    const otpSessionToken = generateOtpSessionToken(
        {
            id: user._id,
            email: user.email,
            authProvider: user.authProvider,
            purpose,
            challengeId: challenge._id.toString()
        },
        `${sessionMaxMinutes}m`
    );

    return {
        otpSessionToken,
        expiresInSeconds: expiryMinutes * 60,
        resendCooldownSeconds
    };
}

/**
 * Atomically verifies an OTP bound to its challenge version, validated otpHash,
 * and actual current timestamp at consumption time.
 */
async function verifyOtpChallenge({ otpSessionToken, otp }) {
    const checkNow = new Date();
    const decoded = verifyOtpSessionToken(otpSessionToken);
    await assertAccountNotLocked(decoded.id, checkNow);

    const challenge = await OtpChallenge.findById(decoded.challengeId);

    if (!challenge || String(challenge.user) !== String(decoded.id)) {
        throw buildError('Verification challenge not found. Please sign in again.', 401);
    }

    if (challenge.invalidatedAt) {
        throw buildError('Verification session has been superseded. Please use your latest code or sign in again.', 401);
    }

    if (challenge.consumedAt) {
        throw buildError('Verification code has already been used. Please sign in again.', 401);
    }

    if (challenge.sessionExpiresAt.getTime() <= checkNow.getTime()) {
        throw buildError('Authentication session has expired. Please sign in again.', 401);
    }

    if (challenge.expiresAt.getTime() <= checkNow.getTime()) {
        throw buildError('Verification code has expired. Please request a new code.', 401);
    }

    if (challenge.attempts >= challenge.maxAttempts) {
        throw buildError('Maximum verification attempts exceeded. Please sign in again.', 429);
    }

    const expectedHash = challenge.otpHash;
    const expectedVersion = challenge.version;
    const isValid = verifyOtpHmac(challenge._id.toString(), otp, expectedHash);

    if (!isValid) {
        const failNow = new Date();
        const updated = await OtpChallenge.findOneAndUpdate(
            {
                _id: challenge._id,
                version: expectedVersion,
                otpHash: expectedHash,
                consumedAt: null,
                invalidatedAt: null,
                attempts: { $lt: challenge.maxAttempts }
            },
            { $inc: { attempts: 1 } },
            { returnDocument: 'after' }
        );

        await recordAccountVerificationFailure(decoded.id, failNow);

        if (!updated) {
            throw buildError('Verification code is no longer valid. Please use the latest code.', 401);
        }

        const remaining = Math.max(0, updated.maxAttempts - updated.attempts);
        if (remaining === 0) {
            throw buildError('Maximum verification attempts exceeded. Please sign in again.', 429);
        }

        throw buildError(`Invalid verification code. ${remaining} attempt(s) remaining.`, 401);
    }

    // Use actual current time right before atomic consumption
    const consumeNow = new Date();
    const consumed = await OtpChallenge.findOneAndUpdate(
        {
            _id: challenge._id,
            version: expectedVersion,
            otpHash: expectedHash,
            consumedAt: null,
            invalidatedAt: null,
            expiresAt: { $gt: consumeNow },
            sessionExpiresAt: { $gt: consumeNow },
            attempts: { $lt: challenge.maxAttempts }
        },
        { $set: { consumedAt: consumeNow } },
        { returnDocument: 'after' }
    );

    if (!consumed) {
        throw buildError('Verification code is no longer valid or was superseded.', 401);
    }

    // Always update lastLoginAt, but only reset otpSecurity if activeChallengeId matches
    // so an older challenge cannot wipe counters belonging to a newer concurrent request.
    await User.updateOne(
        { _id: decoded.id, 'otpSecurity.activeChallengeId': challenge._id },
        {
            $set: {
                'otpSecurity.windowStart': null,
                'otpSecurity.issuedInWindow': 0,
                'otpSecurity.failedAttemptsInWindow': 0,
                'otpSecurity.lockedUntil': null,
                'otpSecurity.activeChallengeId': null
            }
        }
    );

    const user = await User.findByIdAndUpdate(
        decoded.id,
        { $set: { lastLoginAt: consumeNow, otpVerifiedAt: consumeNow } },
        { returnDocument: 'after' }
    );

    if (!user) {
        throw buildError('User account no longer exists.', 404);
    }

    return { user, purpose: consumed.purpose };
}

/**
 * Resends a fresh OTP within the bounded session lifetime, incrementing version,
 * matching email expiry text to effective validity, and preserving cooldowns on failure.
 */
async function resendOtpChallenge({ otpSessionToken }) {
    const now = new Date();
    const decoded = verifyOtpSessionToken(otpSessionToken);
    await assertAccountNotLocked(decoded.id, now);

    const challenge = await OtpChallenge.findById(decoded.challengeId);

    if (!challenge || String(challenge.user) !== String(decoded.id)) {
        throw buildError('Verification challenge not found. Please sign in again.', 401);
    }

    if (challenge.invalidatedAt || challenge.consumedAt) {
        throw buildError('Verification session is no longer active. Please sign in again.', 401);
    }

    if (challenge.sessionExpiresAt.getTime() <= now.getTime()) {
        throw buildError('Authentication session has expired. Please sign in again.', 401);
    }

    if (challenge.attempts >= challenge.maxAttempts) {
        throw buildError('Maximum verification attempts exceeded. Please sign in again.', 429);
    }

    if (challenge.resendCount >= challenge.maxResends) {
        throw buildError('Maximum resend limit reached. Please sign in again.', 429);
    }

    const cooldownSeconds = getOtpResendCooldownSeconds();
    const elapsedSeconds = (now.getTime() - challenge.lastSentAt.getTime()) / 1000;
    if (elapsedSeconds < cooldownSeconds) {
        const retryAfter = Math.ceil(cooldownSeconds - elapsedSeconds);
        throw buildError(`Please wait ${retryAfter}s before requesting another verification code.`, 429, {
            retryAfterSeconds: retryAfter
        });
    }

    await consumeAccountIssueQuota(decoded.id, now);

    const user = await User.findById(decoded.id);
    if (!user) {
        throw buildError('User account no longer exists.', 404);
    }

    const expiryMinutes = getOtpExpiryMinutes();
    const newOtp = generateSixDigitOtp();
    const newOtpHash = computeOtpHmac(challenge._id.toString(), newOtp);

    const sendNow = new Date();
    const candidateExpiryMs = sendNow.getTime() + expiryMinutes * 60 * 1000;
    const newExpiresAt = new Date(Math.min(candidateExpiryMs, challenge.sessionExpiresAt.getTime()));
    const effectiveExpiresInSeconds = Math.max(1, Math.floor((newExpiresAt.getTime() - sendNow.getTime()) / 1000));
    const effectiveExpiryMinutes = Math.max(1, Math.ceil(effectiveExpiresInSeconds / 60));

    const previousOtpHash = challenge.otpHash;
    const previousExpiresAt = challenge.expiresAt;
    const currentVersion = challenge.version;

    const updated = await OtpChallenge.findOneAndUpdate(
        {
            _id: challenge._id,
            version: currentVersion,
            consumedAt: null,
            invalidatedAt: null,
            sessionExpiresAt: { $gt: sendNow },
            attempts: { $lt: challenge.maxAttempts },
            resendCount: { $lt: challenge.maxResends },
            lastSentAt: challenge.lastSentAt
        },
        {
            $set: {
                otpHash: newOtpHash,
                lastSentAt: sendNow,
                expiresAt: newExpiresAt
            },
            $inc: { resendCount: 1, version: 1 }
        },
        { returnDocument: 'after' }
    );

    if (!updated) {
        throw buildError('Unable to resend verification code right now. Please try again.', 429);
    }

    try {
        await emailService.sendOtpEmail({
            to: user.email,
            name: user.name,
            otp: newOtp,
            purpose: updated.purpose,
            expiryMinutes: effectiveExpiryMinutes
        });
    } catch (emailErr) {
        await OtpChallenge.updateOne(
            {
                _id: challenge._id,
                version: updated.version,
                consumedAt: null,
                invalidatedAt: null
            },
            {
                $set: {
                    otpHash: previousOtpHash,
                    expiresAt: previousExpiresAt
                },
                $inc: { version: 1 }
            }
        ).catch(() => {});
        throw emailErr;
    }

    return {
        otpSessionToken,
        expiresInSeconds: effectiveExpiresInSeconds,
        resendCooldownSeconds: cooldownSeconds
    };
}

module.exports = {
    getOtpExpiryMinutes,
    getOtpMaxAttempts,
    getOtpResendCooldownSeconds,
    getOtpMaxResends,
    getOtpSessionMaxMinutes,
    generateSixDigitOtp,
    computeOtpHmac,
    verifyOtpHmac,
    consumeAccountIssueQuota,
    recordAccountVerificationFailure,
    issueOtpChallenge,
    verifyOtpChallenge,
    resendOtpChallenge
};

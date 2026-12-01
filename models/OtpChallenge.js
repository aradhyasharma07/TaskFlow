// ==============================================================================
// Phase 2C (Hardened): MongoDB OTP Challenge Model
// File: models/OtpChallenge.js
//
// SECURITY:
//   - Stores only keyed HMAC-SHA256 digests (`otpHash`), never plaintext OTPs.
//   - Partial unique index enforces at most ONE active challenge per user.
//   - Tracks monotonic `version` to prevent stale OTP consumption on resend.
//   - Enforces bounded absolute `sessionExpiresAt` across resends.
// ==============================================================================

const mongoose = require('mongoose');

const otpChallengeSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true
        },
        email: {
            type: String,
            required: true,
            lowercase: true,
            trim: true,
            index: true
        },
        purpose: {
            type: String,
            enum: ['register', 'login', 'google'],
            required: true
        },
        otpHash: {
            type: String,
            required: true
        },
        version: {
            type: Number,
            default: 0,
            min: 0
        },
        attempts: {
            type: Number,
            default: 0,
            min: 0
        },
        maxAttempts: {
            type: Number,
            default: 5,
            min: 1
        },
        resendCount: {
            type: Number,
            default: 0,
            min: 0
        },
        maxResends: {
            type: Number,
            default: 5,
            min: 0
        },
        lastSentAt: {
            type: Date,
            required: true,
            default: Date.now
        },
        expiresAt: {
            type: Date,
            required: true
        },
        sessionExpiresAt: {
            type: Date,
            required: true
        },
        consumedAt: {
            type: Date,
            default: null
        },
        invalidatedAt: {
            type: Date,
            default: null
        }
    },
    {
        timestamps: true
    }
);

// Database-level concurrency guard: at most ONE active challenge per user
otpChallengeSchema.index(
    { user: 1 },
    {
        unique: true,
        partialFilterExpression: { consumedAt: null, invalidatedAt: null }
    }
);

// Auto-cleanup expired challenges 1 hour after expiration
otpChallengeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 3600 });

module.exports = mongoose.model('OtpChallenge', otpChallengeSchema);

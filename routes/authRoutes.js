// ==============================================================================
// Phase 2C: Authentication Routes (JWT, Bcrypt, Google OAuth & Mandatory Email OTP)
// File: routes/authRoutes.js
//
// ENDPOINTS:
//   POST /api/auth/register   -> Register student & send mandatory email OTP
//   POST /api/auth/login      -> Verify credentials & send mandatory email OTP
//   POST /api/auth/google     -> Verify Google ID token & send mandatory email OTP
//   POST /api/auth/verify-otp -> Verify 6-digit OTP & issue full-access JWT
//   POST /api/auth/resend-otp -> Resend OTP (60s cooldown, preserves attempt limits)
//   GET  /api/auth/me         -> Protected route (requires full-access JWT)
// ==============================================================================

const express = require('express');
const router = express.Router();
const User = require('../models/User');
const { generateToken, verifyToken } = require('../middleware/auth');
const {
    validateRegisterInput,
    validateLoginInput,
    validateGoogleAuthInput,
    validateOtpVerifyInput,
    validateOtpResendInput
} = require('../middleware/validate');
const { createRateLimiter } = require('../middleware/rateLimiter');
const { verifyGoogleIdToken } = require('../services/googleAuthService');
const { issueOtpChallenge, verifyOtpChallenge, resendOtpChallenge } = require('../services/otpService');
const { recordActivity } = require('../services/activityService');
const { sendWelcomeEmailIfEligible } = require('../services/welcomeEmailService');
const { isMongoConnected } = require('../config/db');

const authRateLimiter = createRateLimiter({
    windowMs: Number(process.env.AUTH_RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
    maxRequests: Number(process.env.AUTH_RATE_LIMIT_MAX) || 20,
    message: 'Too many authentication attempts. Please try again later.'
});

function ensureDatabase(res) {
    if (!isMongoConnected()) {
        res.status(503).json({
            success: false,
            error: 'Database is currently unavailable. Please try again later.'
        });
        return false;
    }
    return true;
}

function toSafeUser(user) {
    return {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        isActive: user.isActive !== false,
        authProvider: user.authProvider,
        avatar: user.avatar || null
    };
}

// POST /api/auth/register - Register a new student & send mandatory email OTP
router.post('/register', authRateLimiter, validateRegisterInput, async (req, res, next) => {
    try {
        if (!ensureDatabase(res)) return;

        const { name, email, password } = req.body;
        const studentName = name || email.split('@')[0];

        const existingUser = await User.findOne({ email });
        if (existingUser) {
            return res.status(409).json({
                success: false,
                error: 'An account with this email already exists'
            });
        }

        const newUser = new User({
            name: studentName,
            email,
            password,
            authProvider: 'local',
            welcomeEmail: { status: 'pending', attempts: 0 }
        });
        await newUser.save();

        const challenge = await issueOtpChallenge({ user: newUser, purpose: 'register' });

        return res.status(201).json({
            success: true,
            requiresOtp: true,
            message: 'Registration successful. Enter the 6-digit verification code sent to your email.',
            otpSessionToken: challenge.otpSessionToken,
            expiresInSeconds: challenge.expiresInSeconds,
            resendCooldownSeconds: challenge.resendCooldownSeconds,
            user: toSafeUser(newUser)
        });
    } catch (error) {
        next(error);
    }
});

// POST /api/auth/login - Verify student credentials & send mandatory email OTP
router.post('/login', authRateLimiter, validateLoginInput, async (req, res, next) => {
    try {
        if (!ensureDatabase(res)) return;

        const { email, password } = req.body;

        const user = await User.findOne({ email }).select('+password');
        if (!user) {
            return res.status(401).json({
                success: false,
                error: 'Invalid email or password'
            });
        }

        if (user.isActive === false) {
            return res.status(403).json({
                success: false,
                error: 'Your account has been deactivated. Please contact an administrator.'
            });
        }

        if (user.authProvider === 'google' && !user.password) {
            return res.status(401).json({
                success: false,
                error: 'This account uses Google Sign-In. Please continue with Google.'
            });
        }

        const isMatch = await user.comparePassword(password);
        if (!isMatch) {
            return res.status(401).json({
                success: false,
                error: 'Invalid email or password'
            });
        }

        const challenge = await issueOtpChallenge({ user, purpose: 'login' });

        return res.json({
            success: true,
            requiresOtp: true,
            message: 'Credentials verified. Enter the 6-digit verification code sent to your email.',
            otpSessionToken: challenge.otpSessionToken,
            expiresInSeconds: challenge.expiresInSeconds,
            resendCooldownSeconds: challenge.resendCooldownSeconds,
            user: toSafeUser(user)
        });
    } catch (error) {
        next(error);
    }
});

// POST /api/auth/google - Verify Google ID token & send mandatory email OTP
router.post('/google', authRateLimiter, validateGoogleAuthInput, async (req, res, next) => {
    try {
        if (!ensureDatabase(res)) return;

        const googleProfile = await verifyGoogleIdToken(req.body.idToken);
        const { googleId, email, name, avatar } = googleProfile;

        let user = await User.findOne({ googleId });
        let isNewUser = false;

        if (user) {
            if (user.isActive === false) {
                return res.status(403).json({
                    success: false,
                    error: 'Your account has been deactivated. Please contact an administrator.'
                });
            }
            if (user.email !== email) {
                const emailConflict = await User.findOne({ email, _id: { $ne: user._id } });
                if (emailConflict) {
                    return res.status(409).json({
                        success: false,
                        error: 'Email conflict detected with an existing account.'
                    });
                }
                user.email = email;
            }
            user.name = name || user.name;
            user.avatar = avatar || user.avatar;
            await user.save();
        } else {
            const existingByEmail = await User.findOne({ email });
            if (existingByEmail) {
                return res.status(409).json({
                    success: false,
                    error: 'An account with this email already exists using another sign-in method. Please sign in with your password.'
                });
            }

            user = new User({
                name,
                email,
                googleId,
                avatar,
                authProvider: 'google',
                welcomeEmail: { status: 'pending', attempts: 0 }
            });
            await user.save();
            isNewUser = true;
        }

        const challenge = await issueOtpChallenge({ user, purpose: 'google' });

        return res.status(isNewUser ? 201 : 200).json({
            success: true,
            requiresOtp: true,
            isNewUser,
            message: 'Google identity verified. Enter the 6-digit verification code sent to your email.',
            otpSessionToken: challenge.otpSessionToken,
            expiresInSeconds: challenge.expiresInSeconds,
            resendCooldownSeconds: challenge.resendCooldownSeconds,
            user: toSafeUser(user)
        });
    } catch (error) {
        next(error);
    }
});

// POST /api/auth/verify-otp - Verify 6-digit OTP and issue full-access JWT
router.post('/verify-otp', authRateLimiter, validateOtpVerifyInput, async (req, res, next) => {
    try {
        if (!ensureDatabase(res)) return;

        const { otpSessionToken, otp } = req.body;
        const { user, purpose } = await verifyOtpChallenge({ otpSessionToken, otp });

        if (user.isActive === false) {
            return res.status(403).json({
                success: false,
                error: 'Your account has been deactivated. Please contact an administrator.'
            });
        }

        await recordActivity({
            userId: user._id,
            action: 'login_verified',
            metadata: {
                authProvider: user.authProvider,
                purpose
            }
        });

        await sendWelcomeEmailIfEligible(user);

        const token = generateToken({
            id: user._id,
            email: user.email,
            name: user.name,
            role: user.role,
            otpVerified: true
        });

        return res.json({
            success: true,
            message: 'Email OTP verified successfully',
            token,
            user: toSafeUser(user)
        });
    } catch (error) {
        next(error);
    }
});

// POST /api/auth/resend-otp - Resend OTP respecting cooldown and attempt limits
router.post('/resend-otp', authRateLimiter, validateOtpResendInput, async (req, res, next) => {
    try {
        if (!ensureDatabase(res)) return;

        const { otpSessionToken } = req.body;
        const result = await resendOtpChallenge({ otpSessionToken });

        return res.json({
            success: true,
            message: 'A new 6-digit verification code has been sent to your email.',
            otpSessionToken: result.otpSessionToken,
            expiresInSeconds: result.expiresInSeconds,
            resendCooldownSeconds: result.resendCooldownSeconds
        });
    } catch (error) {
        if (error.retryAfterSeconds) {
            res.setHeader('Retry-After', String(error.retryAfterSeconds));
        }
        next(error);
    }
});

// GET /api/auth/me - Protected route returning authenticated student profile
router.get('/me', verifyToken, async (req, res, next) => {
    try {
        if (!ensureDatabase(res)) return;

        const user = await User.findById(req.user.id);
        if (!user) {
            return res.status(404).json({
                success: false,
                error: 'Authenticated user account no longer exists'
            });
        }

        return res.json({
            success: true,
            message: 'Protected user profile accessed successfully',
            user: toSafeUser(user)
        });
    } catch (error) {
        next(error);
    }
});

module.exports = router;
module.exports.authRateLimiter = authRateLimiter;

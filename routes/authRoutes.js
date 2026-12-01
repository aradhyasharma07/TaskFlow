// ==============================================================================
// Phase 2A: Authentication Routes (JWT, Bcrypt, Rate Limiting & MongoDB)
// File: routes/authRoutes.js
//
// ENDPOINTS:
//   POST /api/auth/register  -> Register student in MongoDB (bcrypt password hash)
//   POST /api/auth/login     -> Authenticate student against MongoDB & issue JWT
//   GET  /api/auth/me        -> Protected route returning current user profile
// ==============================================================================

const express = require('express');
const router = express.Router();
const User = require('../models/User');
const { generateToken, generateOtpSessionToken, verifyToken } = require('../middleware/auth');
const { validateRegisterInput, validateLoginInput, validateGoogleAuthInput } = require('../middleware/validate');
const { createRateLimiter } = require('../middleware/rateLimiter');
const { verifyGoogleIdToken } = require('../services/googleAuthService');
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
        authProvider: user.authProvider,
        avatar: user.avatar || null
    };
}

// POST /api/auth/register - Register a new student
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
            authProvider: 'local'
        });
        await newUser.save();

        const token = generateToken({
            id: newUser._id,
            email: newUser.email,
            name: newUser.name,
            role: newUser.role
        });

        return res.status(201).json({
            success: true,
            message: 'Student registered successfully',
            token,
            user: toSafeUser(newUser)
        });
    } catch (error) {
        next(error);
    }
});

// POST /api/auth/login - Student login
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

        user.lastLoginAt = new Date();
        await user.save();

        const token = generateToken({
            id: user._id,
            email: user.email,
            name: user.name,
            role: user.role
        });

        return res.json({
            success: true,
            message: 'Logged in successfully',
            token,
            user: toSafeUser(user)
        });
    } catch (error) {
        next(error);
    }
});

// POST /api/auth/google - Verify Google ID token & prepare for mandatory OTP (Phase 2C)
// NOTE: Does NOT issue a full-access JWT before email OTP verification.
router.post('/google', authRateLimiter, validateGoogleAuthInput, async (req, res, next) => {
    try {
        if (!ensureDatabase(res)) return;

        const googleProfile = await verifyGoogleIdToken(req.body.idToken);
        const { googleId, email, name, avatar } = googleProfile;

        let user = await User.findOne({ googleId });
        let isNewUser = false;

        if (user) {
            // Ensure email wasn't reassigned to a different existing account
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
            user.lastLoginAt = new Date();
            await user.save();
        } else {
            // Prevent unsafe automatic linking to an existing local or different Google account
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
                lastLoginAt: new Date()
            });
            await user.save();
            isNewUser = true;
        }

        const otpSessionToken = generateOtpSessionToken({
            id: user._id,
            email: user.email,
            authProvider: 'google'
        });

        return res.status(isNewUser ? 201 : 200).json({
            success: true,
            requiresOtp: true,
            isNewUser,
            message: 'Google identity verified. Email OTP verification is required to complete sign-in.',
            otpSessionToken,
            user: toSafeUser(user)
        });
    } catch (error) {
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

// ==============================================================================
// Phase 2A: Request Body Input Validation Middleware
// File: middleware/validate.js
// ==============================================================================

const EMAIL_REGEX = /^\S+@\S+\.\S+$/;
const MAX_PASSWORD_LENGTH = 128;

function validateTaskInput(req, res, next) {
    const { title, priority } = req.body;

    if (!title || typeof title !== 'string' || title.trim() === '') {
        return res.status(400).json({
            success: false,
            error: 'Task title is required and cannot be empty'
        });
    }

    if (title.trim().length < 2) {
        return res.status(400).json({
            success: false,
            error: 'Task title must be at least 2 characters long'
        });
    }

    if (priority && (typeof priority !== 'string' || !['low', 'medium', 'high'].includes(priority.toLowerCase()))) {
        return res.status(400).json({
            success: false,
            error: "Invalid priority level. Allowed values: 'low', 'medium', 'high'"
        });
    }

    req.body.title = title.trim();
    if (typeof req.body.description === 'string') {
        req.body.description = req.body.description.trim();
    }
    if (priority) {
        req.body.priority = priority.toLowerCase();
    }

    next();
}

function validateRegisterInput(req, res, next) {
    const { name, email, password } = req.body || {};

    if (name !== undefined) {
        if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 80) {
            return res.status(400).json({
                success: false,
                error: 'Name must be between 2 and 80 characters long'
            });
        }
        req.body.name = name.trim();
    }

    if (!email || typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
        return res.status(400).json({
            success: false,
            error: 'A valid email address is required'
        });
    }
    req.body.email = email.trim().toLowerCase();

    if (!password || typeof password !== 'string' || password.length < 6) {
        return res.status(400).json({
            success: false,
            error: 'Password must be at least 6 characters long'
        });
    }

    if (password.length > MAX_PASSWORD_LENGTH) {
        return res.status(400).json({
            success: false,
            error: `Password cannot exceed ${MAX_PASSWORD_LENGTH} characters`
        });
    }

    next();
}

function validateLoginInput(req, res, next) {
    const { email, password } = req.body || {};

    if (!email || typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
        return res.status(400).json({
            success: false,
            error: 'A valid email address is required'
        });
    }
    req.body.email = email.trim().toLowerCase();

    if (!password || typeof password !== 'string' || password.length === 0 || password.length > MAX_PASSWORD_LENGTH) {
        return res.status(400).json({
            success: false,
            error: 'Password is required'
        });
    }

    next();
}

function validateGoogleAuthInput(req, res, next) {
    const { idToken } = req.body || {};

    if (!idToken || typeof idToken !== 'string') {
        return res.status(400).json({
            success: false,
            error: 'Google idToken is required'
        });
    }

    const trimmed = idToken.trim();
    if (trimmed.length < 20 || trimmed.length > 8192 || trimmed.split('.').length !== 3) {
        return res.status(400).json({
            success: false,
            error: 'Invalid Google idToken format'
        });
    }

    req.body.idToken = trimmed;
    next();
}

function validateOtpVerifyInput(req, res, next) {
    const { otpSessionToken, otp } = req.body || {};

    if (!otpSessionToken || typeof otpSessionToken !== 'string' || otpSessionToken.trim().length < 20) {
        return res.status(400).json({
            success: false,
            error: 'Valid otpSessionToken is required'
        });
    }

    if (otp === undefined || otp === null) {
        return res.status(400).json({
            success: false,
            error: '6-digit verification code (otp) is required'
        });
    }

    const normalizedOtp = String(otp).trim();
    if (!/^\d{6}$/.test(normalizedOtp)) {
        return res.status(400).json({
            success: false,
            error: 'Verification code must be a 6-digit number'
        });
    }

    req.body.otpSessionToken = otpSessionToken.trim();
    req.body.otp = normalizedOtp;
    next();
}

function validateOtpResendInput(req, res, next) {
    const { otpSessionToken } = req.body || {};

    if (!otpSessionToken || typeof otpSessionToken !== 'string' || otpSessionToken.trim().length < 20) {
        return res.status(400).json({
            success: false,
            error: 'Valid otpSessionToken is required'
        });
    }

    req.body.otpSessionToken = otpSessionToken.trim();
    next();
}

module.exports = {
    validateTaskInput,
    validateRegisterInput,
    validateLoginInput,
    validateGoogleAuthInput,
    validateOtpVerifyInput,
    validateOtpResendInput,
    validateAuthInput: validateRegisterInput
};

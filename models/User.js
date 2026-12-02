// ==============================================================================
// Mongoose Schema & Model - User (Student Authentication)
// File: models/User.js
//
// Prepared for:
//   - Local email/password authentication (bcrypt)
//   - Future Google OAuth authentication (googleId, authProvider, avatar)
//   - Multi-user task ownership
//   - Never serializes password hashes in JSON/Object outputs
// ==============================================================================

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

function stripSensitiveFields(_doc, ret) {
    delete ret.password;
    delete ret.otpSecurity;
    delete ret.welcomeEmail;
    delete ret.__v;
    return ret;
}

const userSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: [true, 'Student name is required'],
            trim: true,
            minlength: [2, 'Name must be at least 2 characters long']
        },
        email: {
            type: String,
            required: [true, 'Email address is required'],
            unique: true,
            lowercase: true,
            trim: true,
            match: [/^\S+@\S+\.\S+$/, 'Please enter a valid email address']
        },
        password: {
            type: String,
            select: false,
            required: [
                function () {
                    return this.authProvider === 'local' && !this.googleId;
                },
                'Password is required for local accounts'
            ],
            minlength: [6, 'Password must be at least 6 characters long']
        },
        authProvider: {
            type: String,
            enum: ['local', 'google'],
            default: 'local'
        },
        googleId: {
            type: String,
            unique: true,
            sparse: true,
            default: undefined
        },
        avatar: {
            type: String,
            default: null
        },
        role: {
            type: String,
            enum: ['student', 'admin'],
            default: 'student'
        },
        isActive: {
            type: Boolean,
            default: true,
            index: true
        },
        lastLoginAt: {
            type: Date,
            default: null
        },
        otpVerifiedAt: {
            type: Date,
            default: null
        },
        otpSecurity: {
            windowStart: { type: Date, default: null },
            issuedInWindow: { type: Number, default: 0, min: 0 },
            failedAttemptsInWindow: { type: Number, default: 0, min: 0 },
            lockedUntil: { type: Date, default: null },
            activeChallengeId: { type: mongoose.Schema.Types.ObjectId, default: null }
        },
        welcomeEmail: {
            status: {
                type: String,
                enum: ['pending', 'sending', 'sent', 'failed']
            },
            sentAt: { type: Date, default: null },
            attempts: { type: Number, default: 0, min: 0 },
            lastAttemptAt: { type: Date, default: null },
            lastError: { type: String, default: null }
        }
    },
    {
        timestamps: true,
        toJSON: { transform: stripSensitiveFields },
        toObject: { transform: stripSensitiveFields }
    }
);

// Pre-save hook: Hash plain text password before saving to MongoDB
userSchema.pre('save', async function () {
    if (!this.password || !this.isModified('password')) return;
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
});

// Instance method to compare incoming plain password with hashed password
userSchema.methods.comparePassword = async function (enteredPassword) {
    if (!this.password || !enteredPassword) return false;
    return await bcrypt.compare(enteredPassword, this.password);
};

module.exports = mongoose.model('User', userSchema);

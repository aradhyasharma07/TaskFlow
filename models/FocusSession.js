// ==============================================================================
// Phase 6: Focus Session Model (Pomodoro)
// File: models/FocusSession.js
// ==============================================================================

const mongoose = require('mongoose');

const FOCUS_MODES = ['focus', 'short_break', 'long_break', 'custom'];

const focusSessionSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true
        },
        task: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Task',
            default: null
        },
        taskTitle: {
            type: String,
            default: '',
            trim: true
        },
        mode: {
            type: String,
            enum: FOCUS_MODES,
            required: true
        },
        durationMinutes: {
            type: Number,
            required: true,
            min: [1, 'Duration must be at least 1 minute'],
            max: [180, 'Duration cannot exceed 180 minutes']
        },
        clientSessionKey: {
            type: String,
            required: true,
            trim: true
        },
        startedAt: {
            type: Date,
            required: true
        },
        completedAt: {
            type: Date,
            required: true,
            default: Date.now
        }
    },
    {
        timestamps: true
    }
);

focusSessionSchema.index({ user: 1, completedAt: -1 });
focusSessionSchema.index({ user: 1, clientSessionKey: 1 }, { unique: true });

module.exports = mongoose.model('FocusSession', focusSessionSchema);
module.exports.FOCUS_MODES = FOCUS_MODES;

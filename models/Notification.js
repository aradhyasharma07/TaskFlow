// ==============================================================================
// Phase 6: Persistent Notification Model
// File: models/Notification.js
// ==============================================================================

const mongoose = require('mongoose');

const NOTIFICATION_TYPES = ['deadline_upcoming', 'task_overdue', 'focus_completed'];

const notificationSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true
        },
        type: {
            type: String,
            enum: NOTIFICATION_TYPES,
            required: true
        },
        title: {
            type: String,
            required: true,
            trim: true
        },
        message: {
            type: String,
            required: true,
            trim: true
        },
        task: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Task',
            default: null
        },
        focusSession: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'FocusSession',
            default: null
        },
        dedupeKey: {
            type: String,
            default: undefined
        },
        read: {
            type: Boolean,
            default: false
        },
        readAt: {
            type: Date,
            default: null
        },
        dismissed: {
            type: Boolean,
            default: false
        }
    },
    {
        timestamps: true
    }
);

notificationSchema.index({ user: 1, createdAt: -1 });
notificationSchema.index({ user: 1, read: 1, createdAt: -1 });
notificationSchema.index({ user: 1, dedupeKey: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model('Notification', notificationSchema);
module.exports.NOTIFICATION_TYPES = NOTIFICATION_TYPES;

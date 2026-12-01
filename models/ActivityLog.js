// ==============================================================================
// Phase 5: Persistent Activity Log Model
// File: models/ActivityLog.js
//
// SECURITY:
//   - Scoped strictly to `user` ObjectId.
//   - Stores safe task snapshots so deleted task history remains readable.
//   - Never stores passwords, OTPs, JWTs, or sensitive credentials.
// ==============================================================================

const mongoose = require('mongoose');

const ACTIVITY_ACTIONS = [
    'task_created',
    'task_updated',
    'task_completed',
    'task_reopened',
    'task_deleted',
    'attachment_uploaded',
    'login_verified',
    'focus_completed'
];

const activityLogSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true
        },
        action: {
            type: String,
            enum: ACTIVITY_ACTIONS,
            required: true
        },
        taskId: {
            type: mongoose.Schema.Types.ObjectId,
            default: null
        },
        taskNumericId: {
            type: Number,
            default: null
        },
        taskSnapshot: {
            title: { type: String, default: '' },
            priority: { type: String, default: '' },
            dueDate: { type: String, default: '' },
            completed: { type: Boolean, default: false },
            attachment: { type: String, default: null }
        },
        metadata: {
            type: mongoose.Schema.Types.Mixed,
            default: null
        }
    },
    {
        timestamps: true
    }
);

// Indexes for fast user-scoped timeline pagination, action filtering & analytics
activityLogSchema.index({ user: 1, createdAt: -1 });
activityLogSchema.index({ user: 1, action: 1, createdAt: -1 });

module.exports = mongoose.model('ActivityLog', activityLogSchema);
module.exports.ACTIVITY_ACTIONS = ACTIVITY_ACTIONS;

// ==============================================================================
// Phase 5: Activity Logging Service
// File: services/activityService.js
//
// SECURITY:
//   - Records only safe task snapshots and non-sensitive metadata.
//   - Never persists passwords, OTPs, JWTs, or secret tokens.
// ==============================================================================

const ActivityLog = require('../models/ActivityLog');

function buildTaskSnapshot(task) {
    if (!task) return undefined;
    return {
        title: String(task.title || ''),
        priority: String(task.priority || 'medium'),
        dueDate: String(task.dueDate || ''),
        completed: Boolean(task.completed),
        attachment: task.attachment || null
    };
}

async function recordActivity({ userId, action, task = null, metadata = null }) {
    if (!userId || !action) return null;

    const payload = {
        user: userId,
        action,
        taskId: task && task._id ? task._id : null,
        taskNumericId: task && typeof task.id === 'number' ? task.id : null,
        taskSnapshot: buildTaskSnapshot(task),
        metadata: metadata || null
    };

    try {
        return await ActivityLog.create(payload);
    } catch (err) {
        console.error('⚠️ [ActivityLog Error]:', err.message);
        return null;
    }
}

module.exports = {
    recordActivity,
    buildTaskSnapshot
};

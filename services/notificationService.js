// ==============================================================================
// Phase 6: Persistent & Real-Time Notification Service
// File: services/notificationService.js
// ==============================================================================

const Notification = require('../models/Notification');
const { emitToUser } = require('./socketService');

async function getUnreadCount(userId) {
    return await Notification.countDocuments({ user: userId, read: false, dismissed: { $ne: true } });
}

async function dismissTaskDeadlineNotifications(userId, taskId) {
    if (!userId || !taskId) return 0;
    const res = await Notification.updateMany(
        {
            user: userId,
            task: taskId,
            type: { $in: ['deadline_upcoming', 'task_overdue'] },
            dismissed: { $ne: true }
        },
        {
            $set: { dismissed: true, read: true, readAt: new Date() }
        }
    );
    return res.modifiedCount || 0;
}

/**
 * Creates a user-scoped notification (deduplicated if dedupeKey is provided)
 * and emits `notification:new` to the user's private Socket.IO room.
 */
async function createNotification({
    userId,
    type,
    title,
    message,
    taskId = null,
    focusSessionId = null,
    dedupeKey = undefined
}) {
    if (!userId || !type || !title || !message) return null;

    try {
        const doc = await Notification.create({
            user: userId,
            type,
            title,
            message,
            task: taskId,
            focusSession: focusSessionId,
            dedupeKey
        });

        const unreadCount = await getUnreadCount(userId);
        emitToUser(userId, 'notification:new', {
            notification: doc.toJSON(),
            unreadCount
        });

        return doc;
    } catch (err) {
        // Ignore duplicate dedupeKey conflicts (already notified)
        if (err && err.code === 11000) {
            return null;
        }
        throw err;
    }
}

module.exports = {
    getUnreadCount,
    createNotification,
    dismissTaskDeadlineNotifications
};

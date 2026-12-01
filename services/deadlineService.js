// ==============================================================================
// Phase 6: Task Deadline & Overdue Notification Scheduler
// File: services/deadlineService.js
//
// REMINDER INTERVALS & DOWNTIME BEHAVIOR:
//   - Scheduled interval: every DEADLINE_CHECK_INTERVAL_MS (default: 5 minutes).
//   - Upcoming reminder: pending tasks due today or tomorrow (YYYY-MM-DD).
//   - Overdue alert: pending tasks with non-empty dueDate < today (YYYY-MM-DD).
//   - Deduplication: sparse unique index { user: 1, dedupeKey: 1 } guarantees
//     at most 1 upcoming and 1 overdue notification per task & dueDate.
//   - Server downtime recovery: on next scheduled run or when a user fetches
//     /api/notifications, missed deadlines are detected and created once.
// ==============================================================================

const Task = require('../models/Task');
const User = require('../models/User');
const { createNotification } = require('./notificationService');
const { isMongoConnected } = require('../config/db');

let schedulerTimer = null;

function formatUtcDateKey(date) {
    const year = date.getUTCFullYear();
    const month = String(date.getUTCMonth() + 1).padStart(2, '0');
    const day = String(date.getUTCDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

function getDateWindowKeys(todayOverride = null) {
    const baseKey = (todayOverride && /^\d{4}-\d{2}-\d{2}$/.test(todayOverride))
        ? todayOverride
        : formatUtcDateKey(new Date());

    const [y, m, d] = baseKey.split('-').map(Number);
    const tomorrowDate = new Date(Date.UTC(y, m - 1, d + 1));
    return {
        todayKey: baseKey,
        tomorrowKey: formatUtcDateKey(tomorrowDate)
    };
}

/**
 * Checks upcoming & overdue tasks for a single active user.
 */
async function checkDeadlinesForUser(userId, todayOverride = null) {
    if (!isMongoConnected() || !userId) return { created: 0 };

    const { todayKey, tomorrowKey } = getDateWindowKeys(todayOverride);
    const pendingTasks = await Task.find({
        user: userId,
        completed: false,
        dueDate: { $nin: ['', null] }
    }).select('_id title dueDate priority');

    let created = 0;

    for (const task of pendingTasks) {
        const due = String(task.dueDate || '').trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(due)) continue;

        if (due < todayKey) {
            const notif = await createNotification({
                userId,
                type: 'task_overdue',
                title: 'Overdue Task',
                message: `"${task.title}" was due on ${due} and is still pending.`,
                taskId: task._id,
                dedupeKey: `overdue:${task._id}:${due}`
            });
            if (notif) created += 1;
        } else if (due === todayKey || due === tomorrowKey) {
            const whenLabel = due === todayKey ? 'today' : 'tomorrow';
            const notif = await createNotification({
                userId,
                type: 'deadline_upcoming',
                title: 'Upcoming Deadline',
                message: `"${task.title}" is due ${whenLabel} (${due}).`,
                taskId: task._id,
                dedupeKey: `upcoming:${task._id}:${due}`
            });
            if (notif) created += 1;
        }
    }

    return { created };
}

/**
 * Checks deadlines across all active users who have pending tasks with due dates.
 */
async function checkAllActiveUserDeadlines() {
    if (!isMongoConnected()) return { checkedUsers: 0, created: 0 };

    const { tomorrowKey } = getDateWindowKeys();
    const userIds = await Task.distinct('user', {
        user: { $ne: null },
        completed: false,
        dueDate: { $ne: '', $lte: tomorrowKey }
    });

    if (!userIds.length) return { checkedUsers: 0, created: 0 };

    const activeUsers = await User.find({
        _id: { $in: userIds },
        isActive: { $ne: false }
    }).select('_id');

    let totalCreated = 0;
    for (const u of activeUsers) {
        const res = await checkDeadlinesForUser(u._id);
        totalCreated += res.created;
    }

    return { checkedUsers: activeUsers.length, created: totalCreated };
}

function startDeadlineScheduler() {
    stopDeadlineScheduler();
    const intervalMs = Number(process.env.DEADLINE_CHECK_INTERVAL_MS) || 5 * 60 * 1000;

    // Initial catch-up check shortly after startup
    const startupTimer = setTimeout(() => {
        checkAllActiveUserDeadlines().catch((err) => {
            console.error('⚠️ [Deadline Check Error]:', err.message);
        });
    }, 5000);
    if (typeof startupTimer.unref === 'function') startupTimer.unref();

    schedulerTimer = setInterval(() => {
        checkAllActiveUserDeadlines().catch((err) => {
            console.error('⚠️ [Deadline Scheduler Error]:', err.message);
        });
    }, intervalMs);

    if (typeof schedulerTimer.unref === 'function') {
        schedulerTimer.unref();
    }
}

function stopDeadlineScheduler() {
    if (schedulerTimer) {
        clearInterval(schedulerTimer);
        schedulerTimer = null;
    }
}

module.exports = {
    checkDeadlinesForUser,
    checkAllActiveUserDeadlines,
    startDeadlineScheduler,
    stopDeadlineScheduler,
    getDateWindowKeys
};

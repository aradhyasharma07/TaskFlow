// ==============================================================================
// Phase 6: User-Scoped Notifications API Routes
// File: routes/notificationRoutes.js
//
// ENDPOINTS (all protected by verifyToken):
//   GET    /api/notifications              -> Paginated notifications + unreadCount
//   GET    /api/notifications/unread-count -> Unread count only
//   PATCH  /api/notifications/:id/read     -> Mark owned notification as read
//   PATCH  /api/notifications/read-all     -> Mark all user notifications as read
//   DELETE /api/notifications/:id          -> Delete owned notification
// ==============================================================================

const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const Notification = require('../models/Notification');
const { verifyToken } = require('../middleware/auth');
const { isMongoConnected } = require('../config/db');
const { getUnreadCount } = require('../services/notificationService');
const { emitToUser } = require('../services/socketService');
const { checkDeadlinesForUser } = require('../services/deadlineService');

router.use(verifyToken);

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

// GET /api/notifications
router.get('/', async (req, res, next) => {
    try {
        if (!ensureDatabase(res)) return;

        // Catch up on any upcoming/overdue task deadlines safely (deduplicated)
        const todayParam = typeof req.query.today === 'string' ? req.query.today.trim() : null;
        await checkDeadlinesForUser(req.user.id, todayParam);

        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 15));
        const unreadOnly = String(req.query.unreadOnly || '').toLowerCase() === 'true';

        const filter = { user: req.user.id, dismissed: { $ne: true } };
        if (unreadOnly) filter.read = false;

        const skip = (page - 1) * limit;
        const [items, total, unreadCount] = await Promise.all([
            Notification.find(filter)
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit)
                .lean(),
            Notification.countDocuments(filter),
            getUnreadCount(req.user.id)
        ]);

        const totalPages = Math.max(1, Math.ceil(total / limit));

        return res.json({
            success: true,
            items,
            unreadCount,
            pagination: {
                page,
                limit,
                total,
                totalPages,
                hasNextPage: page < totalPages,
                hasPrevPage: page > 1
            }
        });
    } catch (error) {
        next(error);
    }
});

// GET /api/notifications/unread-count
router.get('/unread-count', async (req, res, next) => {
    try {
        if (!ensureDatabase(res)) return;

        const unreadCount = await getUnreadCount(req.user.id);
        return res.json({ success: true, unreadCount });
    } catch (error) {
        next(error);
    }
});

// PATCH /api/notifications/read-all
router.patch('/read-all', async (req, res, next) => {
    try {
        if (!ensureDatabase(res)) return;

        const now = new Date();
        await Notification.updateMany(
            { user: req.user.id, read: false, dismissed: { $ne: true } },
            { $set: { read: true, readAt: now } }
        );

        emitToUser(req.user.id, 'notification:read_all', { unreadCount: 0 });
        return res.json({ success: true, unreadCount: 0 });
    } catch (error) {
        next(error);
    }
});

// PATCH /api/notifications/:id/read
router.patch('/:id/read', async (req, res, next) => {
    try {
        if (!ensureDatabase(res)) return;

        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ success: false, error: 'Invalid notification ID' });
        }

        const notif = await Notification.findOneAndUpdate(
            { _id: req.params.id, user: req.user.id },
            { $set: { read: true, readAt: new Date() } },
            { returnDocument: 'after' }
        );

        if (!notif) {
            return res.status(404).json({ success: false, error: 'Notification not found' });
        }

        const unreadCount = await getUnreadCount(req.user.id);
        emitToUser(req.user.id, 'notification:updated', {
            id: String(notif._id),
            read: true,
            unreadCount
        });

        return res.json({ success: true, notification: notif, unreadCount });
    } catch (error) {
        next(error);
    }
});

// DELETE /api/notifications/:id
router.delete('/:id', async (req, res, next) => {
    try {
        if (!ensureDatabase(res)) return;

        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ success: false, error: 'Invalid notification ID' });
        }

        const existing = await Notification.findOne({
            _id: req.params.id,
            user: req.user.id,
            dismissed: { $ne: true }
        });

        if (!existing) {
            return res.status(404).json({ success: false, error: 'Notification not found' });
        }

        // Preserve deadline dedupeKey record as dismissed so deleted reminders do not regenerate
        if (existing.type === 'deadline_upcoming' || existing.type === 'task_overdue') {
            existing.dismissed = true;
            existing.read = true;
            existing.readAt = existing.readAt || new Date();
            await existing.save();
        } else {
            await existing.deleteOne();
        }

        const unreadCount = await getUnreadCount(req.user.id);
        emitToUser(req.user.id, 'notification:deleted', {
            id: String(existing._id),
            unreadCount
        });

        return res.json({ success: true, message: 'Notification deleted', unreadCount });
    } catch (error) {
        next(error);
    }
});

module.exports = router;

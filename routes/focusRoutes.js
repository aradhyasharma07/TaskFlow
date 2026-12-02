// ==============================================================================
// Phase 6: Focus Zone (Pomodoro) API Routes
// File: routes/focusRoutes.js
//
// ENDPOINTS (all protected by verifyToken):
//   GET  /api/focus/sessions -> Recent focus sessions for authenticated user
//   GET  /api/focus/stats    -> Real today/weekly/total focus stats
//   POST /api/focus/sessions -> Record completed focus/break session
// ==============================================================================

const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const FocusSession = require('../models/FocusSession');
const { FOCUS_MODES } = require('../models/FocusSession');
const Task = require('../models/Task');
const { verifyToken } = require('../middleware/auth');
const { isMongoConnected } = require('../config/db');
const { recordActivity } = require('../services/activityService');
const { createNotification } = require('../services/notificationService');
const {
    buildUserCacheKey,
    getJson,
    setJson,
    invalidateUserFocusCache,
    invalidateUserAnalyticsCache
} = require('../services/cacheService');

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

// GET /api/focus/sessions
router.get('/sessions', async (req, res, next) => {
    try {
        if (!ensureDatabase(res)) return;

        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 10));
        const skip = (page - 1) * limit;

        const filter = { user: req.user.id };
        const [items, total] = await Promise.all([
            FocusSession.find(filter)
                .sort({ completedAt: -1 })
                .skip(skip)
                .limit(limit)
                .lean(),
            FocusSession.countDocuments(filter)
        ]);

        const totalPages = Math.max(1, Math.ceil(total / limit));
        return res.json({
            success: true,
            items,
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

// GET /api/focus/stats (Redis-Cached)
router.get('/stats', async (req, res, next) => {
    try {
        if (!ensureDatabase(res)) return;

        const cacheKey = buildUserCacheKey(req.user.id, 'focus_stats', 'summary');
        const cached = await getJson(cacheKey);
        if (cached) {
            return res.json({ success: true, cached: true, stats: cached });
        }

        const userObjectId = new mongoose.Types.ObjectId(req.user.id);
        const now = new Date();
        const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
        const weekStart = new Date(todayStart.getTime() - 6 * 24 * 60 * 60 * 1000);

        const [agg] = await FocusSession.aggregate([
            { $match: { user: userObjectId } },
            {
                $facet: {
                    overall: [
                        {
                            $group: {
                                _id: null,
                                completedSessions: { $sum: 1 },
                                totalMinutes: { $sum: '$durationMinutes' }
                            }
                        }
                    ],
                    today: [
                        { $match: { completedAt: { $gte: todayStart } } },
                        {
                            $group: {
                                _id: null,
                                minutes: { $sum: '$durationMinutes' },
                                sessions: { $sum: 1 }
                            }
                        }
                    ],
                    weekly: [
                        { $match: { completedAt: { $gte: weekStart } } },
                        {
                            $group: {
                                _id: null,
                                minutes: { $sum: '$durationMinutes' },
                                sessions: { $sum: 1 }
                            }
                        }
                    ]
                }
            }
        ]);

        const overall = (agg && agg.overall && agg.overall[0]) || { completedSessions: 0, totalMinutes: 0 };
        const today = (agg && agg.today && agg.today[0]) || { minutes: 0, sessions: 0 };
        const weekly = (agg && agg.weekly && agg.weekly[0]) || { minutes: 0, sessions: 0 };

        const stats = {
            todayMinutes: today.minutes,
            todaySessions: today.sessions,
            weeklyMinutes: weekly.minutes,
            weeklySessions: weekly.sessions,
            completedSessions: overall.completedSessions,
            totalMinutes: overall.totalMinutes
        };

        await setJson(cacheKey, stats, 60);
        return res.json({
            success: true,
            cached: false,
            stats
        });
    } catch (error) {
        next(error);
    }
});

// POST /api/focus/sessions
router.post('/sessions', async (req, res, next) => {
    try {
        const { mode, durationMinutes, startedAt, clientSessionKey, taskId } = req.body || {};

        if (!mode || !FOCUS_MODES.includes(mode)) {
            return res.status(400).json({
                success: false,
                error: `Invalid mode. Allowed: ${FOCUS_MODES.join(', ')}`
            });
        }

        const duration = Number(durationMinutes);
        if (!Number.isInteger(duration) || duration < 1 || duration > 180) {
            return res.status(400).json({
                success: false,
                error: 'durationMinutes must be an integer between 1 and 180'
            });
        }

        if (!clientSessionKey || typeof clientSessionKey !== 'string' || clientSessionKey.trim().length < 6) {
            return res.status(400).json({
                success: false,
                error: 'Valid clientSessionKey is required'
            });
        }

        const nowMs = Date.now();
        const parsedStart = startedAt ? new Date(startedAt) : new Date(nowMs - duration * 60 * 1000);
        if (Number.isNaN(parsedStart.getTime())) {
            return res.status(400).json({
                success: false,
                error: 'Invalid startedAt timestamp'
            });
        }

        const startMs = parsedStart.getTime();
        if (startMs > nowMs + 60 * 1000) {
            return res.status(400).json({
                success: false,
                error: 'startedAt cannot be in the future'
            });
        }
        if (nowMs - startMs > 24 * 60 * 60 * 1000) {
            return res.status(400).json({
                success: false,
                error: 'startedAt cannot be older than 24 hours'
            });
        }
        if (startedAt && nowMs - startMs < Math.max(0, duration * 60 * 1000 - 30 * 1000)) {
            return res.status(400).json({
                success: false,
                error: 'Elapsed time since startedAt is inconsistent with durationMinutes'
            });
        }

        if (!ensureDatabase(res)) return;

        // Optional task linking: must belong to authenticated user
        let linkedTask = null;
        if (taskId !== undefined && taskId !== null && String(taskId).trim() !== '') {
            const numericId = Number(taskId);
            if (!Number.isNaN(numericId) && String(numericId) === String(taskId).trim()) {
                linkedTask = await Task.findOne({ id: numericId, user: req.user.id });
            } else if (mongoose.Types.ObjectId.isValid(taskId)) {
                linkedTask = await Task.findOne({ _id: taskId, user: req.user.id });
            }

            if (!linkedTask) {
                return res.status(404).json({
                    success: false,
                    error: 'Selected task not found for your account'
                });
            }
        }

        let session;
        try {
            session = await FocusSession.create({
                user: req.user.id,
                task: linkedTask ? linkedTask._id : null,
                taskTitle: linkedTask ? linkedTask.title : '',
                mode,
                durationMinutes: duration,
                clientSessionKey: clientSessionKey.trim(),
                startedAt: parsedStart,
                completedAt: new Date()
            });
        } catch (err) {
            if (err && err.code === 11000) {
                return res.status(409).json({
                    success: false,
                    error: 'This focus session has already been recorded.'
                });
            }
            throw err;
        }

        await recordActivity({
            userId: req.user.id,
            action: 'focus_completed',
            task: linkedTask,
            metadata: {
                mode,
                durationMinutes: duration,
                focusSessionId: session._id
            }
        });

        const modeLabel =
            mode === 'short_break'
                ? 'Short Break'
                : mode === 'long_break'
                  ? 'Long Break'
                  : 'Focus Session';

        await createNotification({
            userId: req.user.id,
            type: 'focus_completed',
            title: `${modeLabel} Completed`,
            message: linkedTask
                ? `Completed ${duration}m ${modeLabel.toLowerCase()} for "${linkedTask.title}".`
                : `Completed ${duration}m ${modeLabel.toLowerCase()}.`,
            taskId: linkedTask ? linkedTask._id : null,
            focusSessionId: session._id,
            dedupeKey: `focus:${session._id}`
        });

        await Promise.all([
            invalidateUserFocusCache(req.user.id),
            invalidateUserAnalyticsCache(req.user.id)
        ]);

        return res.status(201).json({
            success: true,
            session
        });
    } catch (error) {
        next(error);
    }
});

module.exports = router;

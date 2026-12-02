// ==============================================================================
// Phase 5: User-Scoped Productivity Analytics API (MongoDB Aggregation)
// File: routes/analyticsRoutes.js
//
// ENDPOINTS:
//   GET /api/analytics -> Task summary, priority breakdown & real completion trends
// ==============================================================================

const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const Task = require('../models/Task');
const ActivityLog = require('../models/ActivityLog');
const { verifyToken } = require('../middleware/auth');
const { isMongoConnected } = require('../config/db');
const { buildUserCacheKey, getJson, setJson } = require('../services/cacheService');

const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

router.use(verifyToken);

// GET /api/analytics
router.get('/', async (req, res, next) => {
    try {
        if (!isMongoConnected()) {
            return res.status(503).json({
                success: false,
                error: 'Database is currently unavailable. Please try again later.'
            });
        }

        const userObjectId = new mongoose.Types.ObjectId(req.user.id);
        const range = typeof req.query.range === 'string' ? req.query.range.trim() : '30d';
        const todayParam = typeof req.query.today === 'string' ? req.query.today.trim() : '';
        const todayStr = DATE_KEY_REGEX.test(todayParam)
            ? todayParam
            : new Date().toISOString().slice(0, 10);

        const startDateParam = typeof req.query.startDate === 'string' ? req.query.startDate.trim() : '';
        const endDateParam = typeof req.query.endDate === 'string' ? req.query.endDate.trim() : '';

        const cacheKey = buildUserCacheKey(
            req.user.id,
            'analytics',
            `${range}:${todayStr}:${startDateParam}:${endDateParam}`
        );
        const cachedPayload = await getJson(cacheKey);
        if (cachedPayload) {
            return res.json({ ...cachedPayload, cached: true });
        }

        let rangeStart = null;
        let rangeEnd = null;

        if (startDateParam || endDateParam) {
            if (startDateParam) {
                if (!DATE_KEY_REGEX.test(startDateParam)) {
                    return res.status(400).json({ success: false, error: 'startDate must be YYYY-MM-DD' });
                }
                rangeStart = new Date(`${startDateParam}T00:00:00.000Z`);
            }
            if (endDateParam) {
                if (!DATE_KEY_REGEX.test(endDateParam)) {
                    return res.status(400).json({ success: false, error: 'endDate must be YYYY-MM-DD' });
                }
                rangeEnd = new Date(`${endDateParam}T23:59:59.999Z`);
            }
        } else if (range !== 'all') {
            const days = range === '7d' ? 7 : range === '90d' ? 90 : 30;
            const now = new Date();
            rangeStart = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
            rangeEnd = now;
        }

        // 1. Task summary & priority distribution via MongoDB aggregation
        const [taskAgg] = await Task.aggregate([
            { $match: { user: userObjectId } },
            {
                $facet: {
                    summary: [
                        {
                            $group: {
                                _id: null,
                                total: { $sum: 1 },
                                completed: { $sum: { $cond: [{ $eq: ['$completed', true] }, 1, 0] } },
                                pending: { $sum: { $cond: [{ $eq: ['$completed', false] }, 1, 0] } },
                                overdue: {
                                    $sum: {
                                        $cond: [
                                            {
                                                $and: [
                                                    { $eq: ['$completed', false] },
                                                    { $ne: ['$dueDate', ''] },
                                                    { $ne: ['$dueDate', null] },
                                                    { $lt: ['$dueDate', todayStr] }
                                                ]
                                            },
                                            1,
                                            0
                                        ]
                                    }
                                }
                            }
                        }
                    ],
                    priorities: [
                        {
                            $group: {
                                _id: '$priority',
                                total: { $sum: 1 },
                                completed: { $sum: { $cond: [{ $eq: ['$completed', true] }, 1, 0] } },
                                pending: { $sum: { $cond: [{ $eq: ['$completed', false] }, 1, 0] } }
                            }
                        }
                    ]
                }
            }
        ]);

        const rawSummary = (taskAgg && taskAgg.summary && taskAgg.summary[0]) || {
            total: 0,
            completed: 0,
            pending: 0,
            overdue: 0
        };
        const completionRate =
            rawSummary.total === 0 ? 0 : Math.round((rawSummary.completed / rawSummary.total) * 100);

        const priorityDistribution = {
            high: { total: 0, completed: 0, pending: 0 },
            medium: { total: 0, completed: 0, pending: 0 },
            low: { total: 0, completed: 0, pending: 0 }
        };
        for (const row of (taskAgg && taskAgg.priorities) || []) {
            if (priorityDistribution[row._id]) {
                priorityDistribution[row._id] = {
                    total: row.total,
                    completed: row.completed,
                    pending: row.pending
                };
            }
        }

        // 2. Real historical completion trends from ActivityLog (`task_completed` events)
        const activityMatch = {
            user: userObjectId,
            action: 'task_completed'
        };
        if (rangeStart || rangeEnd) {
            activityMatch.createdAt = {};
            if (rangeStart) activityMatch.createdAt.$gte = rangeStart;
            if (rangeEnd) activityMatch.createdAt.$lte = rangeEnd;
        }

        const [trendAgg] = await ActivityLog.aggregate([
            { $match: activityMatch },
            {
                $facet: {
                    daily: [
                        {
                            $group: {
                                _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
                                count: { $sum: 1 }
                            }
                        },
                        { $sort: { _id: 1 } }
                    ],
                    monthly: [
                        {
                            $group: {
                                _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
                                count: { $sum: 1 }
                            }
                        },
                        { $sort: { _id: 1 } }
                    ]
                }
            }
        ]);

        const dailyTrend = ((trendAgg && trendAgg.daily) || []).map((d) => ({
            date: d._id,
            count: d.count
        }));

        const monthlyTrend = ((trendAgg && trendAgg.monthly) || []).map((m) => ({
            month: m._id,
            count: m.count
        }));

        const payload = {
            success: true,
            range,
            summary: {
                total: rawSummary.total,
                completed: rawSummary.completed,
                pending: rawSummary.pending,
                overdue: rawSummary.overdue,
                completionRate
            },
            priorityDistribution,
            dailyTrend,
            monthlyTrend
        };

        await setJson(cacheKey, payload, 60);
        return res.json({ ...payload, cached: false });
    } catch (error) {
        next(error);
    }
});

module.exports = router;

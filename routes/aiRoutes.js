// ==============================================================================
// Phase 8: Authenticated AI Smart Study Planner Routes
// File: routes/aiRoutes.js
//
// ENDPOINTS (all protected by verifyToken):
//   POST /api/v1/ai/generate-plan -> Generate & persist personalized study plan
//   GET  /api/v1/ai/history       -> Paginated persisted study plans for user
//   GET  /api/v1/ai/model-info    -> AI model metadata & mode requirements
// ==============================================================================

const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const Task = require('../models/Task');
const FocusSession = require('../models/FocusSession');
const StudyPlan = require('../models/StudyPlan');
const { verifyToken } = require('../middleware/auth');
const { createRateLimiter } = require('../middleware/rateLimiter');
const { isMongoConnected } = require('../config/db');
const { fetchAiModelInfo, requestAiStudyPlan } = require('../services/aiService');

const aiRateLimiter = createRateLimiter({
    namespace: 'ai_planner',
    windowMs: 15 * 60 * 1000,
    maxRequests: Number(process.env.AI_RATE_LIMIT_MAX) || 30,
    message: 'Too many study plan requests. Please wait a moment and try again.'
});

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

// GET /api/v1/ai/model-info
router.get('/model-info', async (req, res, next) => {
    try {
        const info = await fetchAiModelInfo();
        return res.json({ success: true, modelInfo: info });
    } catch (error) {
        next(error);
    }
});

// GET /api/v1/ai/history
router.get('/history', async (req, res, next) => {
    try {
        if (!ensureDatabase(res)) return;

        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const limit = Math.min(20, Math.max(1, parseInt(req.query.limit, 10) || 5));
        const skip = (page - 1) * limit;

        const filter = { user: req.user.id };
        const [items, total] = await Promise.all([
            StudyPlan.find(filter)
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit)
                .lean(),
            StudyPlan.countDocuments(filter)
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

// POST /api/v1/ai/generate-plan
router.post('/generate-plan', aiRateLimiter, async (req, res, next) => {
    try {
        const {
            availableMinutes = 120,
            preferredBlockMinutes = 25,
            breakMinutes = 5,
            today
        } = req.body || {};

        const avail = Number(availableMinutes);
        const block = Number(preferredBlockMinutes);
        const brk = Number(breakMinutes);

        if (!Number.isInteger(avail) || avail < 10 || avail > 720) {
            return res.status(400).json({
                success: false,
                error: 'availableMinutes must be an integer between 10 and 720'
            });
        }
        if (!Number.isInteger(block) || block < 10 || block > 120) {
            return res.status(400).json({
                success: false,
                error: 'preferredBlockMinutes must be an integer between 10 and 120'
            });
        }
        if (!Number.isInteger(brk) || brk < 0 || brk > 30) {
            return res.status(400).json({
                success: false,
                error: 'breakMinutes must be an integer between 0 and 30'
            });
        }

        if (!ensureDatabase(res)) return;

        const todayStr =
            typeof today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(today.trim())
                ? today.trim()
                : undefined;

        const userObjectId = new mongoose.Types.ObjectId(req.user.id);

        // Fetch strictly user-owned tasks & completed focus sessions (never personal info or tokens)
        const [pendingTasks, completedTasks, focusAgg] = await Promise.all([
            Task.find({ user: userObjectId, completed: false })
                .select('_id id title description priority dueDate')
                .sort({ createdAt: -1 })
                .limit(100)
                .lean(),
            Task.find({ user: userObjectId, completed: true })
                .select('_id description priority dueDate')
                .sort({ updatedAt: -1 })
                .limit(200)
                .lean(),
            FocusSession.aggregate([
                {
                    $match: {
                        user: userObjectId,
                        task: { $ne: null },
                        mode: { $in: ['focus', 'custom'] }
                    }
                },
                {
                    $group: {
                        _id: '$task',
                        totalMinutes: { $sum: '$durationMinutes' }
                    }
                }
            ])
        ]);

        const focusMinutesByTask = new Map(
            focusAgg.map((row) => [String(row._id), Number(row.totalMinutes) || 0])
        );

        const sanitizedTasks = pendingTasks.map((t) => ({
            id: String(t._id),
            title: String(t.title || ''),
            description: String(t.description || '').slice(0, 2000),
            priority: t.priority || 'medium',
            due_date: t.dueDate || '',
            logged_focus_minutes: focusMinutesByTask.get(String(t._id)) || 0
        }));

        // Only completed tasks with genuine completed focus sessions count as ML observations
        const historyObservations = completedTasks
            .filter((t) => (focusMinutesByTask.get(String(t._id)) || 0) >= 5)
            .map((t) => ({
                priority: t.priority || 'medium',
                description: String(t.description || '').slice(0, 2000),
                due_date: t.dueDate || '',
                completed_task: true,
                actual_focus_minutes: focusMinutesByTask.get(String(t._id))
            }));

        const aiPlan = await requestAiStudyPlan({
            tasks: sanitizedTasks,
            history_observations: historyObservations,
            available_minutes: avail,
            preferred_block_minutes: block,
            break_minutes: brk,
            ...(todayStr ? { today: todayStr } : {})
        });

        const persisted = await StudyPlan.create({
            user: userObjectId,
            modelVersion: aiPlan.model_version,
            mode: aiPlan.mode,
            trainingSamples: aiPlan.training_samples || 0,
            availableMinutes: avail,
            preferredBlockMinutes: block,
            breakMinutes: brk,
            totalPlannedMinutes: aiPlan.total_planned_minutes,
            totalStudyMinutes: aiPlan.total_study_minutes,
            totalBreakMinutes: aiPlan.total_break_minutes,
            totalEstimatedWorkloadMinutes: aiPlan.total_estimated_workload_minutes,
            unscheduledMinutes: aiPlan.unscheduled_minutes,
            rankedTasks: aiPlan.ranked_tasks,
            schedule: aiPlan.schedule,
            unscheduledTasks: aiPlan.unscheduled_tasks,
            warnings: aiPlan.warnings
        });

        return res.status(201).json({
            success: true,
            plan: persisted
        });
    } catch (error) {
        next(error);
    }
});

module.exports = router;
module.exports.aiRateLimiter = aiRateLimiter;

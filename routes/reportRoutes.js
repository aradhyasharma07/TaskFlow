// ==============================================================================
// Phase 8A: Authenticated Task Reports & Export Routes (CSV / PDF)
// File: routes/reportRoutes.js
//
// ENDPOINTS (all protected by verifyToken):
//   GET /api/v1/reports/summary
//   GET /api/v1/reports/export/csv
//   GET /api/v1/reports/export/pdf
// ==============================================================================

const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();

const Task = require('../models/Task');
const { verifyToken } = require('../middleware/auth');
const { createRateLimiter } = require('../middleware/rateLimiter');
const { isMongoConnected } = require('../config/db');
const {
    MAX_REPORT_TASKS,
    parseReportFilters,
    filterTasks,
    calculateReportStats,
    buildTasksCsv,
    buildTasksPdfBuffer
} = require('../services/reportService');

const reportRateLimiter = createRateLimiter({
    namespace: 'reports',
    windowMs: 15 * 60 * 1000,
    maxRequests: Number(process.env.REPORT_RATE_LIMIT_MAX) || 30,
    message: 'Too many report export requests. Please wait a moment and try again.'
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

async function fetchFilteredReportData(userId, query) {
    const filters = parseReportFilters(query);
    const userObjectId = new mongoose.Types.ObjectId(userId);

    const mongoQuery = { user: userObjectId };
    if (filters.priority !== 'all') {
        mongoQuery.priority = filters.priority;
    }

    const rawTasks = await Task.find(mongoQuery)
        .select('_id id title description priority dueDate completed createdAt')
        .sort({ createdAt: -1 })
        .limit(MAX_REPORT_TASKS + 1)
        .lean();

    const truncated = rawTasks.length > MAX_REPORT_TASKS;
    const boundedTasks = truncated ? rawTasks.slice(0, MAX_REPORT_TASKS) : rawTasks;
    const filteredTasks = filterTasks(boundedTasks, filters);
    const stats = calculateReportStats(filteredTasks, filters.today);

    return {
        filters,
        stats,
        tasks: filteredTasks,
        truncated
    };
}

// GET /api/v1/reports/summary
router.get('/summary', async (req, res, next) => {
    try {
        const filters = parseReportFilters(req.query);
        if (!ensureDatabase(res)) return;

        const data = await fetchFilteredReportData(req.user.id, req.query);
        return res.json({
            success: true,
            filters: data.filters,
            stats: data.stats,
            tasks: data.tasks,
            truncated: data.truncated,
            generatedAt: new Date().toISOString()
        });
    } catch (error) {
        if (error.statusCode === 400) {
            return res.status(400).json({ success: false, error: error.message });
        }
        next(error);
    }
});

// GET /api/v1/reports/export/csv
router.get('/export/csv', reportRateLimiter, async (req, res, next) => {
    try {
        parseReportFilters(req.query);
        if (!ensureDatabase(res)) return;

        const data = await fetchFilteredReportData(req.user.id, req.query);
        const csvContent = buildTasksCsv(data.tasks, data.filters.today);
        const filename = `taskflow-report-${data.filters.today}.csv`;

        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.setHeader('Cache-Control', 'no-store');
        return res.status(200).send(csvContent);
    } catch (error) {
        if (error.statusCode === 400) {
            return res.status(400).json({ success: false, error: error.message });
        }
        next(error);
    }
});

// GET /api/v1/reports/export/pdf
router.get('/export/pdf', reportRateLimiter, async (req, res, next) => {
    try {
        parseReportFilters(req.query);
        if (!ensureDatabase(res)) return;

        const data = await fetchFilteredReportData(req.user.id, req.query);
        const generatedAt = new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
        const pdfBuffer = await buildTasksPdfBuffer({
            userName: req.user.name || 'Student',
            generatedAt,
            filters: data.filters,
            stats: data.stats,
            tasks: data.tasks,
            todayKey: data.filters.today
        });
        const filename = `taskflow-report-${data.filters.today}.pdf`;

        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.setHeader('Cache-Control', 'no-store');
        return res.status(200).send(pdfBuffer);
    } catch (error) {
        if (error.statusCode === 400) {
            return res.status(400).json({ success: false, error: error.message });
        }
        next(error);
    }
});

module.exports = router;
module.exports.reportRateLimiter = reportRateLimiter;

// ==============================================================================
// Phase 5: User-Scoped Activity History API
// File: routes/historyRoutes.js
//
// ENDPOINTS:
//   GET /api/history -> Paginated activity timeline with action & date filters
// ==============================================================================

const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const ActivityLog = require('../models/ActivityLog');
const { ACTIVITY_ACTIONS } = require('../models/ActivityLog');
const { verifyToken } = require('../middleware/auth');
const { isMongoConnected } = require('../config/db');

const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

router.use(verifyToken);

// GET /api/history
router.get('/', async (req, res, next) => {
    try {
        if (!isMongoConnected()) {
            return res.status(503).json({
                success: false,
                error: 'Database is currently unavailable. Please try again later.'
            });
        }

        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 15));
        const action = typeof req.query.action === 'string' ? req.query.action.trim() : '';
        const startDate = typeof req.query.startDate === 'string' ? req.query.startDate.trim() : '';
        const endDate = typeof req.query.endDate === 'string' ? req.query.endDate.trim() : '';

        const filter = {
            user: new mongoose.Types.ObjectId(req.user.id)
        };

        if (action && action !== 'all') {
            if (!ACTIVITY_ACTIONS.includes(action)) {
                return res.status(400).json({
                    success: false,
                    error: 'Invalid activity action filter'
                });
            }
            filter.action = action;
        }

        if (startDate || endDate) {
            filter.createdAt = {};
            if (startDate) {
                if (!DATE_KEY_REGEX.test(startDate)) {
                    return res.status(400).json({ success: false, error: 'startDate must be YYYY-MM-DD' });
                }
                filter.createdAt.$gte = new Date(`${startDate}T00:00:00.000Z`);
            }
            if (endDate) {
                if (!DATE_KEY_REGEX.test(endDate)) {
                    return res.status(400).json({ success: false, error: 'endDate must be YYYY-MM-DD' });
                }
                filter.createdAt.$lte = new Date(`${endDate}T23:59:59.999Z`);
            }
        }

        const skip = (page - 1) * limit;
        const [items, total] = await Promise.all([
            ActivityLog.find(filter)
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit)
                .lean(),
            ActivityLog.countDocuments(filter)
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

module.exports = router;

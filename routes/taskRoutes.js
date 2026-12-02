// ==============================================================================
// Phase 3: User-Specific Task Routes (JWT Auth, Ownership Isolation & Attachments)
// File: routes/taskRoutes.js
//
// SECURITY:
//   - All routes require a verified access JWT (verifyToken).
//   - Pending-OTP and legacy pre-Phase-2C tokens are rejected.
//   - Ownership is always assigned from req.user.id (never from req.body.user).
//   - All CRUD, stats, and attachment routes filter by { user: req.user.id }.
// ==============================================================================

const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const Task = require('../models/Task');
const upload = require('../middleware/upload');
const { validateTaskInput } = require('../middleware/validate');
const { verifyToken } = require('../middleware/auth');
const { isMongoConnected } = require('../config/db');
const { recordActivity } = require('../services/activityService');
const { dismissTaskDeadlineNotifications } = require('../services/notificationService');
const {
    buildUserCacheKey,
    getJson,
    setJson,
    invalidateUserTaskStatsCache,
    invalidateUserAnalyticsCache
} = require('../services/cacheService');

const uploadDir = path.resolve(__dirname, '..', process.env.UPLOAD_DIR || 'uploads');

// Enforce verified access JWT on every task endpoint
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

/**
 * Finds a task owned by userId using either numeric `id` or MongoDB `_id`.
 * Never returns tasks belonging to other users or ownerless legacy tasks.
 */
async function findOwnedTaskByIdentifier(identifier, userId, populateUser = false) {
    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
        return null;
    }

    const numericId = Number(identifier);
    let filter = null;

    if (!Number.isNaN(numericId) && String(numericId) === String(identifier).trim()) {
        filter = { id: numericId, user: userId };
    } else if (mongoose.Types.ObjectId.isValid(identifier)) {
        filter = { _id: identifier, user: userId };
    } else {
        return null;
    }

    let query = Task.findOne(filter);
    if (populateUser) {
        query = query.populate('user', 'name email');
    }

    return await query;
}

/**
 * Pre-upload middleware: verifies DB connectivity and task ownership BEFORE Multer
 * writes any uploaded file to disk.
 */
async function ensureOwnedTaskForUpload(req, res, next) {
    try {
        if (!ensureDatabase(res)) return;

        const task = await findOwnedTaskByIdentifier(req.params.id, req.user.id);
        if (!task) {
            return res.status(404).json({ success: false, error: 'Task not found' });
        }

        req.ownedTask = task;
        next();
    } catch (error) {
        next(error);
    }
}

// ===== 1. GET ALL TASKS FOR AUTHENTICATED USER (Bounded, Filterable, Optional Pagination) =====
router.get('/', async (req, res, next) => {
    try {
        if (!ensureDatabase(res)) return;

        const filter = { user: req.user.id };
        const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
        const priority = typeof req.query.priority === 'string' ? req.query.priority.trim() : '';
        const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
        const sortParam = typeof req.query.sort === 'string' ? req.query.sort.trim() : 'newest';

        if (status === 'completed') filter.completed = true;
        else if (status === 'pending') filter.completed = false;

        if (priority && ['low', 'medium', 'high'].includes(priority)) {
            filter.priority = priority;
        }

        if (search) {
            const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const regex = new RegExp(escaped, 'i');
            filter.$or = [{ title: regex }, { description: regex }];
        }

        const sortMap = {
            newest: { createdAt: -1 },
            oldest: { createdAt: 1 },
            alphabetical: { title: 1 },
            priority: { priority: 1, createdAt: -1 }
        };
        const sortSpec = sortMap[sortParam] || sortMap.newest;

        if (req.query.page !== undefined || req.query.paginated === 'true') {
            const page = Math.max(1, parseInt(req.query.page, 10) || 1);
            const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
            const skip = (page - 1) * limit;

            const [items, total] = await Promise.all([
                Task.find(filter).populate('user', 'name email').sort(sortSpec).skip(skip).limit(limit),
                Task.countDocuments(filter)
            ]);
            const totalPages = Math.max(1, Math.ceil(total / limit));
            return res.json({
                success: true,
                items,
                pagination: { page, limit, total, totalPages, hasNextPage: page < totalPages, hasPrevPage: page > 1 }
            });
        }

        const dbTasks = await Task.find(filter)
            .populate('user', 'name email')
            .sort(sortSpec)
            .limit(500);
        return res.json(dbTasks);
    } catch (error) {
        next(error);
    }
});

// ===== 2. GET USER-SPECIFIC TASK STATISTICS (Redis-Cached) =====
router.get('/stats', async (req, res, next) => {
    try {
        if (!ensureDatabase(res)) return;

        const cacheKey = buildUserCacheKey(req.user.id, 'task_stats', 'summary');
        const cached = await getJson(cacheKey);
        if (cached) {
            return res.json({ success: true, cached: true, stats: cached });
        }

        const userObjectId = new mongoose.Types.ObjectId(req.user.id);
        const [total, completed] = await Promise.all([
            Task.countDocuments({ user: userObjectId }),
            Task.countDocuments({ user: userObjectId, completed: true })
        ]);
        const pending = total - completed;
        const percentage = total === 0 ? 0 : Math.round((completed / total) * 100);
        const stats = { total, completed, pending, percentage };

        await setJson(cacheKey, stats, 60);
        return res.json({ success: true, cached: false, stats });
    } catch (error) {
        next(error);
    }
});

// ===== 3. GET SINGLE OWNED TASK BY ID =====
router.get('/:id', async (req, res, next) => {
    try {
        if (!ensureDatabase(res)) return;

        const task = await findOwnedTaskByIdentifier(req.params.id, req.user.id, true);
        if (!task) {
            return res.status(404).json({ success: false, error: 'Task not found' });
        }
        return res.json(task);
    } catch (error) {
        next(error);
    }
});

// ===== 4. CREATE TASK (OWNERSHIP FROM VERIFIED req.user.id ONLY) =====
router.post('/', validateTaskInput, async (req, res, next) => {
    try {
        if (!ensureDatabase(res)) return;

        const { title, description = '', priority = 'medium', dueDate = '' } = req.body;
        const newTask = new Task({
            id: Date.now(),
            title,
            description,
            priority,
            dueDate,
            completed: false,
            user: req.user.id
        });

        const savedTask = await newTask.save();
        await Promise.all([
            recordActivity({ userId: req.user.id, action: 'task_created', task: savedTask }),
            invalidateUserTaskStatsCache(req.user.id),
            invalidateUserAnalyticsCache(req.user.id)
        ]);
        return res.status(201).json(savedTask);
    } catch (error) {
        next(error);
    }
});

// ===== 5. UPDATE OWNED TASK =====
router.put('/:id', validateTaskInput, async (req, res, next) => {
    try {
        if (!ensureDatabase(res)) return;

        const task = await findOwnedTaskByIdentifier(req.params.id, req.user.id);
        if (!task) {
            return res.status(404).json({ success: false, error: 'Task not found' });
        }

        const wasCompleted = Boolean(task.completed);
        const prevTitle = task.title;
        const prevDescription = task.description;
        const prevPriority = task.priority;
        const prevDueDate = task.dueDate;

        const { title, description, priority, dueDate, completed } = req.body;
        task.title = title;
        if (description !== undefined) task.description = description;
        if (priority !== undefined) task.priority = priority;
        if (dueDate !== undefined) task.dueDate = dueDate;
        if (completed !== undefined) task.completed = Boolean(completed);

        const updatedTask = await task.save();

        const isNowCompleted = Boolean(updatedTask.completed);
        const fieldsChanged =
            updatedTask.title !== prevTitle ||
            updatedTask.description !== prevDescription ||
            updatedTask.priority !== prevPriority ||
            updatedTask.dueDate !== prevDueDate;

        if (!wasCompleted && isNowCompleted) {
            await Promise.all([
                recordActivity({ userId: req.user.id, action: 'task_completed', task: updatedTask }),
                dismissTaskDeadlineNotifications(req.user.id, updatedTask._id)
            ]);
        } else if (wasCompleted && !isNowCompleted) {
            await recordActivity({ userId: req.user.id, action: 'task_reopened', task: updatedTask });
        }

        if (fieldsChanged || wasCompleted === isNowCompleted) {
            await recordActivity({ userId: req.user.id, action: 'task_updated', task: updatedTask });
        }

        await Promise.all([
            invalidateUserTaskStatsCache(req.user.id),
            invalidateUserAnalyticsCache(req.user.id)
        ]);

        return res.json(updatedTask);
    } catch (error) {
        next(error);
    }
});

// ===== 6. DELETE OWNED TASK =====
router.delete('/:id', async (req, res, next) => {
    try {
        if (!ensureDatabase(res)) return;

        const task = await findOwnedTaskByIdentifier(req.params.id, req.user.id);
        if (!task) {
            return res.status(404).json({ success: false, error: 'Task not found' });
        }

        await Promise.all([
            recordActivity({
                userId: req.user.id,
                action: 'task_deleted',
                task
            }),
            dismissTaskDeadlineNotifications(req.user.id, task._id)
        ]);
        await task.deleteOne();
        await Promise.all([
            invalidateUserTaskStatsCache(req.user.id),
            invalidateUserAnalyticsCache(req.user.id)
        ]);
        return res.json({ success: true, message: 'Task deleted successfully' });
    } catch (error) {
        next(error);
    }
});

// ===== 7. UPLOAD ATTACHMENT TO OWNED TASK (Multer) =====
router.post('/:id/upload', ensureOwnedTaskForUpload, upload.single('attachment'), async (req, res, next) => {
    try {
        if (!req.file) {
            return res.status(400).json({ success: false, error: 'No file was uploaded' });
        }

        const task = req.ownedTask;
        task.attachment = req.file.filename;
        await task.save();

        await recordActivity({
            userId: req.user.id,
            action: 'attachment_uploaded',
            task,
            metadata: { filename: req.file.filename }
        });

        const attachmentUrl = `/api/tasks/${task.id}/attachment`;
        return res.json({
            success: true,
            message: 'Attachment uploaded successfully',
            file: req.file.filename,
            url: attachmentUrl,
            task
        });
    } catch (error) {
        if (req.file && req.file.path) {
            fs.unlink(req.file.path, () => {});
        }
        next(error);
    }
});

// ===== 8. SECURE ATTACHMENT DOWNLOAD/VIEW FOR OWNED TASK =====
router.get('/:id/attachment', async (req, res, next) => {
    try {
        if (!ensureDatabase(res)) return;

        const task = await findOwnedTaskByIdentifier(req.params.id, req.user.id);
        if (!task || !task.attachment) {
            return res.status(404).json({ success: false, error: 'Attachment not found' });
        }

        const safeFilename = path.basename(task.attachment);
        const resolvedPath = path.resolve(uploadDir, safeFilename);
        if (!resolvedPath.startsWith(uploadDir + path.sep) || !fs.existsSync(resolvedPath)) {
            return res.status(404).json({ success: false, error: 'Attachment file not found' });
        }

        return res.sendFile(resolvedPath);
    } catch (error) {
        next(error);
    }
});

module.exports = router;

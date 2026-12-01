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

// ===== 1. GET ALL TASKS FOR AUTHENTICATED USER =====
router.get('/', async (req, res, next) => {
    try {
        if (!ensureDatabase(res)) return;

        const dbTasks = await Task.find({ user: req.user.id })
            .populate('user', 'name email')
            .sort({ createdAt: -1 });
        return res.json(dbTasks);
    } catch (error) {
        next(error);
    }
});

// ===== 2. GET USER-SPECIFIC TASK STATISTICS =====
router.get('/stats', async (req, res, next) => {
    try {
        if (!ensureDatabase(res)) return;

        const userObjectId = new mongoose.Types.ObjectId(req.user.id);
        const [total, completed] = await Promise.all([
            Task.countDocuments({ user: userObjectId }),
            Task.countDocuments({ user: userObjectId, completed: true })
        ]);
        const pending = total - completed;
        const percentage = total === 0 ? 0 : Math.round((completed / total) * 100);

        return res.json({
            success: true,
            stats: { total, completed, pending, percentage }
        });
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
        await recordActivity({
            userId: req.user.id,
            action: 'task_created',
            task: savedTask
        });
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
            await recordActivity({ userId: req.user.id, action: 'task_completed', task: updatedTask });
        } else if (wasCompleted && !isNowCompleted) {
            await recordActivity({ userId: req.user.id, action: 'task_reopened', task: updatedTask });
        }

        if (fieldsChanged || wasCompleted === isNowCompleted) {
            await recordActivity({ userId: req.user.id, action: 'task_updated', task: updatedTask });
        }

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

        await recordActivity({
            userId: req.user.id,
            action: 'task_deleted',
            task
        });
        await task.deleteOne();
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

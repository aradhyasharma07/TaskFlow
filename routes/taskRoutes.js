// ==============================================================================
// RESTful API Task Routes (CRUD, Multer Upload & MongoDB Persistence)
// File: routes/taskRoutes.js
//
// Phase 1 Updates:
//   - All operations persist directly to MongoDB via Mongoose.
//   - Removed silent data/tasks.json fallback (data/tasks.json is preserved untouched).
//   - Supports lookup by numeric `id` (frontend compatibility) or MongoDB `_id`.
// ==============================================================================

const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const Task = require('../models/Task');
const upload = require('../middleware/upload');
const { validateTaskInput } = require('../middleware/validate');
const { optionalAuth } = require('../middleware/auth');
const { isMongoConnected } = require('../config/db');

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
 * Finds a task by numeric legacy `id` or MongoDB `_id`.
 */
async function findTaskByIdentifier(identifier, populateUser = false) {
    const numericId = Number(identifier);
    let query = null;

    if (!Number.isNaN(numericId) && String(numericId) === String(identifier).trim()) {
        query = Task.findOne({ id: numericId });
    } else if (mongoose.Types.ObjectId.isValid(identifier)) {
        query = Task.findById(identifier);
    } else {
        return null;
    }

    if (populateUser) {
        query = query.populate('user', 'name email');
    }

    return await query;
}

// ===== 1. GET ALL TASKS =====
router.get('/', async (req, res, next) => {
    try {
        if (!ensureDatabase(res)) return;

        const dbTasks = await Task.find()
            .populate('user', 'name email')
            .sort({ createdAt: -1 });
        return res.json(dbTasks);
    } catch (error) {
        next(error);
    }
});

// ===== 2. GET SINGLE TASK BY ID =====
router.get('/:id', async (req, res, next) => {
    try {
        if (!ensureDatabase(res)) return;

        const task = await findTaskByIdentifier(req.params.id, true);
        if (!task) {
            return res.status(404).json({ success: false, error: 'Task not found' });
        }
        return res.json(task);
    } catch (error) {
        next(error);
    }
});

// ===== 3. CREATE TASK =====
router.post('/', optionalAuth, validateTaskInput, async (req, res, next) => {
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
            user: req.user ? req.user.id : null
        });

        const savedTask = await newTask.save();
        return res.status(201).json(savedTask);
    } catch (error) {
        next(error);
    }
});

// ===== 4. UPDATE TASK =====
router.put('/:id', validateTaskInput, async (req, res, next) => {
    try {
        if (!ensureDatabase(res)) return;

        const task = await findTaskByIdentifier(req.params.id);
        if (!task) {
            return res.status(404).json({ success: false, error: 'Task not found' });
        }

        const { title, description, priority, dueDate, completed } = req.body;
        task.title = title;
        if (description !== undefined) task.description = description;
        if (priority !== undefined) task.priority = priority;
        if (dueDate !== undefined) task.dueDate = dueDate;
        if (completed !== undefined) task.completed = completed;

        const updatedTask = await task.save();
        return res.json(updatedTask);
    } catch (error) {
        next(error);
    }
});

// ===== 5. DELETE TASK =====
router.delete('/:id', async (req, res, next) => {
    try {
        if (!ensureDatabase(res)) return;

        const task = await findTaskByIdentifier(req.params.id);
        if (!task) {
            return res.status(404).json({ success: false, error: 'Task not found' });
        }

        await task.deleteOne();
        return res.json({ success: true, message: 'Task deleted successfully' });
    } catch (error) {
        next(error);
    }
});

// ===== 6. UPLOAD ATTACHMENT TO TASK (Multer) =====
router.post('/:id/upload', upload.single('attachment'), async (req, res, next) => {
    try {
        if (!ensureDatabase(res)) return;

        if (!req.file) {
            return res.status(400).json({ success: false, error: 'No file was uploaded' });
        }

        const task = await findTaskByIdentifier(req.params.id);
        if (!task) {
            return res.status(404).json({ success: false, error: 'Task not found' });
        }

        const attachmentUrl = `/uploads/${req.file.filename}`;
        task.attachment = req.file.filename;
        await task.save();

        return res.json({
            success: true,
            message: 'Attachment uploaded successfully',
            file: req.file.filename,
            url: attachmentUrl,
            task
        });
    } catch (error) {
        next(error);
    }
});

module.exports = router;

// ==============================================================================
// Mongoose Schema & Model - Task
// File: models/Task.js
//
// Preserves:
//   - Numeric `id` compatibility with existing frontend clients
//   - MongoDB `_id` and `user` ObjectId reference for multi-user ownership
// ==============================================================================

const mongoose = require('mongoose');

const taskSchema = new mongoose.Schema(
    {
        // Numeric ID preserved for compatibility with existing Vanilla & React frontends
        id: {
            type: Number,
            default: () => Date.now(),
            index: true
        },
        title: {
            type: String,
            required: [true, 'Task title is required'],
            trim: true,
            minlength: [2, 'Task title must be at least 2 characters long']
        },
        description: {
            type: String,
            default: '',
            trim: true
        },
        priority: {
            type: String,
            enum: {
                values: ['low', 'medium', 'high'],
                message: '{VALUE} is not a valid priority level (low, medium, high)'
            },
            default: 'medium'
        },
        dueDate: {
            type: String,
            default: ''
        },
        completed: {
            type: Boolean,
            default: false
        },
        attachment: {
            type: String,
            default: null
        },
        // Relationship: Student who created/owns this task
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            default: null,
            index: true
        }
    },
    {
        timestamps: true
    }
);

taskSchema.index({ user: 1, createdAt: -1 });
taskSchema.index({ user: 1, completed: 1, dueDate: 1 });

module.exports = mongoose.model('Task', taskSchema);

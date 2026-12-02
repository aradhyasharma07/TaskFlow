// ==============================================================================
// Phase 8: Persisted AI Study Plan Model
// File: models/StudyPlan.js
// ==============================================================================

const mongoose = require('mongoose');

const studyPlanSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true
        },
        modelVersion: {
            type: String,
            required: true
        },
        mode: {
            type: String,
            enum: ['heuristic', 'ml-assisted'],
            required: true
        },
        trainingSamples: {
            type: Number,
            default: 0,
            min: 0
        },
        availableMinutes: {
            type: Number,
            required: true
        },
        preferredBlockMinutes: {
            type: Number,
            required: true
        },
        breakMinutes: {
            type: Number,
            required: true
        },
        totalPlannedMinutes: {
            type: Number,
            default: 0
        },
        totalStudyMinutes: {
            type: Number,
            default: 0
        },
        totalBreakMinutes: {
            type: Number,
            default: 0
        },
        totalEstimatedWorkloadMinutes: {
            type: Number,
            default: 0
        },
        unscheduledMinutes: {
            type: Number,
            default: 0
        },
        rankedTasks: {
            type: [mongoose.Schema.Types.Mixed],
            default: []
        },
        schedule: {
            type: [mongoose.Schema.Types.Mixed],
            default: []
        },
        unscheduledTasks: {
            type: [mongoose.Schema.Types.Mixed],
            default: []
        },
        warnings: {
            type: [mongoose.Schema.Types.Mixed],
            default: []
        }
    },
    {
        timestamps: true
    }
);

studyPlanSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model('StudyPlan', studyPlanSchema);

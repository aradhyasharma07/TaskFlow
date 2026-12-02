// ==============================================================================
// Phase 5B: Secure Admin Panel & User Management Routes
// File: routes/adminRoutes.js
//
// ENDPOINTS (all require verifyToken + requireAdmin):
//   GET    /api/admin/stats      -> Real MongoDB user statistics
//   GET    /api/admin/users      -> Paginated, searchable, filterable user list
//   GET    /api/admin/users/:id  -> Single user details (safe DTO)
//   POST   /api/admin/users      -> Create student account (requires OTP on login)
//   PUT    /api/admin/users/:id  -> Update permitted fields (name, isActive, role)
//   DELETE /api/admin/users/:id  -> Delete user & associated tasks/files/logs/OTPs
// ==============================================================================

const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const User = require('../models/User');
const Task = require('../models/Task');
const ActivityLog = require('../models/ActivityLog');
const OtpChallenge = require('../models/OtpChallenge');
const FocusSession = require('../models/FocusSession');
const Notification = require('../models/Notification');
const StudyPlan = require('../models/StudyPlan');
const { withRosterTransaction } = require('../models/SystemLock');
const { verifyToken, requireAdmin } = require('../middleware/auth');
const { validateRegisterInput } = require('../middleware/validate');
const { isMongoConnected } = require('../config/db');
const { disconnectUserSockets } = require('../services/socketService');
const {
    invalidateUserTaskStatsCache,
    invalidateUserAnalyticsCache,
    invalidateUserFocusCache
} = require('../services/cacheService');

const uploadDir = path.resolve(__dirname, '..', process.env.UPLOAD_DIR || 'uploads');

router.use(verifyToken, requireAdmin);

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

function escapeRegex(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function toSafeAdminUser(user) {
    return {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        isActive: user.isActive !== false,
        authProvider: user.authProvider,
        avatar: user.avatar || null,
        lastLoginAt: user.lastLoginAt || null,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt
    };
}

// ===== 1. GET /api/admin/stats =====
router.get('/stats', async (req, res, next) => {
    try {
        if (!ensureDatabase(res)) return;

        const [
            totalUsers,
            activeUsers,
            inactiveUsers,
            googleUsers,
            localUsers,
            adminUsers,
            studentUsers
        ] = await Promise.all([
            User.countDocuments({}),
            User.countDocuments({ isActive: { $ne: false } }),
            User.countDocuments({ isActive: false }),
            User.countDocuments({ authProvider: 'google' }),
            User.countDocuments({ authProvider: 'local' }),
            User.countDocuments({ role: 'admin' }),
            User.countDocuments({ role: 'student' })
        ]);

        return res.json({
            success: true,
            stats: {
                totalUsers,
                activeUsers,
                inactiveUsers,
                googleUsers,
                localUsers,
                adminUsers,
                studentUsers
            }
        });
    } catch (error) {
        next(error);
    }
});

// ===== 2. GET /api/admin/users =====
router.get('/users', async (req, res, next) => {
    try {
        if (!ensureDatabase(res)) return;

        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 10));
        const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
        const role = typeof req.query.role === 'string' ? req.query.role.trim() : '';
        const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
        const authProvider = typeof req.query.authProvider === 'string' ? req.query.authProvider.trim() : '';

        const filter = {};

        if (search) {
            const safeRegex = new RegExp(escapeRegex(search), 'i');
            filter.$or = [{ name: safeRegex }, { email: safeRegex }];
        }

        if (role && role !== 'all') {
            if (!['student', 'admin'].includes(role)) {
                return res.status(400).json({ success: false, error: 'Invalid role filter' });
            }
            filter.role = role;
        }

        if (status && status !== 'all') {
            if (status === 'active') {
                filter.isActive = { $ne: false };
            } else if (status === 'inactive') {
                filter.isActive = false;
            } else {
                return res.status(400).json({ success: false, error: 'Invalid status filter' });
            }
        }

        if (authProvider && authProvider !== 'all') {
            if (!['local', 'google'].includes(authProvider)) {
                return res.status(400).json({ success: false, error: 'Invalid authProvider filter' });
            }
            filter.authProvider = authProvider;
        }

        const skip = (page - 1) * limit;
        const [users, total] = await Promise.all([
            User.find(filter)
                .select('-password -otpSecurity -welcomeEmail')
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit),
            User.countDocuments(filter)
        ]);

        const totalPages = Math.max(1, Math.ceil(total / limit));

        return res.json({
            success: true,
            users: users.map(toSafeAdminUser),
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

// ===== 3. GET /api/admin/users/:id =====
router.get('/users/:id', async (req, res, next) => {
    try {
        if (!ensureDatabase(res)) return;

        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ success: false, error: 'Invalid user ID format' });
        }

        const user = await User.findById(req.params.id).select('-password -otpSecurity -welcomeEmail');
        if (!user) {
            return res.status(404).json({ success: false, error: 'User not found' });
        }

        return res.json({
            success: true,
            user: toSafeAdminUser(user)
        });
    } catch (error) {
        next(error);
    }
});

// ===== 4. POST /api/admin/users (Create Student Account) =====
router.post('/users', validateRegisterInput, async (req, res, next) => {
    try {
        if (!ensureDatabase(res)) return;

        const { name, email, password } = req.body;
        const studentName = name || email.split('@')[0];

        const existingUser = await User.findOne({ email });
        if (existingUser) {
            return res.status(409).json({
                success: false,
                error: 'An account with this email already exists'
            });
        }

        // Enforce student role & mandatory email OTP verification on first login
        const newUser = new User({
            name: studentName,
            email,
            password,
            role: 'student',
            authProvider: 'local',
            isActive: true,
            welcomeEmail: { status: 'pending', attempts: 0 }
        });
        await newUser.save();

        return res.status(201).json({
            success: true,
            message: 'Student account created. User must verify via email OTP upon sign-in.',
            user: toSafeAdminUser(newUser)
        });
    } catch (error) {
        next(error);
    }
});

// ===== 5. PUT /api/admin/users/:id =====
router.put('/users/:id', async (req, res, next) => {
    try {
        if (!ensureDatabase(res)) return;

        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ success: false, error: 'Invalid user ID format' });
        }

        const targetUser = await User.findById(req.params.id).select('-password -otpSecurity -welcomeEmail');
        if (!targetUser) {
            return res.status(404).json({ success: false, error: 'User not found' });
        }

        const { name, isActive, role } = req.body || {};
        const isSelf = String(targetUser._id) === String(req.user.id);

        if (name !== undefined) {
            if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 80) {
                return res.status(400).json({
                    success: false,
                    error: 'Name must be between 2 and 80 characters long'
                });
            }
            targetUser.name = name.trim();
        }

        const nextIsActive = isActive !== undefined ? Boolean(isActive) : targetUser.isActive !== false;
        const nextRole = role !== undefined ? String(role).trim() : targetUser.role;

        if (role !== undefined && !['student', 'admin'].includes(nextRole)) {
            return res.status(400).json({
                success: false,
                error: "Invalid role. Allowed values: 'student', 'admin'"
            });
        }

        if (isSelf && nextIsActive === false) {
            return res.status(400).json({
                success: false,
                error: 'Administrators cannot deactivate their own account.'
            });
        }

        if (isSelf && nextRole !== targetUser.role) {
            return res.status(400).json({
                success: false,
                error: 'Administrators cannot change their own role.'
            });
        }

        // Require verified OTP login marker before promoting a user to admin
        if (targetUser.role !== 'admin' && nextRole === 'admin' && !targetUser.otpVerifiedAt) {
            return res.status(400).json({
                success: false,
                error: 'User must complete at least one verified OTP sign-in before being promoted to admin.'
            });
        }

        // Last active admin protection serialized via MongoDB-backed distributed lock
        const wasActiveAdmin = targetUser.role === 'admin' && targetUser.isActive !== false;
        const willBeActiveAdmin = nextRole === 'admin' && nextIsActive === true;

        if (wasActiveAdmin && !willBeActiveAdmin) {
            const blocked = await withRosterTransaction('admin_roster_guard', async (session) => {
                const sessionOpts = session ? { session } : {};
                const freshTarget = await User.findById(targetUser._id, null, sessionOpts)
                    .select('-password -otpSecurity -welcomeEmail');
                if (!freshTarget) {
                    return { status: 404, error: 'User not found' };
                }
                const otherActiveAdmins = await User.countDocuments(
                    {
                        _id: { $ne: freshTarget._id },
                        role: 'admin',
                        isActive: { $ne: false }
                    },
                    sessionOpts
                );
                if (otherActiveAdmins === 0) {
                    return {
                        status: 400,
                        error: 'Cannot demote or deactivate the last active administrator.'
                    };
                }
                freshTarget.name = targetUser.name;
                freshTarget.isActive = nextIsActive;
                freshTarget.role = nextRole;
                await freshTarget.save(sessionOpts);
                targetUser.isActive = freshTarget.isActive;
                targetUser.role = freshTarget.role;
                return null;
            });

            if (blocked) {
                return res.status(blocked.status).json({
                    success: false,
                    error: blocked.error
                });
            }
        } else {
            targetUser.isActive = nextIsActive;
            targetUser.role = nextRole;
            await targetUser.save();
        }

        if (nextIsActive === false) {
            await Promise.all([
                disconnectUserSockets(targetUser._id),
                invalidateUserTaskStatsCache(targetUser._id),
                invalidateUserAnalyticsCache(targetUser._id),
                invalidateUserFocusCache(targetUser._id)
            ]);
        }

        return res.json({
            success: true,
            message: 'User updated successfully',
            user: toSafeAdminUser(targetUser)
        });
    } catch (error) {
        next(error);
    }
});

// ===== 6. DELETE /api/admin/users/:id =====
router.delete('/users/:id', async (req, res, next) => {
    try {
        if (!ensureDatabase(res)) return;

        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ success: false, error: 'Invalid user ID format' });
        }

        const targetUser = await User.findById(req.params.id);
        if (!targetUser) {
            return res.status(404).json({ success: false, error: 'User not found' });
        }

        if (String(targetUser._id) === String(req.user.id)) {
            return res.status(400).json({
                success: false,
                error: 'Administrators cannot delete their own account.'
            });
        }

        let blockedDelete = null;
        if (targetUser.role === 'admin' && targetUser.isActive !== false) {
            blockedDelete = await withRosterTransaction('admin_roster_guard', async (session) => {
                const sessionOpts = session ? { session } : {};
                const freshTarget = await User.findById(targetUser._id, null, sessionOpts);
                if (!freshTarget) {
                    return { status: 404, error: 'User not found' };
                }
                const otherActiveAdmins = await User.countDocuments(
                    {
                        _id: { $ne: freshTarget._id },
                        role: 'admin',
                        isActive: { $ne: false }
                    },
                    sessionOpts
                );
                if (otherActiveAdmins === 0) {
                    return {
                        status: 400,
                        error: 'Cannot delete the last active administrator.'
                    };
                }
                await freshTarget.deleteOne(sessionOpts);
                return null;
            });

            if (blockedDelete) {
                return res.status(blockedDelete.status).json({
                    success: false,
                    error: blockedDelete.error
                });
            }
        } else {
            await targetUser.deleteOne();
        }

        // Safe cascading cleanup of user-owned resources
        const userTasks = await Task.find({ user: targetUser._id }).select('attachment');
        let attachmentsDeleted = 0;
        for (const t of userTasks) {
            if (t.attachment) {
                const safeFilename = path.basename(t.attachment);
                const resolvedPath = path.resolve(uploadDir, safeFilename);
                if (resolvedPath.startsWith(uploadDir + path.sep) && fs.existsSync(resolvedPath)) {
                    fs.unlinkSync(resolvedPath);
                    attachmentsDeleted += 1;
                }
            }
        }

        const [taskResult, logResult, otpResult, focusResult, notifResult, planResult] = await Promise.all([
            Task.deleteMany({ user: targetUser._id }),
            ActivityLog.deleteMany({ user: targetUser._id }),
            OtpChallenge.deleteMany({ user: targetUser._id }),
            FocusSession.deleteMany({ user: targetUser._id }),
            Notification.deleteMany({ user: targetUser._id }),
            StudyPlan.deleteMany({ user: targetUser._id })
        ]);

        await Promise.all([
            disconnectUserSockets(targetUser._id),
            invalidateUserTaskStatsCache(targetUser._id),
            invalidateUserAnalyticsCache(targetUser._id),
            invalidateUserFocusCache(targetUser._id)
        ]);

        return res.json({
            success: true,
            message: 'User and associated records deleted successfully',
            cleanup: {
                tasksDeleted: taskResult.deletedCount || 0,
                attachmentsDeleted,
                logsDeleted: logResult.deletedCount || 0,
                challengesDeleted: otpResult.deletedCount || 0,
                focusSessionsDeleted: focusResult.deletedCount || 0,
                notificationsDeleted: notifResult.deletedCount || 0,
                studyPlansDeleted: planResult.deletedCount || 0
            }
        });
    } catch (error) {
        next(error);
    }
});

module.exports = router;

/**
 * Phase 8B: Safe Account-Specific Test History Cleanup CLI
 *
 * Strictly scoped to a single explicitly supplied user account (`--email`).
 * Defaults to read-only dry-run mode.
 *
 * Usage (Dry-Run - default):
 *   node scripts/cleanupTestHistory.js --email student@example.com
 *
 * Usage (Explicit Deletion after reviewing dry-run DB & IDs):
 *   node scripts/cleanupTestHistory.js --email student@example.com --execute --db <dbName> --ids <id1,id2,...> --confirm student@example.com
 *
 * Safety Guarantees:
 *   - Disables Mongoose autoIndex and autoCreate so dry-run never mutates schema/collections
 *   - Preserves genuine login history (`action: 'login_verified'`)
 *   - Never deletes User, Task, or authentication records
 *   - Never deletes records owned by any other user
 *   - Backs up explicitly selected records to JSON before deletion
 *   - Invalidates only the target user's Redis cache keys (never flushes Redis)
 */

const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

mongoose.set('autoIndex', false);
mongoose.set('autoCreate', false);

const User = require('../models/User');
const ActivityLog = require('../models/ActivityLog');
const FocusSession = require('../models/FocusSession');
const Notification = require('../models/Notification');
const StudyPlan = require('../models/StudyPlan');
const { connectRedis, getRedisClient, isRedisConnected } = require('../config/redis');
const {
    invalidateUserTaskStatsCache,
    invalidateUserAnalyticsCache,
    invalidateUserFocusCache
} = require('../services/cacheService');

const CONFIRMED_TEST_TASK_TITLES = new Set(['asdfg', 'dsa', '1234567890']);

function parseArgs(argv) {
    const args = {
        email: '',
        execute: false,
        ids: [],
        confirm: '',
        db: ''
    };

    for (let i = 0; i < argv.length; i += 1) {
        const token = argv[i];
        if (token === '--email' && argv[i + 1]) {
            args.email = String(argv[i + 1]).trim().toLowerCase();
            i += 1;
        } else if (token.startsWith('--email=')) {
            args.email = token.slice('--email='.length).trim().toLowerCase();
        } else if (token === '--execute') {
            args.execute = true;
        } else if (token === '--db' && argv[i + 1]) {
            args.db = String(argv[i + 1]).trim();
            i += 1;
        } else if (token.startsWith('--db=')) {
            args.db = token.slice('--db='.length).trim();
        } else if (token === '--ids' && argv[i + 1]) {
            args.ids = String(argv[i + 1])
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean);
            i += 1;
        } else if (token.startsWith('--ids=')) {
            args.ids = token
                .slice('--ids='.length)
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean);
        } else if (token === '--confirm' && argv[i + 1]) {
            args.confirm = String(argv[i + 1]).trim().toLowerCase();
            i += 1;
        } else if (token.startsWith('--confirm=')) {
            args.confirm = token.slice('--confirm='.length).trim().toLowerCase();
        }
    }

    return args;
}

function isConfirmedTestTaskTitle(title) {
    if (!title || typeof title !== 'string') return false;
    return CONFIRMED_TEST_TASK_TITLES.has(title.trim().toLowerCase());
}

function extractStudyPlanTitles(plan) {
    const titles = new Set();
    for (const item of plan.rankedTasks || []) {
        if (item && item.title) titles.add(String(item.title));
    }
    for (const block of plan.schedule || []) {
        if (block && block.title && block.block_type !== 'break') {
            titles.add(String(block.title));
        }
    }
    for (const item of plan.unscheduledTasks || []) {
        if (item && item.title) titles.add(String(item.title));
    }
    return [...titles];
}

function printUsage() {
    console.error('Usage:');
    console.error('  Dry-run: node scripts/cleanupTestHistory.js --email <account-email>');
    console.error('  Execute: node scripts/cleanupTestHistory.js --email <account-email> --execute --ids <id1,id2> --confirm <account-email>');
}

async function findCandidateRecords(userId) {
    const userObjectId = new mongoose.Types.ObjectId(userId);
    const candidates = [];

    // 1. FocusSession candidates: 1-minute custom session OR linked to confirmed test task titles
    const sessions = await FocusSession.find({ user: userObjectId }).sort({ createdAt: -1 }).lean();
    const candidateSessionIds = new Set();

    for (const s of sessions) {
        const isOneMinCustom = s.mode === 'custom' && Number(s.durationMinutes) === 1;
        const isTestTaskTitle = isConfirmedTestTaskTitle(s.taskTitle);

        if (isOneMinCustom || isTestTaskTitle) {
            candidateSessionIds.add(String(s._id));
            candidates.push({
                collection: 'focussessions',
                model: FocusSession,
                id: String(s._id),
                createdAt: s.createdAt || s.completedAt,
                title: s.taskTitle ? `${s.mode} (${s.durationMinutes}m) - ${s.taskTitle}` : `${s.mode} (${s.durationMinutes}m)`,
                reason: isOneMinCustom
                    ? '1-minute custom test focus session'
                    : `Linked to confirmed test task title "${s.taskTitle}"`,
                doc: s
            });
        }
    }

    // 2. ActivityLog candidates (strictly exclude login_verified)
    const logs = await ActivityLog.find({
        user: userObjectId,
        action: { $ne: 'login_verified' }
    }).sort({ createdAt: -1 }).lean();

    for (const l of logs) {
        const snapTitle = l.taskSnapshot?.title || '';
        const metaSessionId = l.metadata?.focusSessionId ? String(l.metadata.focusSessionId) : '';
        const isOneMinFocusLog =
            l.action === 'focus_completed' &&
            ((l.metadata?.mode === 'custom' && Number(l.metadata?.durationMinutes) === 1) ||
                (metaSessionId && candidateSessionIds.has(metaSessionId)));

        if (isConfirmedTestTaskTitle(snapTitle) || isOneMinFocusLog) {
            candidates.push({
                collection: 'activitylogs',
                model: ActivityLog,
                id: String(l._id),
                createdAt: l.createdAt,
                title: snapTitle ? `${l.action}: ${snapTitle}` : `${l.action} (custom ${l.metadata?.durationMinutes ?? ''}m)`,
                reason: isOneMinFocusLog
                    ? 'Activity log for 1-minute custom test focus session'
                    : `Activity log for deleted test task "${snapTitle}"`,
                doc: l
            });
        }
    }

    // 3. Notification candidates
    const notifications = await Notification.find({ user: userObjectId }).sort({ createdAt: -1 }).lean();
    for (const n of notifications) {
        const linkedSession = n.focusSession ? String(n.focusSession) : '';
        const text = `${n.title || ''} ${n.message || ''}`.toLowerCase();
        const matchedTitle = [...CONFIRMED_TEST_TASK_TITLES].find((t) => text.includes(t));
        const matchesOneMinCustom =
            n.type === 'focus_completed' &&
            (candidateSessionIds.has(linkedSession) || /\b1[\s-]?min(ute)?\b/i.test(text));

        if (matchedTitle || matchesOneMinCustom || (linkedSession && candidateSessionIds.has(linkedSession))) {
            candidates.push({
                collection: 'notifications',
                model: Notification,
                id: String(n._id),
                createdAt: n.createdAt,
                title: `${n.type}: ${n.title}`,
                reason: matchedTitle
                    ? `Notification referencing deleted test task "${matchedTitle}"`
                    : 'Notification linked to 1-minute custom test focus session',
                doc: n
            });
        }
    }

    // 4. StudyPlan candidates
    const plans = await StudyPlan.find({ user: userObjectId }).sort({ createdAt: -1 }).lean();
    for (const p of plans) {
        const titles = extractStudyPlanTitles(p);
        const matchedTitles = titles.filter((t) => isConfirmedTestTaskTitle(t));
        const allTestTasks = titles.length > 0 && matchedTitles.length === titles.length;

        if (matchedTitles.length > 0 || (titles.length === 0 && p.totalStudyMinutes === 0)) {
            candidates.push({
                collection: 'studyplans',
                model: StudyPlan,
                id: String(p._id),
                createdAt: p.createdAt,
                title: `StudyPlan (${p.mode}, ${p.availableMinutes}m) [${titles.join(', ') || 'empty'}]`,
                reason: allTestTasks
                    ? `Historical study plan containing only deleted test tasks (${matchedTitles.join(', ')})`
                    : matchedTitles.length > 0
                        ? `Historical study plan referencing deleted test task(s): ${matchedTitles.join(', ')}`
                        : 'Empty historical test study plan',
                doc: p
            });
        }
    }

    return candidates;
}

async function run() {
    const args = parseArgs(process.argv.slice(2));
    if (!args.email || !args.email.includes('@')) {
        console.error('Error: --email <account-email> is required.');
        printUsage();
        process.exit(1);
    }

    const uri = process.env.MONGO_URI || process.env.MONGODB_URI;
    if (!uri) {
        console.error('Error: MONGO_URI environment variable is not set.');
        process.exit(1);
    }

    await mongoose.connect(uri, {
        autoIndex: false,
        autoCreate: false
    });

    try {
        console.log('=== TaskFlow Account-Specific Test History Cleanup ===');
        console.log(`Mode: ${args.execute ? 'EXECUTE (explicit IDs required)' : 'READ-ONLY DRY-RUN'}`);
        console.log(`Database: ${mongoose.connection.name}`);

        const targetUser = await User.findOne({ email: args.email })
            .select('_id name email role authProvider isActive createdAt')
            .lean();

        if (!targetUser) {
            console.error(`Error: No user found with email "${args.email}".`);
            process.exit(1);
        }

        console.log(`Verified User: ${targetUser.name} <${targetUser.email}> (id=${targetUser._id}, role=${targetUser.role})`);

        const candidates = await findCandidateRecords(targetUser._id);
        console.log(`\nCandidate Records Found: ${candidates.length}`);

        if (candidates.length === 0) {
            console.log('No candidate historical test records matched for this account.');
            return;
        }

        for (const item of candidates) {
            const dateStr = item.createdAt ? new Date(item.createdAt).toISOString() : 'unknown-date';
            console.log(`  - [${item.collection}] id=${item.id} | date=${dateStr} | ${item.title} | Reason: ${item.reason}`);
        }

        if (!args.execute) {
            console.log('\nDry-run complete. No records were modified or deleted.');
            console.log('To delete specific records after review, run:');
            console.log(`  node scripts/cleanupTestHistory.js --email ${targetUser.email} --execute --db ${mongoose.connection.name} --ids <comma-separated-ids> --confirm ${targetUser.email}`);
            return;
        }

        // Explicit deletion validation
        if (!args.db || args.db !== mongoose.connection.name) {
            console.error(`Error: --db must explicitly match connected database "${mongoose.connection.name}". Aborting.`);
            process.exit(1);
        }
        if (args.confirm !== targetUser.email) {
            console.error(`Error: --confirm must exactly match "${targetUser.email}". Aborting.`);
            process.exit(1);
        }
        if (args.ids.length === 0) {
            console.error('Error: --execute requires explicit --ids <id1,id2,...>. Aborting.');
            process.exit(1);
        }

        const candidateById = new Map(candidates.map((c) => [c.id, c]));
        const selected = [];
        for (const id of args.ids) {
            if (!mongoose.Types.ObjectId.isValid(id)) {
                console.error(`Error: Invalid ObjectId "${id}". Aborting.`);
                process.exit(1);
            }
            const match = candidateById.get(id);
            if (!match) {
                console.error(`Error: Record id "${id}" is not a verified candidate for ${targetUser.email}. Aborting.`);
                process.exit(1);
            }
            selected.push(match);
        }

        // Backup explicitly selected records before deletion
        const backupDir = path.join(__dirname, '..', 'backups');
        fs.mkdirSync(backupDir, { recursive: true });
        const safeEmail = targetUser.email.replace(/[^a-z0-9._-]/gi, '_');
        const backupPath = path.join(backupDir, `cleanup-history-${safeEmail}-${Date.now()}.json`);
        const backupPayload = {
            exportedAt: new Date().toISOString(),
            database: mongoose.connection.name,
            user: {
                id: String(targetUser._id),
                email: targetUser.email,
                name: targetUser.name
            },
            records: selected.map((s) => ({
                collection: s.collection,
                id: s.id,
                reason: s.reason,
                document: s.doc
            }))
        };
        fs.writeFileSync(backupPath, JSON.stringify(backupPayload, null, 2), 'utf8');
        console.log(`\nBackup written: ${backupPath} (${selected.length} record(s))`);

        // Delete explicitly selected records scoped strictly to targetUser._id
        const groupedIds = {
            activitylogs: [],
            focussessions: [],
            notifications: [],
            studyplans: []
        };
        for (const item of selected) {
            groupedIds[item.collection].push(new mongoose.Types.ObjectId(item.id));
        }

        const deletionSummary = {};
        if (groupedIds.activitylogs.length > 0) {
            const res = await ActivityLog.deleteMany({
                _id: { $in: groupedIds.activitylogs },
                user: targetUser._id,
                action: { $ne: 'login_verified' }
            });
            deletionSummary.activitylogs = res.deletedCount;
        }
        if (groupedIds.focussessions.length > 0) {
            const res = await FocusSession.deleteMany({
                _id: { $in: groupedIds.focussessions },
                user: targetUser._id
            });
            deletionSummary.focussessions = res.deletedCount;
        }
        if (groupedIds.notifications.length > 0) {
            const res = await Notification.deleteMany({
                _id: { $in: groupedIds.notifications },
                user: targetUser._id
            });
            deletionSummary.notifications = res.deletedCount;
        }
        if (groupedIds.studyplans.length > 0) {
            const res = await StudyPlan.deleteMany({
                _id: { $in: groupedIds.studyplans },
                user: targetUser._id
            });
            deletionSummary.studyplans = res.deletedCount;
        }

        console.log('Deletion summary:', deletionSummary);

        // Invalidate only the affected user's Redis cache keys (never flush Redis)
        if (process.env.REDIS_URL) {
            await connectRedis();
            if (isRedisConnected()) {
                const cleared =
                    (await invalidateUserTaskStatsCache(targetUser._id)) +
                    (await invalidateUserAnalyticsCache(targetUser._id)) +
                    (await invalidateUserFocusCache(targetUser._id));
                console.log(`Invalidated ${cleared} user-scoped Redis cache key(s).`);
                try {
                    await getRedisClient().quit();
                } catch {
                    // Ignore disconnect warning
                }
            }
        }
    } finally {
        await mongoose.disconnect();
    }
}

run()
    .then(() => process.exit(0))
    .catch((err) => {
        console.error('Cleanup script failed:', err);
        process.exit(1);
    });

/**
 * Phase 8B / 9C: Reusable Account-Specific Test History Cleanup CLI
 *
 * Strictly scoped to a single explicitly supplied user account (`--email`)
 * and explicitly supplied test task titles (`--titles` / `--title`).
 * Defaults to read-only dry-run mode.
 *
 * Usage (Dry-Run - default):
 *   node scripts/cleanupTestHistory.js --email student@example.com --titles "asdfghjkl,123456789"
 *
 * Usage (Legacy Phase 8B titles backwards-compatible flag):
 *   node scripts/cleanupTestHistory.js --email student@example.com --legacy-titles
 *
 * Usage (Explicit Deletion after reviewing dry-run DB & IDs):
 *   node scripts/cleanupTestHistory.js --email student@example.com --titles "asdfghjkl,123456789" --execute --db <dbName> --ids <id1,id2,...> --confirm student@example.com
 */

const dns = require('dns');
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

if (String(process.env.MONGO_URI || process.env.MONGODB_URI || '').startsWith('mongodb+srv://')) {
    dns.setServers(['8.8.8.8', '8.8.4.4']);
}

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

const LEGACY_PHASE8B_TITLES = ['asdfg', 'dsa', '1234567890'];

function parseArgs(argv) {
    const args = {
        email: '',
        titles: [],
        legacyTitles: false,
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
        } else if ((token === '--titles' || token === '--title') && argv[i + 1]) {
            const parts = String(argv[i + 1])
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean);
            args.titles.push(...parts);
            i += 1;
        } else if (token.startsWith('--titles=')) {
            const parts = token
                .slice('--titles='.length)
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean);
            args.titles.push(...parts);
        } else if (token.startsWith('--title=')) {
            const val = token.slice('--title='.length).trim();
            if (val) args.titles.push(val);
        } else if (token === '--legacy-titles') {
            args.legacyTitles = true;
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

function extractStudyPlanTitles(plan) {
    const titles = new Set();
    for (const item of plan.rankedTasks || []) {
        if (item && item.title) titles.add(String(item.title));
    }
    for (const block of plan.schedule || []) {
        if (block && block.title && block.block_type !== 'break' && block.type !== 'break') {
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
    console.error('  Dry-run: node scripts/cleanupTestHistory.js --email <account-email> --titles "title1,title2"');
    console.error('  Execute: node scripts/cleanupTestHistory.js --email <account-email> --titles "title1,title2" --execute --db <dbName> --ids <id1,id2> --confirm <account-email>');
}

async function findCandidateRecords(userId, targetTitlesSet) {
    const userObjectId = new mongoose.Types.ObjectId(userId);
    const matched = [];
    const uncertain = [];

    const isMatchedTitle = (title) => {
        if (!title || typeof title !== 'string') return false;
        return targetTitlesSet.has(title.trim().toLowerCase());
    };

    const findContainedTitle = (text) => {
        if (!text || typeof text !== 'string') return null;
        const lower = text.toLowerCase();
        for (const t of targetTitlesSet) {
            if (lower.includes(t)) return t;
        }
        return null;
    };

    // 1. FocusSession
    const sessions = await FocusSession.find({ user: userObjectId }).sort({ createdAt: -1 }).lean();
    const matchedSessionIds = new Set();
    const uncertainSessionIds = new Set();

    for (const s of sessions) {
        const isTestTaskTitle = isMatchedTitle(s.taskTitle);
        const isOneMinCustom = s.mode === 'custom' && Number(s.durationMinutes) === 1;
        const summary = s.taskTitle
            ? `${s.mode} (${s.durationMinutes}m) - ${s.taskTitle}`
            : `${s.mode} (${s.durationMinutes}m)`;

        if (isTestTaskTitle) {
            matchedSessionIds.add(String(s._id));
            matched.push({
                collection: 'focussessions',
                id: String(s._id),
                createdAt: s.createdAt || s.completedAt,
                summary,
                reason: `Linked to supplied test task title "${s.taskTitle}"`,
                doc: s
            });
        } else if (isOneMinCustom) {
            uncertainSessionIds.add(String(s._id));
            uncertain.push({
                collection: 'focussessions',
                id: String(s._id),
                createdAt: s.createdAt || s.completedAt,
                summary,
                reason: '1-minute custom focus session (not linked to supplied test task titles; verify before deleting)',
                doc: s
            });
        }
    }

    // 2. ActivityLog (strictly preserve login_verified)
    const logs = await ActivityLog.find({
        user: userObjectId,
        action: { $ne: 'login_verified' }
    }).sort({ createdAt: -1 }).lean();

    for (const l of logs) {
        const snapTitle = l.taskSnapshot?.title || '';
        const metaSessionId = l.metadata?.focusSessionId ? String(l.metadata.focusSessionId) : '';
        const summary = snapTitle
            ? `${l.action}: ${snapTitle}`
            : `${l.action} (${l.metadata?.mode || ''} ${l.metadata?.durationMinutes ?? ''}m)`.trim();

        if (isMatchedTitle(snapTitle) || (metaSessionId && matchedSessionIds.has(metaSessionId))) {
            matched.push({
                collection: 'activitylogs',
                id: String(l._id),
                createdAt: l.createdAt,
                summary,
                reason: isMatchedTitle(snapTitle)
                    ? `Activity log for supplied test task "${snapTitle}"`
                    : 'Activity log linked to matched test focus session',
                doc: l
            });
        } else if (
            l.action === 'focus_completed' &&
            ((l.metadata?.mode === 'custom' && Number(l.metadata?.durationMinutes) === 1) ||
                (metaSessionId && uncertainSessionIds.has(metaSessionId)))
        ) {
            uncertain.push({
                collection: 'activitylogs',
                id: String(l._id),
                createdAt: l.createdAt,
                summary,
                reason: 'Activity log for 1-minute custom focus session (manual review recommended)',
                doc: l
            });
        }
    }

    // 3. Notification
    const notifications = await Notification.find({ user: userObjectId }).sort({ createdAt: -1 }).lean();
    for (const n of notifications) {
        const linkedSession = n.focusSession ? String(n.focusSession) : '';
        const text = `${n.title || ''} ${n.message || ''}`;
        const containedTitle = findContainedTitle(text);
        const summary = `${n.type}: ${n.title}`;

        if (containedTitle || (linkedSession && matchedSessionIds.has(linkedSession))) {
            matched.push({
                collection: 'notifications',
                id: String(n._id),
                createdAt: n.createdAt,
                summary,
                reason: containedTitle
                    ? `Notification referencing supplied test task "${containedTitle}"`
                    : 'Notification linked to matched test focus session',
                doc: n
            });
        } else if (
            n.type === 'focus_completed' &&
            ((linkedSession && uncertainSessionIds.has(linkedSession)) || /\b1[\s-]?min(ute)?\b/i.test(text))
        ) {
            uncertain.push({
                collection: 'notifications',
                id: String(n._id),
                createdAt: n.createdAt,
                summary,
                reason: 'Notification for 1-minute custom focus session (manual review recommended)',
                doc: n
            });
        }
    }

    // 4. StudyPlan
    const plans = await StudyPlan.find({ user: userObjectId }).sort({ createdAt: -1 }).lean();
    for (const p of plans) {
        const titles = extractStudyPlanTitles(p);
        const matchedTitles = titles.filter((t) => isMatchedTitle(t));
        const summary = `StudyPlan (${p.mode}, ${p.availableMinutes}m) [${titles.join(', ') || 'empty'}]`;

        if (matchedTitles.length > 0) {
            matched.push({
                collection: 'studyplans',
                id: String(p._id),
                createdAt: p.createdAt,
                summary,
                reason: `Study plan referencing supplied test task(s): ${matchedTitles.join(', ')}`,
                doc: p
            });
        } else if (titles.length === 0 && p.totalStudyMinutes === 0) {
            uncertain.push({
                collection: 'studyplans',
                id: String(p._id),
                createdAt: p.createdAt,
                summary,
                reason: 'Empty study plan with 0 study minutes (manual review recommended)',
                doc: p
            });
        }
    }

    return { matched, uncertain };
}

function printCandidateList(heading, list) {
    console.log(`\n${heading} (${list.length}):`);
    if (list.length === 0) {
        console.log('  (none)');
        return;
    }
    for (const item of list) {
        const dateStr = item.createdAt ? new Date(item.createdAt).toISOString() : 'unknown-date';
        console.log(`  - [${item.collection}] id=${item.id} | date=${dateStr} | ${item.summary} | Reason: ${item.reason}`);
    }
}

async function run() {
    const args = parseArgs(process.argv.slice(2));
    if (!args.email || !args.email.includes('@')) {
        console.error('Error: --email <account-email> is required.');
        printUsage();
        process.exit(1);
    }

    const effectiveTitles = args.titles.length > 0
        ? args.titles
        : (args.legacyTitles ? LEGACY_PHASE8B_TITLES : []);

    if (effectiveTitles.length === 0) {
        console.error('Error: Provide explicit test task titles via --titles "title1,title2" (or --legacy-titles).');
        printUsage();
        process.exit(1);
    }

    const targetTitlesSet = new Set(effectiveTitles.map((t) => t.trim().toLowerCase()).filter(Boolean));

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
        console.log(`Target Test Titles: ${[...targetTitlesSet].join(', ')}`);

        const targetUser = await User.findOne({ email: args.email })
            .select('_id name email role authProvider isActive createdAt')
            .lean();

        if (!targetUser) {
            console.error(`Error: No user found with email "${args.email}".`);
            process.exit(1);
        }

        console.log(`Verified User: ${targetUser.name} <${targetUser.email}> (id=${targetUser._id}, role=${targetUser.role})`);

        const { matched, uncertain } = await findCandidateRecords(targetUser._id, targetTitlesSet);

        printCandidateList('Matched Test Records', matched);
        printCandidateList('Uncertain Records (Manual Review Required)', uncertain);

        const allCandidates = [...matched, ...uncertain];

        if (!args.execute) {
            console.log('\nDry-run complete. No records were modified or deleted.');
            console.log('To delete explicitly reviewed IDs, run:');
            console.log(`  node scripts/cleanupTestHistory.js --email ${targetUser.email} --titles "${[...targetTitlesSet].join(',')}" --execute --db ${mongoose.connection.name} --ids <comma-separated-ids> --confirm ${targetUser.email}`);
            return;
        }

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

        const candidateById = new Map(allCandidates.map((c) => [c.id, c]));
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

/**
 * Phase 8B: Read-Only Dummy Data & Historical Test Record Audit
 *
 * STRICTLY READ-ONLY:
 *   - Never deletes, modifies, or migrates MongoDB records
 *   - Never deletes user accounts
 *   - Never flushes Redis
 *
 * Usage:
 *   node scripts/auditDummyData.js              (audits legacy JSON + MongoDB)
 *   node scripts/auditDummyData.js --unit-only  (audits legacy JSON + heuristic rules only)
 */

const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const UNIT_ONLY = process.argv.includes('--unit-only');
const LEGACY_JSON_PATH = path.join(__dirname, '..', 'data', 'tasks.json');

const TEST_EMAIL_PATTERNS = [
    /@test\.local$/i,
    /@example\.com$/i,
    /^phase\d+[a-z]?_/i,
    /^test_(user|admin|student)_/i,
    /^isolation_/i
];

function classifyTestEmail(email) {
    if (!email || typeof email !== 'string') return null;
    for (const pattern of TEST_EMAIL_PATTERNS) {
        if (pattern.test(email.trim())) {
            return `Email matches automated test fixture pattern (${pattern})`;
        }
    }
    return null;
}

function auditLegacyJsonFile() {
    const candidates = [];
    if (!fs.existsSync(LEGACY_JSON_PATH)) {
        return { exists: false, count: 0, candidates };
    }

    const raw = fs.readFileSync(LEGACY_JSON_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
        return { exists: true, count: 0, candidates };
    }

    for (const item of parsed) {
        candidates.push({
            collection: 'data/tasks.json (legacy file)',
            id: String(item.id ?? 'unknown'),
            owner: 'unowned (legacy JSON)',
            title: String(item.title || ''),
            reason: 'Legacy pre-MongoDB JSON seed/scratch file entry'
        });
    }

    return { exists: true, count: parsed.length, candidates };
}

async function auditMongoCollections() {
    const uri = process.env.MONGO_URI || process.env.MONGODB_URI;
    if (!uri) {
        throw new Error('MONGO_URI is required to audit MongoDB collections');
    }

    await mongoose.connect(uri);

    const User = require('../models/User');
    const Task = require('../models/Task');
    const ActivityLog = require('../models/ActivityLog');
    const FocusSession = require('../models/FocusSession');
    const Notification = require('../models/Notification');
    const StudyPlan = require('../models/StudyPlan');

    const findings = [];

    try {
        const users = await User.find({}).select('_id email name role authProvider createdAt').lean();
        const candidateUserIds = new Set();

        for (const u of users) {
            const reason = classifyTestEmail(u.email);
            if (reason) {
                candidateUserIds.add(String(u._id));
                findings.push({
                    collection: 'users',
                    id: String(u._id),
                    owner: u.email,
                    reason
                });
            }
        }

        const candidateObjectIds = [...candidateUserIds].map((id) => new mongoose.Types.ObjectId(id));

        const tasks = await Task.find({
            $or: [
                { user: null },
                ...(candidateObjectIds.length ? [{ user: { $in: candidateObjectIds } }] : [])
            ]
        }).select('_id user title createdAt').lean();

        for (const t of tasks) {
            findings.push({
                collection: 'tasks',
                id: String(t._id),
                owner: t.user ? String(t.user) : 'null (unowned)',
                reason: t.user ? 'Owned by candidate test user' : 'Unowned legacy task (user: null)'
            });
        }

        if (candidateObjectIds.length > 0) {
            const [logs, sessions, notifs, plans] = await Promise.all([
                ActivityLog.find({ user: { $in: candidateObjectIds } }).select('_id user action').lean(),
                FocusSession.find({ user: { $in: candidateObjectIds } }).select('_id user clientSessionKey').lean(),
                Notification.find({ user: { $in: candidateObjectIds } }).select('_id user type').lean(),
                StudyPlan.find({ user: { $in: candidateObjectIds } }).select('_id user mode').lean()
            ]);

            for (const l of logs) {
                findings.push({
                    collection: 'activitylogs',
                    id: String(l._id),
                    owner: String(l.user),
                    reason: `Owned by candidate test user (action: ${l.action})`
                });
            }
            for (const s of sessions) {
                findings.push({
                    collection: 'focussessions',
                    id: String(s._id),
                    owner: String(s.user),
                    reason: `Owned by candidate test user (clientSessionKey: ${s.clientSessionKey})`
                });
            }
            for (const n of notifs) {
                findings.push({
                    collection: 'notifications',
                    id: String(n._id),
                    owner: String(n.user),
                    reason: `Owned by candidate test user (type: ${n.type})`
                });
            }
            for (const p of plans) {
                findings.push({
                    collection: 'studyplans',
                    id: String(p._id),
                    owner: String(p.user),
                    reason: `Owned by candidate test user (mode: ${p.mode})`
                });
            }
        }

        const extraTestSessions = await FocusSession.find({
            clientSessionKey: /^(phase\d+|test[-_])/i
        }).select('_id user clientSessionKey').lean();

        for (const s of extraTestSessions) {
            if (!candidateUserIds.has(String(s.user))) {
                findings.push({
                    collection: 'focussessions',
                    id: String(s._id),
                    owner: String(s.user),
                    reason: `clientSessionKey matches test prefix (${s.clientSessionKey})`
                });
            }
        }

        return {
            database: mongoose.connection.name,
            totalUsersScanned: users.length,
            findings
        };
    } finally {
        await mongoose.disconnect();
    }
}

(async () => {
    try {
        console.log('=== TaskFlow Read-Only Dummy Data Audit ===');
        const legacy = auditLegacyJsonFile();
        console.log(`Legacy JSON (${LEGACY_JSON_PATH}): exists=${legacy.exists}, entries=${legacy.count}`);
        for (const item of legacy.candidates) {
            console.log(`  - [${item.collection}] id=${item.id} owner=${item.owner} title=${JSON.stringify(item.title)} | ${item.reason}`);
        }

        if (!UNIT_ONLY) {
            const mongoAudit = await auditMongoCollections();
            console.log(`MongoDB (${mongoAudit.database}): scanned ${mongoAudit.totalUsersScanned} user(s), found ${mongoAudit.findings.length} candidate record(s).`);
            for (const f of mongoAudit.findings) {
                console.log(`  - [${f.collection}] id=${f.id} owner=${f.owner} | ${f.reason}`);
            }
        } else {
            console.log('MongoDB audit skipped (--unit-only mode). Run `node scripts/auditDummyData.js` locally to inspect live MongoDB.');
        }

        console.log('Read-only audit complete. No records were modified or deleted.');
        process.exit(0);
    } catch (err) {
        console.error('Audit failed:', err);
        process.exit(1);
    }
})();

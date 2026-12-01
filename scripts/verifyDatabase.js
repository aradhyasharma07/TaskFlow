// ==============================================================================
// Phase 1: Isolated MongoDB Verification Script
// File: scripts/verifyDatabase.js
//
// PURPOSE:
//   Verifies MongoDB connectivity, User & Task CRUD, populate(), and persistence
//   across reconnects using an ISOLATED test database (`taskflow_test_verify`).
//   Never modifies production or existing user data.
//
// HOW TO RUN:
//   node scripts/verifyDatabase.js
// ==============================================================================

require('dotenv').config();
const assert = require('assert');
const { connectDB, disconnectDB, getDatabaseStatus, sanitizeMongoUri } = require('../config/db');
const User = require('../models/User');
const Task = require('../models/Task');

/**
 * Derives an isolated test database URI from MONGO_TEST_URI or MONGO_URI.
 */
function buildIsolatedTestUri() {
    if (process.env.MONGO_TEST_URI && process.env.MONGO_TEST_URI.trim() !== '') {
        return process.env.MONGO_TEST_URI.trim();
    }

    const baseUri = process.env.MONGO_URI;
    if (!baseUri) {
        throw new Error('Set MONGO_URI or MONGO_TEST_URI in .env before running verifyDatabase.js');
    }

    const url = new URL(baseUri);
    url.pathname = '/taskflow_test_verify';
    return url.toString();
}

async function runVerification() {
    const testUri = buildIsolatedTestUri();
    console.log('=== TaskFlow Phase 1: Isolated MongoDB Verification ===');
    console.log(`Target Test URI: ${sanitizeMongoUri(testUri)}`);

    let testUserId = null;
    let testTaskId = null;

    try {
        // 1. Connect to isolated test database
        await connectDB(testUri);
        const status = getDatabaseStatus();
        assert.strictEqual(status.connected, true, 'Expected database status connected === true');
        assert.strictEqual(status.databaseName, 'taskflow_test_verify', 'Expected isolated test database name');
        console.log('✓ 1. Connected to isolated test database:', status.databaseName);

        // Clean any leftover test documents from prior interrupted runs
        await Task.deleteMany({ title: /^\[VERIFY_PHASE1\]/ });
        await User.deleteMany({ email: /^verify_phase1_.*@example\.com$/ });

        // 2. Create User & verify bcrypt hashing
        const uniqueEmail = `verify_phase1_${Date.now()}@example.com`;
        const user = await User.create({
            name: 'Phase1 Verify Student',
            email: uniqueEmail,
            password: 'VerifyPass123!',
            authProvider: 'local'
        });
        testUserId = user._id;

        assert.notStrictEqual(user.password, 'VerifyPass123!', 'Password must be hashed');
        assert.strictEqual(await user.comparePassword('VerifyPass123!'), true, 'Password comparison must succeed');
        assert.strictEqual(await user.comparePassword('WrongPass'), false, 'Wrong password must fail');
        console.log('✓ 2. User created and bcrypt hashing verified');

        // 3. Create Task linked to User
        const numericId = Date.now();
        const task = await Task.create({
            id: numericId,
            title: '[VERIFY_PHASE1] Persistence Check',
            description: 'Isolated test task',
            priority: 'high',
            dueDate: '2026-12-31',
            completed: false,
            user: user._id
        });
        testTaskId = task._id;
        console.log('✓ 3. Task created with numeric id & User ObjectId');

        // 4. Update Task
        task.completed = true;
        await task.save();
        console.log('✓ 4. Task updated (completed = true)');

        // 5. Disconnect and reconnect to verify true persistence
        await disconnectDB();
        await connectDB(testUri);

        const persistedTask = await Task.findById(testTaskId).populate('user', 'name email');
        assert.ok(persistedTask, 'Task must persist across disconnect/reconnect');
        assert.strictEqual(persistedTask.completed, true, 'Updated field must persist');
        assert.strictEqual(persistedTask.id, numericId, 'Numeric id must persist');
        assert.ok(persistedTask.user, 'Populated user must exist');
        assert.strictEqual(persistedTask.user.email, uniqueEmail, 'Populated user email must match');
        console.log('✓ 5. Persistence & populate("user") verified across reconnect');

        // 6. Delete test records
        await Task.deleteOne({ _id: testTaskId });
        await User.deleteOne({ _id: testUserId });
        const deletedCheck = await Task.findById(testTaskId);
        assert.strictEqual(deletedCheck, null, 'Deleted task must no longer exist');
        console.log('✓ 6. Test records cleaned up');

        console.log('\n✅ ALL PHASE 1 DATABASE CHECKS PASSED!\n');
        await disconnectDB();
        process.exit(0);
    } catch (error) {
        console.error('\n❌ PHASE 1 DATABASE VERIFICATION FAILED:', error.message);
        try {
            if (testTaskId) await Task.deleteOne({ _id: testTaskId });
            if (testUserId) await User.deleteOne({ _id: testUserId });
            await disconnectDB();
        } catch {
            // Ignore cleanup errors
        }
        process.exit(1);
    }
}

runVerification();

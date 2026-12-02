// ==============================================================================
// Phase 9A: MongoDB Transaction + Shared Roster Guard Serialization
// File: models/SystemLock.js
// ==============================================================================

const crypto = require('crypto');
const mongoose = require('mongoose');

const systemLockSchema = new mongoose.Schema(
    {
        _id: {
            type: String,
            required: true
        },
        ownerToken: {
            type: String,
            default: null
        },
        lockedUntil: {
            type: Date,
            default: null
        },
        fenceToken: {
            type: Number,
            default: 0
        }
    },
    {
        versionKey: false
    }
);

const SystemLock = mongoose.model('SystemLock', systemLockSchema);

function isTransientTxError(err) {
    if (!err) return false;
    if (typeof err.hasErrorLabel === 'function') {
        if (err.hasErrorLabel('TransientTransactionError') || err.hasErrorLabel('UnknownTransactionCommitResult')) {
            return true;
        }
    }
    return err.code === 112 || err.codeName === 'WriteConflict';
}

function isUnsupportedTransactionError(err) {
    if (!err) return false;
    const msg = String(err.message || '');
    return (
        err.code === 20 ||
        msg.includes('Transaction numbers are only allowed on a replica set') ||
        msg.includes('does not support transactions')
    );
}

/**
 * Serializes critical database mutations using a MongoDB multi-document ACID
 * transaction and a shared guard document (`_id: lockKey`) so concurrent
 * transactions conflict on the guard document and retry cleanly.
 */
async function withRosterTransaction(lockKey, fn, { maxRetries = 6 } = {}) {
    for (let attempt = 0; attempt < maxRetries; attempt += 1) {
        const session = await mongoose.startSession();
        try {
            let result;
            await session.withTransaction(async () => {
                // Touch shared guard document inside the transaction to serialize writers
                await SystemLock.findOneAndUpdate(
                    { _id: lockKey },
                    {
                        $inc: { fenceToken: 1 },
                        $set: { lockedUntil: new Date() }
                    },
                    {
                        upsert: true,
                        session,
                        returnDocument: 'after'
                    }
                );

                result = await fn(session);
            });
            return result;
        } catch (err) {
            if (isUnsupportedTransactionError(err)) {
                return await withDistributedLock(lockKey, () => fn(null));
            }
            if (isTransientTxError(err) && attempt < maxRetries - 1) {
                await new Promise((r) => setTimeout(r, 25 + Math.floor(Math.random() * 40)));
                continue;
            }
            throw err;
        } finally {
            await session.endSession().catch(() => {});
        }
    }

    const err = new Error('Concurrent administrative update conflicted. Please retry.');
    err.statusCode = 409;
    throw err;
}

/**
 * Fallback distributed lock for standalone MongoDB instances without replica-set transactions.
 */
async function withDistributedLock(lockKey, fn, { leaseMs = 5000, timeoutMs = 6000 } = {}) {
    const ownerToken = crypto.randomBytes(16).toString('hex');
    const deadline = Date.now() + timeoutMs;
    let acquired = false;

    while (Date.now() < deadline) {
        const now = new Date();
        const lockedUntil = new Date(now.getTime() + leaseMs);
        try {
            const doc = await SystemLock.findOneAndUpdate(
                {
                    _id: lockKey,
                    $or: [{ ownerToken: null }, { lockedUntil: null }, { lockedUntil: { $lt: now } }]
                },
                { $set: { ownerToken, lockedUntil }, $inc: { fenceToken: 1 } },
                { upsert: true, returnDocument: 'after' }
            );
            if (doc && doc.ownerToken === ownerToken) {
                acquired = true;
                break;
            }
        } catch (err) {
            if (!err || err.code !== 11000) throw err;
        }
        await new Promise((r) => setTimeout(r, 25 + Math.floor(Math.random() * 25)));
    }

    if (!acquired) {
        const err = new Error('Concurrent administrative update in progress. Please retry.');
        err.statusCode = 409;
        throw err;
    }

    try {
        return await fn();
    } finally {
        await SystemLock.updateOne(
            { _id: lockKey, ownerToken },
            { $set: { ownerToken: null, lockedUntil: null } }
        ).catch(() => {});
    }
}

module.exports = {
    SystemLock,
    withRosterTransaction,
    withDistributedLock
};

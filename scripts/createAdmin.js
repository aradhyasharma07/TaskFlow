// ==============================================================================
// Phase 5B: Secure Administrator Promotion CLI Script
// File: scripts/createAdmin.js
//
// PURPOSE:
//   Promotes an EXISTING, active, OTP-verified TaskFlow account to 'admin'
//   using an explicitly provided email address.
//   Contains NO hardcoded credentials, NO default passwords, and NO automatic
//   admin creation.
//
// HOW TO RUN LOCALLY:
//   node scripts/createAdmin.js --email <verified-user-email>
// ==============================================================================

require('dotenv').config();
const { connectDB, disconnectDB } = require('../config/db');
const User = require('../models/User');

function parseEmailArg() {
    const args = process.argv.slice(2);
    const flagIndex = args.indexOf('--email');
    const rawEmail = flagIndex !== -1 ? args[flagIndex + 1] : args[0];

    if (!rawEmail || typeof rawEmail !== 'string') {
        return null;
    }

    const trimmed = rawEmail.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(trimmed)) {
        return null;
    }
    return trimmed;
}

(async () => {
    const email = parseEmailArg();
    if (!email) {
        console.error('Usage: node scripts/createAdmin.js --email <existing-verified-email>');
        process.exit(1);
    }

    try {
        await connectDB();

        const user = await User.findOne({ email });
        if (!user) {
            console.error(`❌ No user found with email: ${email}`);
            await disconnectDB();
            process.exit(1);
        }

        if (user.isActive === false) {
            console.error('❌ Cannot promote a deactivated account.');
            await disconnectDB();
            process.exit(1);
        }

        if (!user.otpVerifiedAt) {
            console.error('❌ Account must complete at least one verified OTP sign-in before admin promotion.');
            await disconnectDB();
            process.exit(1);
        }

        if (user.role === 'admin') {
            console.log(`ℹ️ User "${user.email}" is already an administrator.`);
            await disconnectDB();
            process.exit(0);
        }

        user.role = 'admin';
        await user.save();

        console.log(`✅ Successfully promoted "${user.email}" to role: admin.`);
        await disconnectDB();
        process.exit(0);
    } catch (error) {
        console.error('❌ Admin promotion failed:', error.message);
        await disconnectDB().catch(() => {});
        process.exit(1);
    }
})();

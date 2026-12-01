// ==============================================================================
// Phase 2C: Manual SMTP Delivery Verification Script
// File: scripts/verifySmtp.js
//
// PURPOSE:
//   Verifies SMTP connectivity and delivers a real test email to SMTP_USER
//   without printing SMTP credentials.
//
// HOW TO RUN LOCALLY:
//   node scripts/verifySmtp.js
// ==============================================================================

require('dotenv').config();
const { sendSmtpTestEmail } = require('../services/emailService');

(async () => {
    console.log('=== TaskFlow Phase 2C: Manual SMTP Verification ===');
    try {
        const result = await sendSmtpTestEmail();
        console.log('✅ SMTP connection verified and test email sent to configured SMTP_USER.');
        console.log(`   Accepted recipients: ${result.acceptedCount}`);
        if (result.messageId) {
            console.log(`   Message ID: ${result.messageId}`);
        }
        process.exit(0);
    } catch (error) {
        console.error('❌ SMTP verification failed:', error.message);
        process.exit(1);
    }
})();

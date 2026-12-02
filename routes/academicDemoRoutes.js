// ==============================================================================
// Phase 7: Isolated Academic Demonstrations (EJS SSR & Express Session)
// File: routes/academicDemoRoutes.js
//
// SECURITY:
//   - Mounted strictly at /demos/*, completely isolated from student JWT APIs
//     and the main React dashboard.
//   - Session middleware uses httpOnly, sameSite: 'lax', and secure in prod.
// ==============================================================================

const crypto = require('crypto');
const express = require('express');
const session = require('express-session');

const router = express.Router();

let demoSessionSecret =
    (process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim()) ||
    (process.env.JWT_SECRET && process.env.JWT_SECRET.trim()) ||
    '';

if (!demoSessionSecret) {
    if (process.env.NODE_ENV === 'production') {
        throw new Error('FATAL SECURITY ERROR: SESSION_SECRET or JWT_SECRET is required in production mode.');
    }
    demoSessionSecret = crypto.randomBytes(32).toString('hex');
}

const demoSessionMiddleware = session({
    name: 'taskflow.demo.sid',
    secret: demoSessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        maxAge: 15 * 60 * 1000
    }
});

// 1. Isolated EJS Server-Side Rendering Demonstration
router.get('/ejs', (req, res) => {
    res.render('demo-ejs', {
        title: 'TaskFlow — EJS Server-Side Rendering Demo',
        renderedAt: new Date().toISOString(),
        topics: [
            { name: 'Dynamic Interpolation', description: 'Escaped <%= %> output prevents XSS.' },
            { name: 'Server-Side Loops', description: 'Renders structured HTML lists on the server.' },
            { name: 'Isolation', description: 'Separated from the student JWT-authenticated React SPA.' }
        ]
    });
});

// 2. Isolated Express Session Management Demonstration
router.use('/session', demoSessionMiddleware);

router.get('/session', (req, res) => {
    req.session.visits = (req.session.visits || 0) + 1;
    req.session.lastVisitedAt = new Date().toISOString();
    res.json({
        success: true,
        demo: 'Express Session Management (Isolated Academic Demo)',
        visits: req.session.visits,
        lastVisitedAt: req.session.lastVisitedAt
    });
});

router.post('/session/reset', (req, res) => {
    req.session.destroy((err) => {
        if (err) {
            return res.status(500).json({ success: false, error: 'Failed to destroy demo session' });
        }
        res.clearCookie('taskflow.demo.sid');
        return res.json({ success: true, message: 'Demo session destroyed' });
    });
});

module.exports = router;

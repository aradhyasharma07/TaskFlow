// ==============================================================================
// TaskFlow - Backend Express Server
// Student Task Management System
//
// Phase 1 Updates:
//   - Waits for a verified MongoDB connection before accepting HTTP requests.
//   - Exits clearly on database startup failure (no silent JSON/memory fallback).
//   - Cloud-deployment compatible (process.env.PORT, relative paths).
// ==============================================================================

require('dotenv').config();
const express = require('express');
const http = require('http');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const { connectDB, getDatabaseStatus, isMongoConnected } = require('./config/db');
const OtpChallenge = require('./models/OtpChallenge');
const ActivityLog = require('./models/ActivityLog');
const FocusSession = require('./models/FocusSession');
const Notification = require('./models/Notification');
const { initSocket } = require('./services/socketService');
const { startDeadlineScheduler } = require('./services/deadlineService');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');

// Route Handlers
const taskRoutes = require('./routes/taskRoutes');
const authRoutes = require('./routes/authRoutes');
const tipRoutes = require('./routes/tipRoutes');
const demoRoutes = require('./routes/demoRoutes');
const historyRoutes = require('./routes/historyRoutes');
const analyticsRoutes = require('./routes/analyticsRoutes');
const adminRoutes = require('./routes/adminRoutes');
const focusRoutes = require('./routes/focusRoutes');
const notificationRoutes = require('./routes/notificationRoutes');

// Initialize Express Application
const app = express();
app.set('trust proxy', 1);
const PORT = process.env.PORT || 3000;

// ===== BUILT-IN & THIRD-PARTY MIDDLEWARE =====

// 1. CORS Middleware
app.use(cors());

// 2. Body Parser Middleware for JSON payloads
app.use(express.json());

// 3. Body Parser Middleware for URL-encoded form submissions
app.use(express.urlencoded({ extended: true }));

// 4. Explicit Public Static Allowlist (never expose __dirname, uploads/, .env, or backend source)
const PUBLIC_ROOT_FILES = new Map([
    ['/', path.join(__dirname, 'index.html')],
    ['/index.html', path.join(__dirname, 'index.html')],
    ['/style.css', path.join(__dirname, 'style.css')],
    ['/script.js', path.join(__dirname, 'script.js')],
    ['/demo-advanced-js.html', path.join(__dirname, 'demo-advanced-js.html')]
]);

app.get(['/', '/index.html', '/style.css', '/script.js', '/demo-advanced-js.html'], (req, res, next) => {
    const filePath = PUBLIC_ROOT_FILES.get(req.path);
    if (filePath && fs.existsSync(filePath)) {
        return res.sendFile(filePath);
    }
    next();
});

app.use('/assets', express.static(path.join(__dirname, 'assets')));
app.use('/team', express.static(path.join(__dirname, 'team')));

// 5. Static File Middleware: Serves built React SPA at /app (and client-side routes)
// NOTE: Public /uploads static serving is disabled; attachments are served
// exclusively via authenticated GET /api/tasks/:id/attachment.
const reactDistPath = path.join(__dirname, 'frontend', 'dist');
app.use('/app', express.static(reactDistPath));
app.get(/^\/app(\/.*)?$/, (req, res, next) => {
    const indexPath = path.join(reactDistPath, 'index.html');
    if (fs.existsSync(indexPath)) {
        return res.sendFile(indexPath);
    }
    next();
});

// ===== SYSTEM HEALTH & STATUS ROUTE =====
app.get('/api/status', (req, res) => {
    const dbStatus = getDatabaseStatus();
    const healthy = isMongoConnected();

    res.status(healthy ? 200 : 503).json({
        success: healthy,
        project: 'TaskFlow - Student Task Management System',
        server: 'Node.js & Express 5',
        environment: process.env.NODE_ENV || 'development',
        uptimeSeconds: Math.floor(process.uptime()),
        database: dbStatus
    });
});

// ===== API ROUTES =====
app.use('/api/auth', authRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/history', historyRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/focus', focusRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/tips', tipRoutes);
app.use('/api/demos', demoRoutes);

// ===== API 404 & CENTRALIZED ERROR-HANDLING MIDDLEWARE =====
app.use('/api', notFoundHandler);
app.use(errorHandler);

// ===== SERVER INITIALIZATION (DB-GATED) =====
async function startServer() {
    try {
        await connectDB();
        await OtpChallenge.init();
        await ActivityLog.init();
        await FocusSession.init();
        await Notification.init();

        const httpServer = http.createServer(app);
        initSocket(httpServer);
        startDeadlineScheduler();

        const server = httpServer.listen(PORT, () => {
            console.log(`\n==================================================`);
            console.log(`🚀 TaskFlow Server listening on port ${PORT}`);
            console.log(`🗄️  Database: ${getDatabaseStatus().provider} (${getDatabaseStatus().databaseName})`);
            console.log(`==================================================\n`);
        });

        return server;
    } catch (error) {
        console.error('\n❌ FATAL STARTUP ERROR: Unable to connect to MongoDB.');
        console.error(`   Reason: ${error.message}`);
        console.error('   Server did not start. Verify MONGO_URI and MongoDB availability.\n');
        process.exit(1);
    }
}

if (require.main === module) {
    startServer();
}

module.exports = { app, startServer };

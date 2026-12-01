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
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const { connectDB, getDatabaseStatus, isMongoConnected } = require('./config/db');
const OtpChallenge = require('./models/OtpChallenge');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');

// Route Handlers
const taskRoutes = require('./routes/taskRoutes');
const authRoutes = require('./routes/authRoutes');
const tipRoutes = require('./routes/tipRoutes');
const demoRoutes = require('./routes/demoRoutes');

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

// 4. Static File Middleware: Serves vanilla HTML/CSS/JS frontend from root
app.use(express.static(__dirname));

// 5. Static File Middleware: Serves uploaded task attachments
const uploadDir = path.join(__dirname, process.env.UPLOAD_DIR || 'uploads');
app.use('/uploads', express.static(uploadDir));

// 6. Static File Middleware: Serves built React SPA at /app (and client-side routes)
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

        const server = app.listen(PORT, () => {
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

// ==============================================================================
// TaskFlow - Backend Express Server (Phase 7: Advanced Backend Engineering)
// ==============================================================================

require('dotenv').config();
const express = require('express');
const http = require('http');
const cors = require('cors');
const helmet = require('helmet');
const swaggerUi = require('swagger-ui-express');
const path = require('path');
const fs = require('fs');

const { connectDB, getDatabaseStatus, isMongoConnected } = require('./config/db');
const { connectRedis, getRedisStatus } = require('./config/redis');
const { openApiSpec } = require('./config/swagger');

const OtpChallenge = require('./models/OtpChallenge');
const ActivityLog = require('./models/ActivityLog');
const FocusSession = require('./models/FocusSession');
const Notification = require('./models/Notification');
const StudyPlan = require('./models/StudyPlan');

const { initSocket } = require('./services/socketService');
const { startDeadlineScheduler } = require('./services/deadlineService');
const { requestLogger } = require('./middleware/requestLogger');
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
const aiRoutes = require('./routes/aiRoutes');
const reportRoutes = require('./routes/reportRoutes');
const academicDemoRoutes = require('./routes/academicDemoRoutes');

const app = express();
app.set('trust proxy', 1);
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

const PORT = process.env.PORT || 3000;

// ===== SECURITY HEADERS (HELMET) =====
// Configured to preserve Google Identity Services, Swagger UI, and Socket.IO
app.use(
    helmet({
        crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
        contentSecurityPolicy: {
            directives: {
                defaultSrc: ["'self'"],
                scriptSrc: ["'self'", "'unsafe-inline'", 'https://accounts.google.com'],
                styleSrc: ["'self'", "'unsafe-inline'", 'https://accounts.google.com'],
                imgSrc: ["'self'", 'data:', 'https:', 'blob:'],
                connectSrc: ["'self'", 'ws:', 'wss:', 'https://accounts.google.com', 'https://api.adviceslip.com'],
                frameSrc: ["'self'", 'https://accounts.google.com'],
                objectSrc: ["'none'"]
            }
        }
    })
);

// ===== CORE MIDDLEWARE =====
const allowedCorsOrigins = (process.env.CORS_ORIGIN || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

const corsOptions = allowedCorsOrigins.length > 0
    ? {
        origin(origin, callback) {
            if (!origin || allowedCorsOrigins.includes(origin)) {
                return callback(null, true);
            }
            return callback(new Error('Not allowed by CORS policy'));
        },
        credentials: true
    }
    : {};

app.use(cors(corsOptions));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(requestLogger);

// ===== EXPLICIT PUBLIC STATIC & ACADEMIC DEMO ALLOWLIST =====
function areAcademicDemosEnabled() {
    if (process.env.NODE_ENV !== 'production') return true;
    return String(process.env.ENABLE_ACADEMIC_DEMOS || '').toLowerCase() === 'true';
}

const LEGACY_DEMO_FILES = new Map([
    ['/legacy', path.join(__dirname, 'index.html')],
    ['/legacy.html', path.join(__dirname, 'index.html')],
    ['/style.css', path.join(__dirname, 'style.css')],
    ['/script.js', path.join(__dirname, 'script.js')],
    ['/demo-advanced-js.html', path.join(__dirname, 'demo-advanced-js.html')]
]);

app.get(['/legacy', '/legacy.html', '/style.css', '/script.js', '/demo-advanced-js.html'], (req, res, next) => {
    if (!areAcademicDemosEnabled()) {
        return res.status(404).json({ success: false, error: 'Not found' });
    }
    const filePath = LEGACY_DEMO_FILES.get(req.path);
    if (filePath && fs.existsSync(filePath)) {
        return res.sendFile(filePath);
    }
    next();
});

// Built React SPA at / and /app (plus explicit client-side deep links)
const reactDistPath = path.join(__dirname, 'frontend', 'dist');
app.use('/assets', express.static(path.join(reactDistPath, 'assets')));
app.use('/assets', express.static(path.join(__dirname, 'assets')));
app.use('/team', express.static(path.join(__dirname, 'team')));
app.use('/app', express.static(reactDistPath, { index: false }));

const REACT_SPA_ROUTES = [
    '/',
    '/login',
    '/register',
    '/verify-otp',
    '/tasks',
    '/calendar',
    '/history',
    '/analytics',
    '/reports',
    '/focus',
    '/notifications',
    '/assistant',
    '/settings',
    /^\/admin(\/.*)?$/,
    /^\/app(\/.*)?$/
];

app.get(REACT_SPA_ROUTES, (req, res, next) => {
    const indexPath = path.join(reactDistPath, 'index.html');
    if (fs.existsSync(indexPath)) {
        return res.sendFile(indexPath);
    }
    next();
});

// ===== SWAGGER / OPENAPI DOCUMENTATION =====
app.get('/api-docs.json', (req, res) => res.json(openApiSpec));
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));

// ===== ISOLATED ACADEMIC DEMOS (EJS & EXPRESS SESSION) =====
app.use('/demos', (req, res, next) => {
    if (!areAcademicDemosEnabled()) {
        return res.status(404).json({ success: false, error: 'Academic demos are disabled in production' });
    }
    return academicDemoRoutes(req, res, next);
});

// ===== VERSIONED & BACKWARD-COMPATIBLE API MOUNTING (/api/v1 & /api) =====
function mountApiRoutes(prefix) {
    app.get(`${prefix}/health`, (req, res) => {
        res.json({
            success: true,
            status: 'alive',
            environment: process.env.NODE_ENV || 'development',
            uptimeSeconds: Math.floor(process.uptime())
        });
    });

    app.get(`${prefix}/ready`, (req, res) => {
        const dbStatus = getDatabaseStatus();
        const redisStatus = getRedisStatus();
        const ready = isMongoConnected();

        res.status(ready ? 200 : 503).json({
            success: ready,
            status: ready ? 'ready' : 'unavailable',
            database: dbStatus,
            redis: redisStatus
        });
    });

    app.get(`${prefix}/status`, (req, res) => {
        const dbStatus = getDatabaseStatus();
        const redisStatus = getRedisStatus();
        const healthy = isMongoConnected();

        res.status(healthy ? 200 : 503).json({
            success: healthy,
            project: 'TaskFlow - Student Task Management System',
            server: 'Node.js & Express 5',
            apiVersion: 'v1',
            environment: process.env.NODE_ENV || 'development',
            uptimeSeconds: Math.floor(process.uptime()),
            database: dbStatus,
            redis: redisStatus
        });
    });

    app.use(`${prefix}/auth`, authRoutes);
    app.use(`${prefix}/tasks`, taskRoutes);
    app.use(`${prefix}/history`, historyRoutes);
    app.use(`${prefix}/analytics`, analyticsRoutes);
    app.use(`${prefix}/admin`, adminRoutes);
    app.use(`${prefix}/focus`, focusRoutes);
    app.use(`${prefix}/notifications`, notificationRoutes);
    app.use(`${prefix}/ai`, aiRoutes);
    app.use(`${prefix}/reports`, reportRoutes);
    app.use(`${prefix}/tips`, tipRoutes);
    app.use(`${prefix}/demos`, demoRoutes);
}

mountApiRoutes('/api/v1');
mountApiRoutes('/api');

// ===== API 404 & CENTRALIZED ERROR-HANDLING MIDDLEWARE =====
app.use('/api', notFoundHandler);
app.use(errorHandler);

// ===== SERVER INITIALIZATION (DB-GATED) =====
async function startServer() {
    try {
        await connectDB();
        await Promise.all([
            OtpChallenge.init(),
            ActivityLog.init(),
            FocusSession.init(),
            Notification.init(),
            StudyPlan.init()
        ]);

        // Redis is optional: degrades gracefully if unavailable
        await connectRedis();

        const httpServer = http.createServer(app);
        initSocket(httpServer);
        startDeadlineScheduler();

        const server = httpServer.listen(PORT, () => {
            console.log(`\n==================================================`);
            console.log(`🚀 TaskFlow Server listening on port ${PORT}`);
            console.log(`🗄️  Database: ${getDatabaseStatus().provider} (${getDatabaseStatus().databaseName})`);
            console.log(`⚡ Redis:    ${getRedisStatus().state}`);
            console.log(`📘 Swagger:  http://localhost:${PORT}/api-docs`);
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

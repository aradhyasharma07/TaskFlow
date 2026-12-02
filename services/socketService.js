// ==============================================================================
// Phase 6: Authenticated Socket.IO Real-Time Service
// File: services/socketService.js
//
// SECURITY:
//   - Authenticates every handshake using access JWT (tokenType === 'access').
//   - Rejects pending-OTP, legacy, expired, or invalid tokens.
//   - Verifies live account existence and isActive status from MongoDB.
//   - Joins ONLY server-assigned private room `user:<userId>`.
//   - Never trusts client-supplied room or user IDs.
// ==============================================================================

const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { isMongoConnected } = require('../config/db');

let ioInstance = null;

function getUserRoom(userId) {
    return `user:${String(userId)}`;
}

async function authenticateSocket(socket, next) {
    try {
        const secret = process.env.JWT_SECRET;
        if (!secret || typeof secret !== 'string' || secret.trim() === '') {
            return next(new Error('Authentication service is not configured.'));
        }

        const authToken = socket.handshake.auth && socket.handshake.auth.token;
        const headerAuth = socket.handshake.headers && socket.handshake.headers.authorization;
        let rawToken = null;

        if (typeof authToken === 'string' && authToken.trim()) {
            rawToken = authToken.trim().replace(/^Bearer\s+/i, '');
        } else if (typeof headerAuth === 'string' && headerAuth.startsWith('Bearer ')) {
            rawToken = headerAuth.slice(7).trim();
        }

        if (!rawToken) {
            return next(new Error('Authentication token required.'));
        }

        const decoded = jwt.verify(rawToken, secret);
        if (!decoded || decoded.tokenType !== 'access' || decoded.otpVerified !== true || !decoded.id) {
            return next(new Error('Invalid or unverified authorization token scope.'));
        }

        if (isMongoConnected()) {
            const dbUser = await User.findById(decoded.id).select('_id role isActive email name');
            if (!dbUser) {
                return next(new Error('Authenticated user account no longer exists.'));
            }
            if (dbUser.isActive === false) {
                return next(new Error('Account has been deactivated.'));
            }
            socket.user = {
                id: String(dbUser._id),
                role: dbUser.role,
                email: dbUser.email,
                name: dbUser.name
            };
        } else if (
            process.env.NODE_ENV === 'test' &&
            process.env.ALLOW_STATELESS_JWT_IN_UNIT_TEST === '1'
        ) {
            socket.user = {
                id: String(decoded.id),
                role: decoded.role || 'student',
                email: decoded.email || ''
            };
        } else {
            return next(new Error('Authentication service unavailable: database is disconnected.'));
        }

        next();
    } catch (err) {
        next(new Error(err.name === 'TokenExpiredError' ? 'Authorization token has expired.' : 'Invalid authorization token.'));
    }
}

function initSocket(httpServer) {
    ioInstance = new Server(httpServer, {
        cors: {
            origin: true,
            credentials: true
        }
    });

    ioInstance.use(authenticateSocket);

    ioInstance.on('connection', (socket) => {
        const privateRoom = getUserRoom(socket.user.id);
        socket.join(privateRoom);

        socket.emit('socket:ready', {
            connected: true,
            userId: socket.user.id
        });
    });

    return ioInstance;
}

function emitToUser(userId, event, payload) {
    if (!ioInstance || !userId) return;
    ioInstance.to(getUserRoom(userId)).emit(event, payload);
}

async function disconnectUserSockets(userId) {
    if (!ioInstance || !userId) return;
    const room = getUserRoom(userId);
    const sockets = await ioInstance.in(room).fetchSockets();
    for (const sock of sockets) {
        sock.disconnect(true);
    }
}

function closeSocket() {
    if (ioInstance) {
        ioInstance.close();
        ioInstance = null;
    }
}

module.exports = {
    initSocket,
    authenticateSocket,
    emitToUser,
    disconnectUserSockets,
    closeSocket,
    getUserRoom
};

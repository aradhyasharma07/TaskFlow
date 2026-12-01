// ==============================================================================
// Phase 2A: Centralized Error-Handling Middleware
// File: middleware/errorHandler.js
// ==============================================================================

function errorHandler(err, req, res, next) {
    let statusCode = err.statusCode || err.status || (res.statusCode >= 400 ? res.statusCode : 500);
    let message = err.message || 'An unexpected server error occurred';

    // Handle Mongoose duplicate key error (e.g., unique email race condition)
    if (err.code === 11000) {
        statusCode = 409;
        const field = Object.keys(err.keyPattern || {})[0] || 'resource';
        message = `A record with this ${field} already exists`;
    } else if (err.name === 'ValidationError') {
        statusCode = 400;
        const firstError = Object.values(err.errors || {})[0];
        message = firstError ? firstError.message : 'Validation failed';
    } else if (err.name === 'CastError') {
        statusCode = 400;
        message = 'Invalid identifier format';
    }

    if (statusCode >= 500) {
        console.error('❌ [Server Error]:', err.message || err);
    }

    res.status(statusCode).json({
        success: false,
        error: statusCode >= 500 && process.env.NODE_ENV === 'production'
            ? 'Internal server error'
            : message,
        ...(process.env.NODE_ENV === 'development' && statusCode >= 500 ? { stack: err.stack } : {})
    });
}

// 404 Route Not Found Middleware
function notFoundHandler(req, res, next) {
    const error = new Error(`Route Not Found - ${req.originalUrl}`);
    error.statusCode = 404;
    next(error);
}

module.exports = {
    errorHandler,
    notFoundHandler
};

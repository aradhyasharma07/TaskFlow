// ==============================================================================
// Phase 7: OpenAPI 3.0.3 Specification for Swagger UI (/api-docs)
// File: config/swagger.js
// ==============================================================================

const openApiSpec = {
    openapi: '3.0.3',
    info: {
        title: 'TaskFlow API',
        version: '2.0.0',
        description:
            'Student Task Management System API with MongoDB persistence, Google Sign-In, mandatory Email OTP, user-scoped tasks, Activity History, Analytics, Focus Zone, Real-Time Notifications, and Admin RBAC.'
    },
    servers: [
        { url: '/api/v1', description: 'Versioned API (v1)' },
        { url: '/api', description: 'Backward-compatible API alias' }
    ],
    components: {
        securitySchemes: {
            bearerAuth: {
                type: 'http',
                scheme: 'bearer',
                bearerFormat: 'JWT',
                description: 'Full-access JWT issued after successful email OTP verification.'
            }
        },
        schemas: {
            ErrorResponse: {
                type: 'object',
                properties: {
                    success: { type: 'boolean', example: false },
                    error: { type: 'string', example: 'Validation failed' },
                    code: { type: 'string', example: 'TOKEN_INVALID' }
                }
            },
            SafeUser: {
                type: 'object',
                properties: {
                    id: { type: 'string' },
                    name: { type: 'string' },
                    email: { type: 'string', format: 'email' },
                    role: { type: 'string', enum: ['student', 'admin'] },
                    isActive: { type: 'boolean' },
                    authProvider: { type: 'string', enum: ['local', 'google'] },
                    avatar: { type: 'string', nullable: true }
                }
            },
            Task: {
                type: 'object',
                properties: {
                    _id: { type: 'string' },
                    id: { type: 'number' },
                    title: { type: 'string' },
                    description: { type: 'string' },
                    priority: { type: 'string', enum: ['low', 'medium', 'high'] },
                    dueDate: { type: 'string', example: '2026-12-15' },
                    completed: { type: 'boolean' },
                    attachment: { type: 'string', nullable: true },
                    user: { type: 'string' },
                    createdAt: { type: 'string', format: 'date-time' }
                }
            }
        }
    },
    paths: {
        '/health': {
            get: {
                tags: ['Health'],
                summary: 'Liveness probe',
                responses: { 200: { description: 'Server process is alive' } }
            }
        },
        '/ready': {
            get: {
                tags: ['Health'],
                summary: 'Readiness probe (MongoDB + Redis)',
                responses: {
                    200: { description: 'Database ready' },
                    503: { description: 'Database unavailable' }
                }
            }
        },
        '/status': {
            get: {
                tags: ['Health'],
                summary: 'System health status (MongoDB & Redis)',
                responses: {
                    200: { description: 'Healthy' },
                    503: { description: 'Database disconnected' }
                }
            }
        },
        '/auth/register': {
            post: {
                tags: ['Auth'],
                summary: 'Register student account and send mandatory email OTP',
                requestBody: {
                    required: true,
                    content: {
                        'application/json': {
                            schema: {
                                type: 'object',
                                required: ['email', 'password'],
                                properties: {
                                    name: { type: 'string', example: 'Alex Morgan' },
                                    email: { type: 'string', format: 'email' },
                                    password: { type: 'string', minLength: 6 }
                                }
                            }
                        }
                    }
                },
                responses: {
                    201: { description: 'OTP challenge issued (no access JWT before OTP)' },
                    400: { description: 'Validation error' },
                    409: { description: 'Email already exists' },
                    429: { description: 'Rate limit or OTP quota exceeded' }
                }
            }
        },
        '/auth/login': {
            post: {
                tags: ['Auth'],
                summary: 'Verify credentials and send mandatory email OTP',
                requestBody: {
                    required: true,
                    content: {
                        'application/json': {
                            schema: {
                                type: 'object',
                                required: ['email', 'password'],
                                properties: {
                                    email: { type: 'string', format: 'email' },
                                    password: { type: 'string' }
                                }
                            }
                        }
                    }
                },
                responses: {
                    200: { description: 'OTP challenge issued' },
                    401: { description: 'Invalid credentials' },
                    403: { description: 'Account deactivated' },
                    429: { description: 'Rate limit exceeded' }
                }
            }
        },
        '/auth/google': {
            post: {
                tags: ['Auth'],
                summary: 'Verify Google ID token and send mandatory email OTP',
                requestBody: {
                    required: true,
                    content: {
                        'application/json': {
                            schema: {
                                type: 'object',
                                required: ['idToken'],
                                properties: { idToken: { type: 'string' } }
                            }
                        }
                    }
                },
                responses: {
                    200: { description: 'OTP challenge issued for existing Google user' },
                    201: { description: 'OTP challenge issued for new Google user' },
                    401: { description: 'Invalid Google ID token' },
                    409: { description: 'Account conflict with local email' }
                }
            }
        },
        '/auth/verify-otp': {
            post: {
                tags: ['Auth'],
                summary: 'Verify 6-digit email OTP and issue full-access JWT',
                requestBody: {
                    required: true,
                    content: {
                        'application/json': {
                            schema: {
                                type: 'object',
                                required: ['otpSessionToken', 'otp'],
                                properties: {
                                    otpSessionToken: { type: 'string' },
                                    otp: { type: 'string', pattern: '^\\d{6}$' }
                                }
                            }
                        }
                    }
                },
                responses: {
                    200: { description: 'Access JWT issued' },
                    401: { description: 'Invalid, expired, or consumed OTP' },
                    429: { description: 'Max attempts exceeded' }
                }
            }
        },
        '/auth/resend-otp': {
            post: {
                tags: ['Auth'],
                summary: 'Resend email OTP (respects 60s cooldown)',
                requestBody: {
                    required: true,
                    content: {
                        'application/json': {
                            schema: {
                                type: 'object',
                                required: ['otpSessionToken'],
                                properties: { otpSessionToken: { type: 'string' } }
                            }
                        }
                    }
                },
                responses: {
                    200: { description: 'New OTP sent' },
                    429: { description: 'Cooldown active or resend limit exceeded' }
                }
            }
        },
        '/auth/me': {
            get: {
                tags: ['Auth'],
                summary: 'Get authenticated user profile',
                security: [{ bearerAuth: [] }],
                responses: {
                    200: { description: 'User profile returned' },
                    401: { description: 'Unauthorized' }
                }
            }
        },
        '/tasks': {
            get: {
                tags: ['Tasks'],
                summary: 'List tasks owned by the authenticated user',
                security: [{ bearerAuth: [] }],
                parameters: [
                    { name: 'search', in: 'query', schema: { type: 'string' } },
                    { name: 'status', in: 'query', schema: { type: 'string', enum: ['all', 'pending', 'completed'] } },
                    { name: 'priority', in: 'query', schema: { type: 'string', enum: ['all', 'low', 'medium', 'high'] } },
                    { name: 'sort', in: 'query', schema: { type: 'string', enum: ['newest', 'oldest', 'priority', 'alphabetical'] } },
                    { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1 } },
                    { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100 } }
                ],
                responses: {
                    200: { description: 'Task list or paginated response' },
                    401: { description: 'Unauthorized' }
                }
            },
            post: {
                tags: ['Tasks'],
                summary: 'Create a task owned by the authenticated user',
                security: [{ bearerAuth: [] }],
                requestBody: {
                    required: true,
                    content: {
                        'application/json': {
                            schema: {
                                type: 'object',
                                required: ['title'],
                                properties: {
                                    title: { type: 'string' },
                                    description: { type: 'string' },
                                    priority: { type: 'string', enum: ['low', 'medium', 'high'] },
                                    dueDate: { type: 'string', example: '2026-12-20' }
                                }
                            }
                        }
                    }
                },
                responses: {
                    201: { description: 'Task created' },
                    400: { description: 'Validation error' }
                }
            }
        },
        '/tasks/stats': {
            get: {
                tags: ['Tasks'],
                summary: 'Get user-specific task statistics (Redis-cached)',
                security: [{ bearerAuth: [] }],
                responses: { 200: { description: 'Task statistics' } }
            }
        },
        '/tasks/{id}': {
            get: {
                tags: ['Tasks'],
                summary: 'Get single owned task',
                security: [{ bearerAuth: [] }],
                parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
                responses: { 200: { description: 'Task found' }, 404: { description: 'Not found' } }
            },
            put: {
                tags: ['Tasks'],
                summary: 'Update owned task',
                security: [{ bearerAuth: [] }],
                parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
                responses: { 200: { description: 'Task updated' }, 404: { description: 'Not found' } }
            },
            delete: {
                tags: ['Tasks'],
                summary: 'Delete owned task',
                security: [{ bearerAuth: [] }],
                parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
                responses: { 200: { description: 'Task deleted' }, 404: { description: 'Not found' } }
            }
        },
        '/tasks/{id}/upload': {
            post: {
                tags: ['Tasks'],
                summary: 'Upload attachment to owned task',
                security: [{ bearerAuth: [] }],
                parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
                responses: { 200: { description: 'Uploaded' }, 404: { description: 'Task not found' } }
            }
        },
        '/tasks/{id}/attachment': {
            get: {
                tags: ['Tasks'],
                summary: 'Download/view attachment for owned task',
                security: [{ bearerAuth: [] }],
                parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
                responses: { 200: { description: 'File stream' }, 404: { description: 'Not found' } }
            }
        },
        '/history': {
            get: {
                tags: ['History'],
                summary: 'Paginated user-scoped activity timeline',
                security: [{ bearerAuth: [] }],
                parameters: [
                    { name: 'page', in: 'query', schema: { type: 'integer' } },
                    { name: 'limit', in: 'query', schema: { type: 'integer' } },
                    { name: 'action', in: 'query', schema: { type: 'string' } },
                    { name: 'startDate', in: 'query', schema: { type: 'string' } },
                    { name: 'endDate', in: 'query', schema: { type: 'string' } }
                ],
                responses: { 200: { description: 'Paginated activity items' } }
            }
        },
        '/analytics': {
            get: {
                tags: ['Analytics'],
                summary: 'User-scoped productivity analytics (Redis-cached)',
                security: [{ bearerAuth: [] }],
                parameters: [
                    { name: 'range', in: 'query', schema: { type: 'string', enum: ['7d', '30d', '90d', 'all', 'custom'] } },
                    { name: 'today', in: 'query', schema: { type: 'string' } }
                ],
                responses: { 200: { description: 'Analytics summary, priorities, and trends' } }
            }
        },
        '/focus/sessions': {
            get: {
                tags: ['Focus'],
                summary: 'List recent focus sessions',
                security: [{ bearerAuth: [] }],
                responses: { 200: { description: 'Session list' } }
            },
            post: {
                tags: ['Focus'],
                summary: 'Record completed Pomodoro focus/break session',
                security: [{ bearerAuth: [] }],
                responses: { 201: { description: 'Recorded' }, 409: { description: 'Duplicate clientSessionKey' } }
            }
        },
        '/focus/stats': {
            get: {
                tags: ['Focus'],
                summary: 'Get today, weekly, and total focus stats (Redis-cached)',
                security: [{ bearerAuth: [] }],
                responses: { 200: { description: 'Focus stats' } }
            }
        },
        '/notifications': {
            get: {
                tags: ['Notifications'],
                summary: 'List paginated notifications and unread count',
                security: [{ bearerAuth: [] }],
                responses: { 200: { description: 'Notifications list' } }
            }
        },
        '/notifications/unread-count': {
            get: {
                tags: ['Notifications'],
                summary: 'Get unread notification count',
                security: [{ bearerAuth: [] }],
                responses: { 200: { description: 'Unread count' } }
            }
        },
        '/notifications/read-all': {
            patch: {
                tags: ['Notifications'],
                summary: 'Mark all notifications as read',
                security: [{ bearerAuth: [] }],
                responses: { 200: { description: 'All marked read' } }
            }
        },
        '/notifications/{id}/read': {
            patch: {
                tags: ['Notifications'],
                summary: 'Mark notification as read',
                security: [{ bearerAuth: [] }],
                parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
                responses: { 200: { description: 'Marked read' }, 404: { description: 'Not found' } }
            }
        },
        '/notifications/{id}': {
            delete: {
                tags: ['Notifications'],
                summary: 'Delete notification',
                security: [{ bearerAuth: [] }],
                parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
                responses: { 200: { description: 'Deleted' }, 404: { description: 'Not found' } }
            }
        },
        '/admin/stats': {
            get: {
                tags: ['Admin'],
                summary: 'Administrator user statistics (admin role required)',
                security: [{ bearerAuth: [] }],
                responses: { 200: { description: 'User stats' }, 403: { description: 'Admin role required' } }
            }
        },
        '/admin/users': {
            get: {
                tags: ['Admin'],
                summary: 'Paginated, searchable user directory (admin role required)',
                security: [{ bearerAuth: [] }],
                responses: { 200: { description: 'Users list' }, 403: { description: 'Admin role required' } }
            },
            post: {
                tags: ['Admin'],
                summary: 'Create student account (admin role required)',
                security: [{ bearerAuth: [] }],
                responses: { 201: { description: 'Student created' }, 409: { description: 'Email exists' } }
            }
        },
        '/admin/users/{id}': {
            get: {
                tags: ['Admin'],
                summary: 'Get user details',
                security: [{ bearerAuth: [] }],
                parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
                responses: { 200: { description: 'User details' }, 404: { description: 'Not found' } }
            },
            put: {
                tags: ['Admin'],
                summary: 'Update user name, role, or active status',
                security: [{ bearerAuth: [] }],
                parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
                responses: { 200: { description: 'Updated' }, 400: { description: 'Self/last-admin guard' } }
            },
            delete: {
                tags: ['Admin'],
                summary: 'Delete user and cascade owned tasks/attachments/logs',
                security: [{ bearerAuth: [] }],
                parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
                responses: { 200: { description: 'Deleted' }, 400: { description: 'Self/last-admin guard' } }
            }
        },
        '/ai/generate-plan': {
            post: {
                tags: ['AI Planner'],
                summary: 'Generate and persist personalized AI study plan',
                security: [{ bearerAuth: [] }],
                requestBody: {
                    required: true,
                    content: {
                        'application/json': {
                            schema: {
                                type: 'object',
                                properties: {
                                    availableMinutes: { type: 'integer', minimum: 10, maximum: 720, example: 120 },
                                    preferredBlockMinutes: { type: 'integer', minimum: 10, maximum: 120, example: 25 },
                                    breakMinutes: { type: 'integer', minimum: 0, maximum: 30, example: 5 }
                                }
                            }
                        }
                    }
                },
                responses: {
                    201: { description: 'Study plan generated and saved' },
                    400: { description: 'Validation error' },
                    503: { description: 'AI service unavailable' }
                }
            }
        },
        '/ai/history': {
            get: {
                tags: ['AI Planner'],
                summary: 'Get paginated AI study plan history',
                security: [{ bearerAuth: [] }],
                responses: { 200: { description: 'Paginated study plans' } }
            }
        },
        '/ai/model-info': {
            get: {
                tags: ['AI Planner'],
                summary: 'Get AI planner model version and heuristic/ML mode requirements',
                security: [{ bearerAuth: [] }],
                responses: { 200: { description: 'Model metadata' }, 503: { description: 'AI service unavailable' } }
            }
        },
        '/reports/summary': {
            get: {
                tags: ['Reports'],
                summary: 'Get filtered task statistics and preview records for the authenticated user',
                security: [{ bearerAuth: [] }],
                parameters: [
                    { name: 'status', in: 'query', schema: { type: 'string', enum: ['all', 'completed', 'pending', 'overdue'] } },
                    { name: 'priority', in: 'query', schema: { type: 'string', enum: ['all', 'high', 'medium', 'low'] } },
                    { name: 'from', in: 'query', schema: { type: 'string', example: '2026-12-01' } },
                    { name: 'to', in: 'query', schema: { type: 'string', example: '2026-12-31' } }
                ],
                responses: {
                    200: { description: 'Filtered report summary and task list' },
                    400: { description: 'Invalid filter parameter' },
                    401: { description: 'Unauthorized or pending OTP' }
                }
            }
        },
        '/reports/export/csv': {
            get: {
                tags: ['Reports'],
                summary: 'Download filtered tasks as a formula-safe UTF-8 CSV attachment',
                security: [{ bearerAuth: [] }],
                parameters: [
                    { name: 'status', in: 'query', schema: { type: 'string', enum: ['all', 'completed', 'pending', 'overdue'] } },
                    { name: 'priority', in: 'query', schema: { type: 'string', enum: ['all', 'high', 'medium', 'low'] } },
                    { name: 'from', in: 'query', schema: { type: 'string' } },
                    { name: 'to', in: 'query', schema: { type: 'string' } }
                ],
                responses: {
                    200: { description: 'CSV file attachment' },
                    400: { description: 'Invalid filter parameter' },
                    429: { description: 'Export rate limit exceeded' }
                }
            }
        },
        '/reports/export/pdf': {
            get: {
                tags: ['Reports'],
                summary: 'Download filtered tasks and statistics as a paginated PDF report',
                security: [{ bearerAuth: [] }],
                parameters: [
                    { name: 'status', in: 'query', schema: { type: 'string', enum: ['all', 'completed', 'pending', 'overdue'] } },
                    { name: 'priority', in: 'query', schema: { type: 'string', enum: ['all', 'high', 'medium', 'low'] } },
                    { name: 'from', in: 'query', schema: { type: 'string' } },
                    { name: 'to', in: 'query', schema: { type: 'string' } }
                ],
                responses: {
                    200: { description: 'PDF file attachment' },
                    400: { description: 'Invalid filter parameter' },
                    429: { description: 'Export rate limit exceeded' }
                }
            }
        }
    }
};

module.exports = { openApiSpec };

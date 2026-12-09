const { validateTaskInput } = require('../middleware/validate');

/**
 * Create isolated Express-compatible mock req, res, and next objects.
 */
function createMockHttpContext(body = {}) {
    const req = { body: { ...body } };
    const res = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn().mockReturnThis()
    };
    const next = jest.fn();
    return { req, res, next };
}

describe('Resource 3: Task Management Input Validation (validateTaskInput)', () => {
    test('TASK01 — Valid task input: accepts valid task details and calls next()', () => {
        const { req, res, next } = createMockHttpContext({
            title: 'Complete Unit Testing Report',
            description: 'Document Jest assessment test cases',
            priority: 'high'
        });

        validateTaskInput(req, res, next);

        expect(next).toHaveBeenCalledTimes(1);
        expect(res.status).not.toHaveBeenCalled();
        expect(res.json).not.toHaveBeenCalled();
        expect(req.body.title).toBe('Complete Unit Testing Report');
        expect(req.body.description).toBe('Document Jest assessment test cases');
        expect(req.body.priority).toBe('high');
    });

    test('TASK02 — Missing task title: returns HTTP 400 and does not call next()', () => {
        const { req, res, next } = createMockHttpContext({
            description: 'Task without a title',
            priority: 'medium'
        });

        validateTaskInput(req, res, next);

        expect(next).not.toHaveBeenCalled();
        expect(res.status).toHaveBeenCalledWith(400);
        expect(res.json).toHaveBeenCalledWith({
            success: false,
            error: 'Task title is required and cannot be empty'
        });
    });

    test('TASK03 — Invalid task priority: returns HTTP 400 and does not call next()', () => {
        const { req, res, next } = createMockHttpContext({
            title: 'Prepare Project Presentation',
            priority: 'urgent'
        });

        validateTaskInput(req, res, next);

        expect(next).not.toHaveBeenCalled();
        expect(res.status).toHaveBeenCalledWith(400);
        expect(res.json).toHaveBeenCalledWith({
            success: false,
            error: "Invalid priority level. Allowed values: 'low', 'medium', 'high'"
        });
    });

    test('TASK04 — Invalid task title length: returns HTTP 400 and does not call next()', () => {
        const { req, res, next } = createMockHttpContext({
            title: 'A',
            priority: 'low'
        });

        validateTaskInput(req, res, next);

        expect(next).not.toHaveBeenCalled();
        expect(res.status).toHaveBeenCalledWith(400);
        expect(res.json).toHaveBeenCalledWith({
            success: false,
            error: 'Task title must be at least 2 characters long'
        });
    });

    test('TASK05 — Task input normalization: trims title and description and lowercases priority', () => {
        const { req, res, next } = createMockHttpContext({
            title: '  Review Express Middleware  ',
            description: '  Verify validation rules and error responses  ',
            priority: 'HIGH'
        });

        validateTaskInput(req, res, next);

        expect(next).toHaveBeenCalledTimes(1);
        expect(res.status).not.toHaveBeenCalled();
        expect(res.json).not.toHaveBeenCalled();
        expect(req.body.title).toBe('Review Express Middleware');
        expect(req.body.description).toBe('Verify validation rules and error responses');
        expect(req.body.priority).toBe('high');
    });
});

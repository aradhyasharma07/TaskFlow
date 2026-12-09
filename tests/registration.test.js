const { validateRegisterInput } = require('../middleware/validate');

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

describe('Resource 1: Registration Input Validation (validateRegisterInput)', () => {
    test('REG01 — Valid registration details: accepts valid input and calls next()', () => {
        const { req, res, next } = createMockHttpContext({
            name: '  Test Student  ',
            email: '  Student.Example@TestDomain.ORG  ',
            password: 'SyntheticPassword123!'
        });

        validateRegisterInput(req, res, next);

        expect(next).toHaveBeenCalledTimes(1);
        expect(res.status).not.toHaveBeenCalled();
        expect(res.json).not.toHaveBeenCalled();
        expect(req.body.name).toBe('Test Student');
        expect(req.body.email).toBe('student.example@testdomain.org');
        expect(req.body.password).toBe('SyntheticPassword123!');
    });

    test('REG02 — Invalid email address: returns HTTP 400 and does not call next()', () => {
        const { req, res, next } = createMockHttpContext({
            name: 'Test Student',
            email: 'invalid-email-format',
            password: 'SyntheticPassword123!'
        });

        validateRegisterInput(req, res, next);

        expect(next).not.toHaveBeenCalled();
        expect(res.status).toHaveBeenCalledWith(400);
        expect(res.json).toHaveBeenCalledWith({
            success: false,
            error: 'A valid email address is required'
        });
    });

    test('REG03 — Missing password: returns HTTP 400 and does not call next()', () => {
        const { req, res, next } = createMockHttpContext({
            name: 'Test Student',
            email: 'student@example.test'
        });

        validateRegisterInput(req, res, next);

        expect(next).not.toHaveBeenCalled();
        expect(res.status).toHaveBeenCalledWith(400);
        expect(res.json).toHaveBeenCalledWith({
            success: false,
            error: 'Password must be at least 6 characters long'
        });
    });

    test('REG04 — Password shorter than six characters: returns HTTP 400 and does not call next()', () => {
        const { req, res, next } = createMockHttpContext({
            name: 'Test Student',
            email: 'student@example.test',
            password: '12345'
        });

        validateRegisterInput(req, res, next);

        expect(next).not.toHaveBeenCalled();
        expect(res.status).toHaveBeenCalledWith(400);
        expect(res.json).toHaveBeenCalledWith({
            success: false,
            error: 'Password must be at least 6 characters long'
        });
    });

    test('REG05 — Invalid name length: returns HTTP 400 and does not call next()', () => {
        const { req, res, next } = createMockHttpContext({
            name: 'A',
            email: 'student@example.test',
            password: 'SyntheticPassword123!'
        });

        validateRegisterInput(req, res, next);

        expect(next).not.toHaveBeenCalled();
        expect(res.status).toHaveBeenCalledWith(400);
        expect(res.json).toHaveBeenCalledWith({
            success: false,
            error: 'Name must be between 2 and 80 characters long'
        });
    });
});

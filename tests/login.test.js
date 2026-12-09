const { validateLoginInput } = require('../middleware/validate');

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

/**
 * Note: validateLoginInput verifies request payload structure and normalization only.
 * Passing input validation does NOT establish that credentials are correct or that
 * the user has completed authentication or OTP verification.
 */
describe('Resource 2: Login Input Validation (validateLoginInput)', () => {
    test('LOG01 — Valid login input: accepts valid payload and calls next()', () => {
        const { req, res, next } = createMockHttpContext({
            email: 'student@example.test',
            password: 'SyntheticPassword123!'
        });

        validateLoginInput(req, res, next);

        expect(next).toHaveBeenCalledTimes(1);
        expect(res.status).not.toHaveBeenCalled();
        expect(res.json).not.toHaveBeenCalled();
        expect(req.body.email).toBe('student@example.test');
        expect(req.body.password).toBe('SyntheticPassword123!');
    });

    test('LOG02 — Missing email address: returns HTTP 400 and does not call next()', () => {
        const { req, res, next } = createMockHttpContext({
            password: 'SyntheticPassword123!'
        });

        validateLoginInput(req, res, next);

        expect(next).not.toHaveBeenCalled();
        expect(res.status).toHaveBeenCalledWith(400);
        expect(res.json).toHaveBeenCalledWith({
            success: false,
            error: 'A valid email address is required'
        });
    });

    test('LOG03 — Invalid email format: returns HTTP 400 and does not call next()', () => {
        const { req, res, next } = createMockHttpContext({
            email: 'not-an-email',
            password: 'SyntheticPassword123!'
        });

        validateLoginInput(req, res, next);

        expect(next).not.toHaveBeenCalled();
        expect(res.status).toHaveBeenCalledWith(400);
        expect(res.json).toHaveBeenCalledWith({
            success: false,
            error: 'A valid email address is required'
        });
    });

    test('LOG04 — Missing password: returns HTTP 400 and does not call next()', () => {
        const { req, res, next } = createMockHttpContext({
            email: 'student@example.test'
        });

        validateLoginInput(req, res, next);

        expect(next).not.toHaveBeenCalled();
        expect(res.status).toHaveBeenCalledWith(400);
        expect(res.json).toHaveBeenCalledWith({
            success: false,
            error: 'Password is required'
        });
    });

    test('LOG05 — Email normalization: trims whitespace and lowercases email before calling next()', () => {
        const { req, res, next } = createMockHttpContext({
            email: '  STUDENT.LOGIN@EXAMPLE.TEST  ',
            password: 'SyntheticPassword123!'
        });

        validateLoginInput(req, res, next);

        expect(next).toHaveBeenCalledTimes(1);
        expect(res.status).not.toHaveBeenCalled();
        expect(res.json).not.toHaveBeenCalled();
        expect(req.body.email).toBe('student.login@example.test');
        expect(req.body.password).toBe('SyntheticPassword123!');
    });
});

const {
    validateRegisterInput,
    validateLoginInput,
    validateOtpVerifyInput
} = require('../middleware/validate');

/**
 * Create isolated Express-compatible mock req, res, and next objects for each test.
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

describe('Authentication Validation Middleware (middleware/validate.js)', () => {
    describe('validateRegisterInput', () => {
        test('TC01: Valid registration input should call next() and normalize the email and name', () => {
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
        });

        test('TC02: Invalid registration email should return HTTP 400', () => {
            const { req, res, next } = createMockHttpContext({
                name: 'Test Student',
                email: 'not-a-valid-email',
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

        test('TC03: Missing registration password should return HTTP 400', () => {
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

        test('TC04: Registration password shorter than six characters should return HTTP 400', () => {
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

        test('TC05: Invalid registration name length should return HTTP 400', () => {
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

    describe('validateLoginInput', () => {
        test('TC06: Valid login input should call next() and normalize the email', () => {
            const { req, res, next } = createMockHttpContext({
                email: '  LOGIN.USER@EXAMPLE.TEST ',
                password: 'SyntheticPassword123!'
            });

            validateLoginInput(req, res, next);

            expect(next).toHaveBeenCalledTimes(1);
            expect(res.status).not.toHaveBeenCalled();
            expect(res.json).not.toHaveBeenCalled();
            expect(req.body.email).toBe('login.user@example.test');
        });

        test('TC07: Missing login email should return HTTP 400', () => {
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

        test('TC08: Missing login password should return HTTP 400', () => {
            const { req, res, next } = createMockHttpContext({
                email: 'login.user@example.test'
            });

            validateLoginInput(req, res, next);

            expect(next).not.toHaveBeenCalled();
            expect(res.status).toHaveBeenCalledWith(400);
            expect(res.json).toHaveBeenCalledWith({
                success: false,
                error: 'Password is required'
            });
        });
    });

    describe('validateOtpVerifyInput (input-format validation only, not cryptographic/DB OTP verification)', () => {
        test('TC09: A valid OTP session token format and six-digit OTP input should call next()', () => {
            const { req, res, next } = createMockHttpContext({
                otpSessionToken: '  synthetic_otp_session_token_1234567890  ',
                otp: ' 042819 '
            });

            validateOtpVerifyInput(req, res, next);

            expect(next).toHaveBeenCalledTimes(1);
            expect(res.status).not.toHaveBeenCalled();
            expect(res.json).not.toHaveBeenCalled();
            expect(req.body.otpSessionToken).toBe('synthetic_otp_session_token_1234567890');
            expect(req.body.otp).toBe('042819');
        });

        test('TC10: Invalid OTP input format should return HTTP 400', () => {
            const { req, res, next } = createMockHttpContext({
                otpSessionToken: 'synthetic_otp_session_token_1234567890',
                otp: '12AB56'
            });

            validateOtpVerifyInput(req, res, next);

            expect(next).not.toHaveBeenCalled();
            expect(res.status).toHaveBeenCalledWith(400);
            expect(res.json).toHaveBeenCalledWith({
                success: false,
                error: 'Verification code must be a 6-digit number'
            });
        });
    });
});

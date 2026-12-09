# Jest Unit Testing Report — Authentication Validation Middleware

## Overview

- **Project:** TaskFlow — Student Task Management & Productivity Platform
- **Test Framework:** Jest (`^30.5.2`, `devDependencies`)
- **Runtime:** Node.js `v26.4.0` (CommonJS)
- **Tested Module:** [`middleware/validate.js`](../middleware/validate.js)
- **Test Suite:** [`tests/authValidation.test.js`](../tests/authValidation.test.js)
- **Exported Functions Tested:**
  - `validateRegisterInput`
  - `validateLoginInput`
  - `validateOtpVerifyInput`

All tests run completely offline using Jest mock objects (`req`, `res`, `next`) and synthetic test fixtures. No live MongoDB, Redis, Google OAuth, or email services are invoked.

---

## Jest Configuration & Scripts

Configured in [`package.json`](../package.json):

```json
"scripts": {
  "test": "jest --runInBand",
  "test:watch": "jest --watch",
  "test:coverage": "jest --coverage --runInBand"
}
```

Jest discovery is scoped to `**/tests/**/*.test.js` with `testEnvironment: "node"` and `testPathIgnorePatterns` excluding `/node_modules/`, `/frontend/`, and `/scripts/` so existing repository verification scripts remain unaffected.

---

## Test Cases (TC01–TC10)

| ID | Middleware Function | Scenario | Expected Result | Status |
| --- | --- | --- | --- | --- |
| **TC01** | `validateRegisterInput` | Valid name, email, and password | Calls `next()`, trims `name`, trims and lowercases `email` | Passed |
| **TC02** | `validateRegisterInput` | Invalid registration email | Returns HTTP `400` with `{ success: false, error: 'A valid email address is required' }`; does not call `next()` | Passed |
| **TC03** | `validateRegisterInput` | Missing registration password | Returns HTTP `400` with `{ success: false, error: 'Password must be at least 6 characters long' }`; does not call `next()` | Passed |
| **TC04** | `validateRegisterInput` | Password shorter than 6 characters (`"12345"`) | Returns HTTP `400` with `{ success: false, error: 'Password must be at least 6 characters long' }`; does not call `next()` | Passed |
| **TC05** | `validateRegisterInput` | Name shorter than 2 characters (`"A"`) | Returns HTTP `400` with `{ success: false, error: 'Name must be between 2 and 80 characters long' }`; does not call `next()` | Passed |
| **TC06** | `validateLoginInput` | Valid login email and password | Calls `next()`, trims and lowercases `email` | Passed |
| **TC07** | `validateLoginInput` | Missing login email | Returns HTTP `400` with `{ success: false, error: 'A valid email address is required' }`; does not call `next()` | Passed |
| **TC08** | `validateLoginInput` | Missing login password | Returns HTTP `400` with `{ success: false, error: 'Password is required' }`; does not call `next()` | Passed |
| **TC09** | `validateOtpVerifyInput` | Valid `otpSessionToken` format (length >= 20) and 6-digit OTP | Calls `next()`, trims `otpSessionToken` and `otp` | Passed |
| **TC10** | `validateOtpVerifyInput` | Non-numeric 6-character OTP (`"12AB56"`) | Returns HTTP `400` with `{ success: false, error: 'Verification code must be a 6-digit number' }`; does not call `next()` | Passed |

> **Scope Note (Input-Format Validation vs. OTP Verification):**
> `validateOtpVerifyInput` strictly validates request payload structure (`otpSessionToken` string length and 6-digit numeric `otp` format). Actual cryptographic OTP hash comparison, expiry checks, and attempt limits are executed downstream in the authentication controller/service.

---

## Execution Results

### `npm test`

- **Result:** `PASS tests/authValidation.test.js`
- **Test Suites:** `1 passed, 1 total`
- **Tests:** `10 passed, 10 total`
- **Snapshots:** `0 total`
- **Execution Time:** `2.11 s`

### `npm run test:coverage`

- **Result:** `PASS tests/authValidation.test.js` (`10 passed, 10 total`, `1.709 s`)
- **Coverage (`middleware/validate.js`):**
  - **Statements:** `51.66%`
  - **Branches:** `49.38%`
  - **Functions:** `50%`
  - **Lines:** `51.66%`
  - **Uncovered Line #s:** `10-41, 73, 104-122, 129, 136, 156-166` (corresponding to `validateTaskInput`, max password length guard, `validateGoogleAuthInput`, missing `otpSessionToken`/`otp` branches, and `validateOtpResendInput`, which are outside the TC01–TC10 scope).

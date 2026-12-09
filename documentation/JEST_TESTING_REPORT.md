# Jest Unit Testing Report — Resource-Wise Assessment & Regression Suites

## 1. Testing Objective

Verify TaskFlow's Express request-validation middleware ([`middleware/validate.js`](../middleware/validate.js)) across three independent backend resources (**Registration**, **Login**, and **Task Management**) using isolated, deterministic Jest unit tests. Every test case is independently executable by unique ID from the VS Code PowerShell terminal without starting the server or connecting to external services.

---

## 2. Jest Framework Overview

- **Test Framework:** Jest `^30.5.2` (installed in `devDependencies`)
- **Runtime:** Node.js `v26.4.0` (CommonJS)
- **Test Environment:** `node`
- **Mocking Strategy:** Isolated Express `req`, `res` (`jest.fn().mockReturnThis()`), and `next` (`jest.fn()`) mocks with synthetic test fixtures.
- **Discovery Configuration (`package.json`):**
  - Default `testMatch` targets the three assessment suites:
    - `**/tests/registration.test.js`
    - `**/tests/login.test.js`
    - `**/tests/taskManagement.test.js`
  - `testPathIgnorePatterns` excludes `/node_modules/`, `/frontend/`, and `/scripts/`.
  - `collectCoverageFrom` targets `middleware/validate.js`.
  - The existing 10-case regression suite ([`tests/authValidation.test.js`](../tests/authValidation.test.js)) is excluded from the default 15-test assessment run and executed via `npm run test:regression` or `npm run test:all`.

---

## 3. Selected Resources & Folder Structure

```text
tests/
├── registration.test.js      # Resource 1: Registration (REG01–REG05)
├── login.test.js             # Resource 2: Login (LOG01–LOG05)
├── taskManagement.test.js    # Resource 3: Task Management (TASK01–TASK05)
└── authValidation.test.js    # Regression Suite: Auth & OTP Format Validation (TC01–TC10)
```

| Resource | Middleware Function | Test File | Test Count |
| --- | --- | --- | ---: |
| **Resource 1 — Registration** | `validateRegisterInput` | `tests/registration.test.js` | 5 |
| **Resource 2 — Login** | `validateLoginInput` | `tests/login.test.js` | 5 |
| **Resource 3 — Task Management** | `validateTaskInput` | `tests/taskManagement.test.js` | 5 |
| **Total Assessment Suite** | `middleware/validate.js` | 3 assessment suites | **15** |

---

## 4. Assessment Test Cases (15 Cases)

### Resource 1 — Registration (`tests/registration.test.js`)

| ID | Description | Synthetic Input | Expected Result | Actual Result | Status |
| --- | --- | --- | --- | --- | --- |
| **REG01** | Valid registration details | `{ name: "  Test Student  ", email: "  Student.Example@TestDomain.ORG  ", password: "SyntheticPassword123!" }` | Calls `next()` once; trims `name`, trims and lowercases `email`; no HTTP error | `next()` called once; `name` trimmed and `email` normalized | Passed |
| **REG02** | Invalid email address | `{ name: "Test Student", email: "invalid-email-format", password: "SyntheticPassword123!" }` | HTTP `400`, `{ success: false, error: "A valid email address is required" }`, `next()` not called | Returned HTTP `400` with exact JSON; `next()` not called | Passed |
| **REG03** | Missing password | `{ name: "Test Student", email: "student@example.test" }` | HTTP `400`, `{ success: false, error: "Password must be at least 6 characters long" }`, `next()` not called | Returned HTTP `400` with exact JSON; `next()` not called | Passed |
| **REG04** | Password shorter than six characters | `{ name: "Test Student", email: "student@example.test", password: "12345" }` | HTTP `400`, `{ success: false, error: "Password must be at least 6 characters long" }`, `next()` not called | Returned HTTP `400` with exact JSON; `next()` not called | Passed |
| **REG05** | Invalid name length | `{ name: "A", email: "student@example.test", password: "SyntheticPassword123!" }` | HTTP `400`, `{ success: false, error: "Name must be between 2 and 80 characters long" }`, `next()` not called | Returned HTTP `400` with exact JSON; `next()` not called | Passed |

### Resource 2 — Login (`tests/login.test.js`)

> **Validation Scope Note:** `validateLoginInput` verifies request payload presence, email format, and normalization only. Passing input validation does **not** establish that credentials are correct or that the user has successfully authenticated.

| ID | Description | Synthetic Input | Expected Result | Actual Result | Status |
| --- | --- | --- | --- | --- | --- |
| **LOG01** | Valid login input | `{ email: "student@example.test", password: "SyntheticPassword123!" }` | Calls `next()` once; no HTTP error | `next()` called once; no HTTP error | Passed |
| **LOG02** | Missing email address | `{ password: "SyntheticPassword123!" }` | HTTP `400`, `{ success: false, error: "A valid email address is required" }`, `next()` not called | Returned HTTP `400` with exact JSON; `next()` not called | Passed |
| **LOG03** | Invalid email format | `{ email: "not-an-email", password: "SyntheticPassword123!" }` | HTTP `400`, `{ success: false, error: "A valid email address is required" }`, `next()` not called | Returned HTTP `400` with exact JSON; `next()` not called | Passed |
| **LOG04** | Missing password | `{ email: "student@example.test" }` | HTTP `400`, `{ success: false, error: "Password is required" }`, `next()` not called | Returned HTTP `400` with exact JSON; `next()` not called | Passed |
| **LOG05** | Email normalization | `{ email: "  STUDENT.LOGIN@EXAMPLE.TEST  ", password: "SyntheticPassword123!" }` | Trims whitespace and lowercases `req.body.email` to `"student.login@example.test"` before calling `next()` | Email normalized and `next()` called once | Passed |

### Resource 3 — Task Management (`tests/taskManagement.test.js`)

| ID | Description | Synthetic Input | Expected Result | Actual Result | Status |
| --- | --- | --- | --- | --- | --- |
| **TASK01** | Valid task input | `{ title: "Complete Unit Testing Report", description: "Document Jest assessment test cases", priority: "high" }` | Calls `next()` once; no HTTP error | `next()` called once; no HTTP error | Passed |
| **TASK02** | Missing task title | `{ description: "Task without a title", priority: "medium" }` | HTTP `400`, `{ success: false, error: "Task title is required and cannot be empty" }`, `next()` not called | Returned HTTP `400` with exact JSON; `next()` not called | Passed |
| **TASK03** | Invalid task priority | `{ title: "Prepare Project Presentation", priority: "urgent" }` | HTTP `400`, `{ success: false, error: "Invalid priority level. Allowed values: 'low', 'medium', 'high'" }`, `next()` not called | Returned HTTP `400` with exact JSON; `next()` not called | Passed |
| **TASK04** | Invalid task title length | `{ title: "A", priority: "low" }` | HTTP `400`, `{ success: false, error: "Task title must be at least 2 characters long" }`, `next()` not called | Returned HTTP `400` with exact JSON; `next()` not called | Passed |
| **TASK05** | Task input normalization | `{ title: "  Review Express Middleware  ", description: "  Verify validation rules and error responses  ", priority: "HIGH" }` | Trims `title` and `description`, converts `priority` to `"high"`, calls `next()` once | All fields normalized and `next()` called once | Passed |

---

## 5. Execution Commands

### Combined Assessment Execution (15 Tests)

```powershell
npm test
```

### Resource-Wise Execution (5 Tests Each)

```powershell
npm run test:registration
npm run test:login
npm run test:tasks
```

### Individual Test Execution

```powershell
npm test -- -t "REG01"
npm test -- -t "LOG02"
npm test -- -t "TASK03"
```

### Coverage, Watch, Regression & Full Suite

```powershell
npm run test:coverage      # Assessment suite coverage (15 tests)
npm run test:watch         # Interactive watch mode for assessment suite
npm run test:regression    # Existing 10-case auth/OTP regression suite (TC01–TC10)
npm run test:all           # Combined assessment (15) + regression (10) = 25 tests
```

---

## 6. Live Assessment Demonstration Using VS Code

During live evaluation, any team member can run either a full resource suite or any single test case directly from the VS Code PowerShell terminal at the repository root:

1. **Run all 15 assessment tests:**
   ```powershell
   npm test
   ```
   Output confirms `Test Suites: 3 passed, 3 total` and `Tests: 15 passed, 15 total`.
2. **Run one resource (5 tests):**
   ```powershell
   npm run test:registration
   npm run test:login
   npm run test:tasks
   ```
3. **Run a specific test case requested by faculty:**
   ```powershell
   npm test -- -t "LOG02"
   ```
   This command filters Jest by test ID and executes only `LOG02` (the missing-login-email test), reporting `1 passed, 14 skipped, 15 total`. Any of the 15 IDs (`REG01`–`REG05`, `LOG01`–`LOG05`, `TASK01`–`TASK05`) can be demonstrated in the same way.

---

## 7. Actual Execution & Coverage Results

- **`npm test`:** `PASS` — `Test Suites: 3 passed, 3 total`, `Tests: 15 passed, 15 total` (`1.135 s`)
- **`npm run test:registration`:** `PASS` — `1 passed, 1 total` suite, `5 passed, 5 total` tests (`0.533 s`)
- **`npm run test:login`:** `PASS` — `1 passed, 1 total` suite, `5 passed, 5 total` tests (`1.017 s`)
- **`npm run test:tasks`:** `PASS` — `1 passed, 1 total` suite, `5 passed, 5 total` tests (`0.627 s`)
- **`npm run test:regression`:** `PASS` — `1 passed, 1 total` suite, `10 passed, 10 total` tests (`1.053 s`)
- **`npm run test:all`:** `PASS` — `4 passed, 4 total` suites, `25 passed, 25 total` tests (`1.179 s`)
- **`npm run test:coverage` (`middleware/validate.js`):**
  - **Statements:** `58.33%`
  - **Branches:** `54.32%`
  - **Functions:** `50%`
  - **Lines:** `58.33%`
  - **Uncovered Line #s:** `73, 104-166` (corresponding to the max password length guard in `validateRegisterInput`, `validateGoogleAuthInput`, `validateOtpVerifyInput`, and `validateOtpResendInput`; `validateOtpVerifyInput` is covered separately by `npm run test:regression`).

---

## 8. Intentional Test Failure Demonstration

To verify that every assessment test detects real mismatches (Pass -> Fail -> Pass), each of the 15 test cases supports a controlled temporary mutation. For example, changing `student@example.test` to `student@exampele.test` in `LOG01` fails because `LOG01` asserts `expect(req.body.email).toBe('student@example.test')`.

| ID | File Location | Original Value | Intentional Modification | Expected Failure Reason | Individual Command | Restoration Instruction |
| --- | --- | --- | --- | --- | --- | --- |
| **REG01** | `tests/registration.test.js` | `email: '  Student.Example@TestDomain.ORG  '` | `email: '  Student.Typo@TestDomain.ORG  '` | `req.body.email` becomes `'student.typo@testdomain.org'`, failing `toBe('student.example@testdomain.org')` | `npm test -- -t "REG01"` | Restore `'  Student.Example@TestDomain.ORG  '` |
| **REG02** | `tests/registration.test.js` | `email: 'invalid-email-format'` | `email: 'valid.student@example.test'` | Middleware accepts valid email and calls `next()`, failing `expect(next).not.toHaveBeenCalled()` | `npm test -- -t "REG02"` | Restore `'invalid-email-format'` |
| **REG03** | `tests/registration.test.js` | Omit `password` in `createMockHttpContext` | Add `password: 'SyntheticPassword123!'` | Middleware accepts valid payload and calls `next()`, failing `expect(next).not.toHaveBeenCalled()` | `npm test -- -t "REG03"` | Remove `password` property |
| **REG04** | `tests/registration.test.js` | `password: '12345'` | `password: '123456'` | 6-character password is accepted and `next()` is called, failing `expect(next).not.toHaveBeenCalled()` | `npm test -- -t "REG04"` | Restore `'12345'` |
| **REG05** | `tests/registration.test.js` | `name: 'A'` | `name: 'AB'` | 2-character name is accepted and `next()` is called, failing `expect(next).not.toHaveBeenCalled()` | `npm test -- -t "REG05"` | Restore `'A'` |
| **LOG01** | `tests/login.test.js` | `email: 'student@example.test'` | `email: 'student@exampele.test'` | `req.body.email` becomes `'student@exampele.test'`, failing `expect(req.body.email).toBe('student@example.test')` | `npm test -- -t "LOG01"` | Restore `'student@example.test'` |
| **LOG02** | `tests/login.test.js` | Omit `email` in `createMockHttpContext` | Add `email: 'student@example.test'` | Middleware accepts valid login and calls `next()`, failing `expect(next).not.toHaveBeenCalled()` | `npm test -- -t "LOG02"` | Remove `email` property |
| **LOG03** | `tests/login.test.js` | `email: 'not-an-email'` | `email: 'valid@example.test'` | Middleware accepts valid email and calls `next()`, failing `expect(next).not.toHaveBeenCalled()` | `npm test -- -t "LOG03"` | Restore `'not-an-email'` |
| **LOG04** | `tests/login.test.js` | Omit `password` in `createMockHttpContext` | Add `password: 'SyntheticPassword123!'` | Middleware accepts valid login and calls `next()`, failing `expect(next).not.toHaveBeenCalled()` | `npm test -- -t "LOG04"` | Remove `password` property |
| **LOG05** | `tests/login.test.js` | `expect(req.body.email).toBe('student.login@example.test')` | `expect(req.body.email).toBe('STUDENT.LOGIN@EXAMPLE.TEST')` | Middleware normalizes email to lowercase, failing uppercase expectation | `npm test -- -t "LOG05"` | Restore `'student.login@example.test'` |
| **TASK01** | `tests/taskManagement.test.js` | `priority: 'high'` | `priority: 'low'` | `req.body.priority` becomes `'low'`, failing `expect(req.body.priority).toBe('high')` | `npm test -- -t "TASK01"` | Restore `'high'` |
| **TASK02** | `tests/taskManagement.test.js` | Omit `title` in `createMockHttpContext` | Add `title: 'Valid Task Title'` | Middleware accepts task and calls `next()`, failing `expect(next).not.toHaveBeenCalled()` | `npm test -- -t "TASK02"` | Remove `title` property |
| **TASK03** | `tests/taskManagement.test.js` | `priority: 'urgent'` | `priority: 'high'` | Middleware accepts `'high'` and calls `next()`, failing `expect(next).not.toHaveBeenCalled()` | `npm test -- -t "TASK03"` | Restore `'urgent'` |
| **TASK04** | `tests/taskManagement.test.js` | `title: 'A'` | `title: 'AB'` | 2-character title is accepted and `next()` is called, failing `expect(next).not.toHaveBeenCalled()` | `npm test -- -t "TASK04"` | Restore `'A'` |
| **TASK05** | `tests/taskManagement.test.js` | `expect(req.body.priority).toBe('high')` | `expect(req.body.priority).toBe('HIGH')` | Middleware lowercases priority to `'high'`, failing uppercase expectation | `npm test -- -t "TASK05"` | Restore `'high'` |

---

## 9. Testing Limitations

- **Scope Boundary:** These Jest unit tests exercise request-body validation and normalization in `middleware/validate.js` using mocked Express objects. They do **not** test MongoDB persistence, password hashing, JWT signing, OTP cryptographic verification, email delivery, or full HTTP route integration.
- **Complementary Suites:** End-to-end API, database, and email provider tests remain covered separately by `scripts/testPhase9C.js`, `scripts/testPhase40A.js`, `scripts/testContactUs.js`, and `ai-service` Python `unittest` suites.

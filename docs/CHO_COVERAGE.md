# TaskFlow — CHO Syllabus Coverage Matrix

- **Subject:** Back End Engineering
- **Course Code:** `24CAI0303`
- **Project:** TaskFlow — Student Task Management System

---

## Classification Legend

- **MAIN APPLICATION:** Integrated directly into the unified TaskFlow production codebase (`frontend/src/`, `routes/`, `models/`, `services/`, `middleware/`, `server.js`).
- **SUPPORTING STANDALONE SCRIPT:** Executable educational script in `node-demos/` (does not affect the live website).
- **THEORY / DOCUMENTATION:** Conceptual/historical/internal topics documented in `docs/VIVA_NOTES.md` and `docs/CHO_COVERAGE.md`.

---

## 1. Lectures 1–30: JavaScript

| Lecture | Subtopics | Classification | Main Application / Standalone Evidence |
| --- | --- | --- | --- |
| **1–2** | Intro to JS, Role in Web Dev | THEORY / DOCUMENTATION | `docs/VIVA_NOTES.md` |
| **1–2** | Variables (`var`, `let`, `const`), Data Types | MAIN APPLICATION & STANDALONE | `let`/`const` & primitives across `frontend/src/` and `routes/`; `var` in `node-demos/00_globals_and_js_basics.js` |
| **3–4** | Type Conversion, Operators, Conditionals | MAIN APPLICATION | `routes/reportRoutes.js`, `routes/aiRoutes.js`, `frontend/src/pages/TasksPage.jsx` (`Number()`, `String()`, `Boolean()`) |
| **5–6** | Loops (`for`, `while`, `do-while`, `for...of`, `for...in`) | MAIN APPLICATION & STANDALONE | `for`/`for...of` in `services/reportService.js`, `scripts/cleanupTestHistory.js`; all 5 loops in `node-demos/00_globals_and_js_basics.js` |
| **7–8** | Functions, Declarations, Expressions, Params, Returns | MAIN APPLICATION & STANDALONE | `services/reportService.js`, `middleware/auth.js`; declarations/expressions in `node-demos/00_globals_and_js_basics.js` |
| **9–10** | Arrow Functions, Scope, Arrays | MAIN APPLICATION | `frontend/src/context/TaskContext.jsx`, `frontend/src/pages/DashboardPage.jsx` |
| **11–12** | Array Methods (`push`, `pop`, `shift`, `unshift`, `splice`, `slice`) | MAIN APPLICATION & STANDALONE | `slice` in `frontend/src/pages/DashboardPage.jsx`; all 6 methods in `node-demos/00_globals_and_js_basics.js` |
| **13–14** | Higher Order Functions (`forEach`, `map`, `filter`, `reduce`, `sort`) | MAIN APPLICATION | `frontend/src/pages/TasksPage.jsx` (`filter`, `sort`, `map`), `services/reportService.js` |
| **15–16** | Objects, Methods, Nested Objects, Destructuring, JSON | MAIN APPLICATION | `frontend/src/context/AuthContext.jsx`, `routes/aiRoutes.js` |
| **17–18** | DOM Intro, `querySelector()`, `querySelectorAll()`, `getElementById()` | MAIN APPLICATION | `frontend/src/main.jsx` (`getElementById`), `frontend/src/components/ui/index.jsx` (`querySelector`, `querySelectorAll`) |
| **19–20** | DOM Manipulation, Styles, Creating/Removing Elements, Traversal | MAIN APPLICATION | `frontend/src/pages/ReportsPage.jsx` (`createElement('a')`, `appendChild`, `remove()`), `frontend/src/App.jsx` (`setAttribute`) |
| **21** | Event Handling (Mouse, Keyboard, Form), `preventDefault()` | MAIN APPLICATION | `frontend/src/components/ui/index.jsx` (`keydown` Escape/Tab), `frontend/src/layouts/AppLayout.jsx` (`mousedown`), `LoginPage.jsx` (`preventDefault()`) |
| **22** | Forms, Validation, User Input, Error Messages | MAIN APPLICATION | `frontend/src/components/TaskForm.jsx`, `LoginPage.jsx`, `RegisterPage.jsx` |
| **23** | Local Storage, Session Storage | MAIN APPLICATION | `frontend/src/App.jsx` (`localStorage` theme), `frontend/src/pages/FocusZonePage.jsx` (`localStorage` timer), `AuthContext.jsx` |
| **24** | ES6 Features (Template Literals, Spread, Rest, Destructuring, Defaults) | MAIN APPLICATION | `frontend/src/components/ui/index.jsx` (`...props`, defaults), `frontend/src/context/TaskContext.jsx` |
| **25–26** | Callbacks, Async JS, Promises, Chaining, Error Handling | MAIN APPLICATION | `services/reportService.js` (`new Promise`), `frontend/src/context/TaskContext.jsx` |
| **27–28** | Async/Await, Fetch API, REST Consumption, JSON | MAIN APPLICATION | `frontend/src/context/TaskContext.jsx`, `ReportsPage.jsx`, `services/aiService.js` |
| **29–30** | JS Application with API Integration, Storage & Forms | MAIN APPLICATION | Unified TaskFlow React + Express application |

---

## 2. Lectures 31–48: React

| Lecture | Subtopics | Classification | Main Application Evidence |
| --- | --- | --- | --- |
| **31** | React Intro, SPA, Vite Setup, Structure, JSX | MAIN APPLICATION | `frontend/vite.config.js`, `frontend/src/main.jsx`, `frontend/src/App.jsx` |
| **32–33** | Functional Components, Reusability, Organization | MAIN APPLICATION | `frontend/src/components/ui/index.jsx`, `StatsCard.jsx`, `TaskCard.jsx`, `StudyTip.jsx` |
| **34** | Props, Parent-to-Child Communication | MAIN APPLICATION | `TasksPage.jsx` -> `TaskCard.jsx`, `TaskForm.jsx`, `FilterControls.jsx` |
| **35–36** | State Management (`useState()`), Multiple States | MAIN APPLICATION | `ReportsPage.jsx`, `RegisterPage.jsx`, `TasksPage.jsx`, `AdminUsersPage.jsx` |
| **37** | Event Handling in React, Controlled Forms | MAIN APPLICATION | `TaskForm.jsx`, `LoginPage.jsx`, `OtpVerifyPage.jsx` |
| **38** | Conditional Rendering, Lists & Keys | MAIN APPLICATION | `TasksPage.jsx`, `DashboardPage.jsx`, `HistoryPage.jsx` |
| **39–40** | `useEffect()`, Side Effects, API Calls, Dependency Array | MAIN APPLICATION | `AnalyticsPage.jsx`, `HistoryPage.jsx`, `FocusZonePage.jsx`, `AIPlannerPage.jsx` |
| **41** | React Router, `BrowserRouter`, `Routes`, Navigation | MAIN APPLICATION | `frontend/src/App.jsx`, `AppLayout.jsx`, `AdminLayout.jsx` |
| **42** | Route Parameters (`useParams`), Nested Routes, Layouts | MAIN APPLICATION | Nested routes & layouts: `App.jsx` + `AppLayout.jsx` + `AdminLayout.jsx`; `useParams`: `TasksPage.jsx` (`/tasks/:taskId`) |
| **43** | Context API, `useContext()`, Global State | MAIN APPLICATION | `AuthContext.jsx`, `TaskContext.jsx`, `NotificationContext.jsx` |
| **44** | Axios, API Integration, Loading & Error States | MAIN APPLICATION | `frontend/src/pages/AIPlannerPage.jsx` (`axios.get('/api/v1/ai/history', ...)` with Bearer auth & 401 handling) |
| **45** | Tailwind CSS Basics, Responsive Layouts | MAIN APPLICATION | `frontend/vite.config.js` (`@tailwindcss/vite`), `frontend/src/tailwind-utilities.css`, `StatsCard.jsx` (`tabular-nums`), `frontend/src/index.css` |
| **46** | Authentication UI (Login, Registration, Validation) | MAIN APPLICATION | `AuthLayout.jsx`, `LoginPage.jsx`, `RegisterPage.jsx`, `OtpVerifyPage.jsx` |
| **47–48** | React Project Development, Reusable Components, Best Practices | MAIN APPLICATION | Full TaskFlow React SPA |

---

## 3. Lectures 49–54: Node.js

| Lecture | Subtopics | Classification | Main Application / Standalone Evidence |
| --- | --- | --- | --- |
| **49** | Intro to Node.js, History, Features, V8, REPL | THEORY / DOCUMENTATION | `docs/VIVA_NOTES.md`; `node` REPL |
| **49** | Global Objects (`global`, `process`, `__dirname`, `__filename`) | MAIN APPLICATION & STANDALONE | `server.js` (`process.env`, `__dirname`); `node-demos/00_globals_and_js_basics.js` |
| **50** | Event Loop, Call Stack, Callback Queue, Non-Blocking I/O | STANDALONE & MAIN APPLICATION | `node-demos/01_event_loop.js`; non-blocking async routes across `routes/*.js` |
| **51** | Modules (CommonJS & ESM), `fs`, `path` | MAIN APPLICATION & STANDALONE | CommonJS: `server.js`, `routes/*.js`; ESM: `frontend/src/`, `node-demos/06_es_module.mjs`; `fs`/`path`: `routes/taskRoutes.js`, `routes/adminRoutes.js`, `node-demos/04_fs_path.js` |
| **52** | Buffers, Streams, `EventEmitter`, Error Handling | MAIN APPLICATION & STANDALONE | `Buffer` in `services/reportService.js` (`buildTasksPdfBuffer`), `middleware/errorHandler.js`; Streams & `EventEmitter` in `node-demos/02_buffers_streams.js`, `03_event_emitter.js` |
| **53** | HTTP Module, Request-Response Lifecycle, HTTP Server, Routing | MAIN APPLICATION & STANDALONE | `http.createServer(app)` in `server.js` (Express + Socket.IO); `node-demos/05_native_http_server.js` |
| **54** | NPM, `package.json`, Nodemon, Environment Variables | MAIN APPLICATION | `package.json`, `frontend/package.json`, `.env.example`, `dotenv` |

---

## 4. Lectures 55–60: Express & MongoDB

| Lecture | Subtopics | Classification | Main Application Evidence |
| --- | --- | --- | --- |
| **55** | Express.js, Server, Routing, `req` & `res` | MAIN APPLICATION | `server.js` (`mountApiRoutes`), `routes/*.js` |
| **56** | Middleware, Body Parsing, REST CRUD APIs | MAIN APPLICATION | `server.js` (`express.json()`, `express.urlencoded()`), `routes/taskRoutes.js` |
| **57** | Validation, Error Handling Middleware, JWT, `bcrypt`, Protected Routes | MAIN APPLICATION | `middleware/validate.js`, `middleware/errorHandler.js`, `middleware/auth.js`, `models/User.js` |
| **58** | Multer File Uploads, Postman Collection | MAIN APPLICATION | `middleware/upload.js`, `routes/taskRoutes.js`, `docs/TaskFlow_v2_API.postman_collection.json` |
| **59** | MongoDB, MongoDB Atlas, CRUD, Mongoose (Schemas, Validation, `populate()`) | MAIN APPLICATION | `config/db.js`, `models/*.js`, `routes/taskRoutes.js` (`.populate('user', 'name email')`) |
| **60** | React + Express Integration, CORS, Auth Flow, JWT Storage, Protected Routes | MAIN APPLICATION | `server.js` (`cors`), `AuthContext.jsx`, `ProtectedRoute.jsx`, `TaskContext.jsx` |

---

## 5. Additional Strengths Beyond the CHO

- **Google Sign-In** (`google-auth-library` + Google Identity Services)
- **Mandatory 6-Digit Email OTP & Welcome Email** (`services/otpService.js`, `services/welcomeEmailService.js`)
- **Admin Panel & RBAC** (`routes/adminRoutes.js`, `requireAdmin`, `otpVerifiedAt` promotion gate)
- **Redis Caching & Atomic Lua Rate Limiting** (`services/cacheService.js`, `middleware/rateLimiter.js`)
- **Real-Time Socket.IO Notifications & Deadline Scheduler** (`services/socketService.js`, `services/deadlineService.js`)
- **OpenAPI / Swagger UI** (`/api-docs`, `config/swagger.js`)
- **Python FastAPI + Scikit-Learn Ridge Regression Study Planner** (`ai-service/`)
- **MongoDB Multi-Document ACID Transactions** (`models/SystemLock.js`)
- **Formula-Safe CSV & Paginated PDF Exports** (`services/reportService.js`, `routes/reportRoutes.js`)
- **Consolidated Regression Suites** (`scripts/testPhase7.js` – `scripts/testPhase9C.js`)

---

## 6. Remaining Gaps & Verification Notes

- Live MongoDB Atlas (`taskflow_test_verify`), live FastAPI, live Redis, Gmail SMTP, and Google OAuth popups require local/cloud execution outside the offline sandbox.
- Browser-level visual/interactive verification of `useParams` (`/tasks/:taskId`) and Axios (`/assistant`) should be checked manually in a running browser session.

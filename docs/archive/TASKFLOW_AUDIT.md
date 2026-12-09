# TaskFlow — Technical Audit Report

**Project:** TaskFlow — Student Task Management System  
**Repository:** `https://github.com/aradhyasharma07/TaskFlow`  
**Audit Scope:** Static source-code inspection + limited runtime verification (no source files modified).

---

## 1. Existing Architecture & Technology Stack

TaskFlow is a dual-frontend, single-server Node.js/Express application designed around a **Unified Evaluation Dashboard**:

- **Backend:** Express 5 (`server.js`) serves:
  - REST APIs (`/api/status`, `/api/auth/*`, `/api/tasks/*`, `/api/tips/*`, `/api/demos/node/:topic`)
  - Static Vanilla JS frontend at `/` (`index.html`, `script.js`, `style.css`)
  - Built React SPA at `/app` (`frontend/dist`)
  - Uploaded files statically at `/uploads` (`uploads/`)
- **Dual-Mode Persistence (`config/db.js`):** Attempts MongoDB connection via Mongoose on startup (3s `serverSelectionTimeoutMS`). If unreachable, falls back to `data/tasks.json` for tasks and an in-memory array (`memoryUsers` in `routes/authRoutes.js`) for users.
- **Standalone Demos:** `node-demos/` scripts for Event Loop, Buffers/Streams, EventEmitter, `fs`/`path`, native `http`, CommonJS, and ESM.

### Installed Technology Stack

| Layer | Technology | Declared (`package.json`) | Installed Version | Implementation / Notes |
|---|---|---|---|---|
| Runtime | Node.js / npm | — | `v26.4.0` / `11.1.0` | Verified via CLI |
| Backend Framework | `express` | `^5.2.1` | `5.2.1` | `server.js`, `routes/*.js` |
| Database ODM | `mongoose` | `^9.11.4` | `9.11.4` | `config/db.js`, `models/Task.js`, `models/User.js` |
| Auth / Crypto | `jsonwebtoken`, `bcryptjs` | `^9.0.3`, `^3.0.3` | `9.0.3`, `3.0.3` | `middleware/auth.js`, `routes/authRoutes.js`, `models/User.js` |
| File Upload | `multer` | `^2.5.0` | `2.5.0` | `middleware/upload.js`, `routes/taskRoutes.js` |
| Config & CORS | `dotenv`, `cors` | `^18.0.9`, `^2.8.6` | `18.0.9`, `2.8.6` | `server.js`, `.env` |
| Dev Tooling | `nodemon` | `^3.1.14` | `3.1.14` | `npm run dev` |
| Frontend SPA | `react`, `react-dom`, `vite` | `^19.0.0`, `^6.2.0` | `19.3.1`, `6.4.5` | `frontend/src/*`, `frontend/dist/index.html` exists |

> **Verification Note:** `node-demos/01_event_loop.js`, `02_buffers_streams.js`, `03_event_emitter.js`, `04_fs_path.js`, and `06_es_module.mjs` executed and exited `0`. `bcryptjs` and `jsonwebtoken` primitives were verified in Node. Live HTTP endpoints (`scripts/testBackend.js`, `scripts/testFullE2E.js`) and browser UI rendering could **not** be verified due to sandboxed localhost/port isolation across commands (`CONN ERROR`). `CHO.pdf` was not present in the project root, so syllabus PDF compliance is **NOT VERIFIED**.

---

## 2. Feature Status Matrix

| Feature | Status | Evidence / Notes |
|---|---|---|
| Task CRUD (`GET/POST/PUT/DELETE /api/tasks`) | **IMPLEMENTED (HTTP NOT VERIFIED)** | `routes/taskRoutes.js`, `script.js`, `frontend/src/App.jsx` |
| Search, Status Filter, Priority/Date/Alpha Sort | **IMPLEMENTED (UI NOT VERIFIED)** | Client-side in `script.js` (`getFilteredTasks`) and `frontend/src/App.jsx` (`useMemo`) |
| Dashboard Statistics | **IMPLEMENTED (UI NOT VERIFIED)** | Total, Completed, Pending, % in `script.js` and `StatsCard.jsx` |
| Dark/Light Theme Persistence | **IMPLEMENTED (UI NOT VERIFIED)** | `localStorage` key `taskflow_theme` in both frontends |
| Session Action Counter | **IMPLEMENTED (Vanilla only, NOT VERIFIED)** | `sessionStorage` key `taskflow_actions` in `script.js` |
| Daily Study Tips | **IMPLEMENTED (NOT VERIFIED)** | Backend `/api/tips/daily` (`tipRoutes.js`, used by React `StudyTip.jsx`); Vanilla `script.js` calls external `api.adviceslip.com` with local fallback |
| File Attachments (Multer) | **IMPLEMENTED (HTTP NOT VERIFIED)** | `middleware/upload.js`, `POST /api/tasks/:id/upload`, React `TaskCard.jsx` |
| User Registration / Login / `/api/auth/me` | **PARTIALLY IMPLEMENTED (HTTP NOT VERIFIED)** | Backend endpoints exist in `routes/authRoutes.js`; **no auth UI in React SPA**; Vanilla only has a demo tester tab |
| Node.js Core Demos | **WORKING AND VERIFIED (CLI)** / **NOT VERIFIED (HTTP)** | CLI scripts pass; `/api/demos/node/:topic` in `routes/demoRoutes.js` not HTTP-verified |
| User-Specific Task Isolation | **MISSING** | `GET/PUT/DELETE` and upload routes do not enforce `req.user` ownership |
| Google OAuth Sign-In | **MISSING** | No OAuth routes, Passport/Google token verification, or OAuth fields in `User.js` |
| Activity History, Calendar, Analytics, Pomodoro, Notifications | **MISSING** | Not present in models, routes, or UI |
| React Router / Multi-Page Navigation | **MISSING** | React app is a single-page view (`App.jsx`) without `react-router-dom` |
| Real-time Sync (Socket.IO), Redis, Rate Limiting | **MISSING** | Not installed or implemented |

---

## 3. Current MongoDB Implementation

- **Connection (`config/db.js`):** Connects to `process.env.MONGO_URI` (`mongodb://127.0.0.1:27017/taskflow` fallback). During runtime startup check, connection failed with `connect EACCES 127.0.0.1:27017`, activating **Dual-Mode Fallback**. Thus, live MongoDB connectivity and persistence are **NOT VERIFIED**.
- **Models:**
  - `models/Task.js`: Fields `id` (Number, `Date.now()`), `title`, `description`, `priority` (`low`/`medium`/`high`), `dueDate`, `completed`, `attachment`, `user` (`ObjectId` ref `'User'`), `createdAt`.
  - `models/User.js`: Fields `name`, `email` (unique, regex-validated), `password` (bcrypt pre-save hook + `comparePassword`), `role` (`student`/`admin`), `createdAt`.
- **Key Gaps:**
  - **Silent Fallback / Non-Persistent Users:** When MongoDB is offline, `routes/authRoutes.js` stores users in an in-memory array (`memoryUsers`), which is wiped on every server restart.
  - **No Multi-User Isolation:** `GET /api/tasks` returns all tasks regardless of user. `PUT /api/tasks/:id`, `DELETE /api/tasks/:id`, and `POST /api/tasks/:id/upload` have no authentication or ownership checks.
  - **Migration Script (`scripts/migrateTasks.js`):** Copies `data/tasks.json` into MongoDB without preserving `attachment` or `user` fields.

---

## 4. Authentication & Security Issues

1. **Unprotected Task Endpoints (`routes/taskRoutes.js`):**
   - `GET /api/tasks`, `GET /api/tasks/:id`, `PUT /api/tasks/:id`, `DELETE /api/tasks/:id`, and `POST /api/tasks/:id/upload` have **no `verifyToken` middleware** and perform **no ownership checks** (`task.user`). Any unauthenticated caller can read, modify, delete, or overwrite attachments on any task.
   - `POST /api/tasks` uses `optionalAuth`, allowing anonymous task creation with `user: null`.
2. **Publicly Exposed Uploads (`server.js:49`):**
   - `app.use('/uploads', express.static(...))` serves all uploaded files publicly without authentication or authorization.
3. **XSS Risk in Vanilla Frontend (`script.js`):**
   - `createTaskCard()` (`script.js:460-513`) interpolates `task.title` and `task.description` directly into `innerHTML` without HTML escaping.
   - `showToast()` (`script.js:196`) also uses `innerHTML`.
4. **Permissive CORS (`server.js:37`):**
   - `app.use(cors())` allows all origins (`*`).
5. **Missing Security Controls:**
   - No rate limiting on `/api/auth/login` or `/api/auth/register`.
   - No `helmet` security headers.
   - `Multer` (`middleware/upload.js`) validates only file extension (`path.extname`), not MIME type or magic bytes.
   - `errorHandler` (`middleware/errorHandler.js:15`) uses `res.statusCode !== 200 ? res.statusCode : 500`, which can return `200` or `201` on errors if a status was previously set or default `200` wasn't changed, and `notFoundHandler` (`middleware/errorHandler.js:27`) is exported but **never registered** in `server.js`.
6. **No Frontend Auth Integration:**
   - React SPA (`frontend/src/App.jsx`) has no login/register UI, no token storage, and sends no `Authorization` headers.
   - `POST /api/auth/register` and `login` exist, but there is no logout endpoint/token revocation or real Google OAuth.

---

## 5. Frontend & Backend Integration Issues

- **Split / Duplicated Frontends:** Core task management UI is duplicated between Vanilla JS (`index.html` + `script.js`) and React (`frontend/src/*`), with React embedded inside an `<iframe>` in `index.html` under the "React SPA" tab.
- **Inconsistent API Usage:**
  - Vanilla `script.js` fetches study tips from `https://api.adviceslip.com/advice`, while React `StudyTip.jsx` fetches from `/api/tips/daily`.
  - Vanilla `script.js` lacks file attachment upload UI on task cards (only has a demo uploader in Tab 4 that uploads to `tasks[0].id`), whereas React `TaskCard.jsx` has per-task attachment upload.
- **Unmatched Task ID Types:**
  - `Task.js` uses both a custom numeric `id` (`Date.now()`) and MongoDB `_id`. In `routes/taskRoutes.js`, `Number(req.params.id)` is checked first, which can be `NaN` if a MongoDB ObjectId string is passed.
- **Missing 404 Handler for `/api/*`:**
  - Because `notFoundHandler` is not mounted in `server.js`, unknown `/api/*` routes fall through to Express's default HTML 404 instead of structured JSON.
- **Unverified Runtime Communication:**
  - Live browser/API integration (`fetch('/api/tasks')`, Vite proxy on `:5173` -> `:3000`, React build serving at `/app`) could not be verified at runtime in this environment.

---

## 6. Important Source File Paths

- **Server & Config:** [`server.js`](file:///c:/Users/aradhya/OneDrive/Desktop/TaskFlow-main/server.js), [`config/db.js`](file:///c:/Users/aradhya/OneDrive/Desktop/TaskFlow-main/config/db.js), [`package.json`](file:///c:/Users/aradhya/OneDrive/Desktop/TaskFlow-main/package.json), [`.env.example`](file:///c:/Users/aradhya/OneDrive/Desktop/TaskFlow-main/.env.example)
- **Models:** [`models/Task.js`](file:///c:/Users/aradhya/OneDrive/Desktop/TaskFlow-main/models/Task.js), [`models/User.js`](file:///c:/Users/aradhya/OneDrive/Desktop/TaskFlow-main/models/User.js)
- **Routes:** [`routes/taskRoutes.js`](file:///c:/Users/aradhya/OneDrive/Desktop/TaskFlow-main/routes/taskRoutes.js), [`routes/authRoutes.js`](file:///c:/Users/aradhya/OneDrive/Desktop/TaskFlow-main/routes/authRoutes.js), [`routes/tipRoutes.js`](file:///c:/Users/aradhya/OneDrive/Desktop/TaskFlow-main/routes/tipRoutes.js), [`routes/demoRoutes.js`](file:///c:/Users/aradhya/OneDrive/Desktop/TaskFlow-main/routes/demoRoutes.js)
- **Middleware:** [`middleware/auth.js`](file:///c:/Users/aradhya/OneDrive/Desktop/TaskFlow-main/middleware/auth.js), [`middleware/validate.js`](file:///c:/Users/aradhya/OneDrive/Desktop/TaskFlow-main/middleware/validate.js), [`middleware/upload.js`](file:///c:/Users/aradhya/OneDrive/Desktop/TaskFlow-main/middleware/upload.js), [`middleware/errorHandler.js`](file:///c:/Users/aradhya/OneDrive/Desktop/TaskFlow-main/middleware/errorHandler.js)
- **Vanilla Frontend:** [`index.html`](file:///c:/Users/aradhya/OneDrive/Desktop/TaskFlow-main/index.html), [`script.js`](file:///c:/Users/aradhya/OneDrive/Desktop/TaskFlow-main/script.js), [`style.css`](file:///c:/Users/aradhya/OneDrive/Desktop/TaskFlow-main/style.css)
- **React Frontend:** [`frontend/src/App.jsx`](file:///c:/Users/aradhya/OneDrive/Desktop/TaskFlow-main/frontend/src/App.jsx), [`frontend/src/components/TaskForm.jsx`](file:///c:/Users/aradhya/OneDrive/Desktop/TaskFlow-main/frontend/src/components/TaskForm.jsx), [`frontend/src/components/TaskCard.jsx`](file:///c:/Users/aradhya/OneDrive/Desktop/TaskFlow-main/frontend/src/components/TaskCard.jsx), [`frontend/src/components/FilterControls.jsx`](file:///c:/Users/aradhya/OneDrive/Desktop/TaskFlow-main/frontend/src/components/FilterControls.jsx), [`frontend/src/components/StudyTip.jsx`](file:///c:/Users/aradhya/OneDrive/Desktop/TaskFlow-main/frontend/src/components/StudyTip.jsx), [`frontend/src/components/StatsCard.jsx`](file:///c:/Users/aradhya/OneDrive/Desktop/TaskFlow-main/frontend/src/components/StatsCard.jsx), [`frontend/src/components/Header.jsx`](file:///c:/Users/aradhya/OneDrive/Desktop/TaskFlow-main/frontend/src/components/Header.jsx), [`frontend/vite.config.js`](file:///c:/Users/aradhya/OneDrive/Desktop/TaskFlow-main/frontend/vite.config.js)
- **Scripts & Data:** [`scripts/testBackend.js`](file:///c:/Users/aradhya/OneDrive/Desktop/TaskFlow-main/scripts/testBackend.js), [`scripts/testFullE2E.js`](file:///c:/Users/aradhya/OneDrive/Desktop/TaskFlow-main/scripts/testFullE2E.js), [`scripts/migrateTasks.js`](file:///c:/Users/aradhya/OneDrive/Desktop/TaskFlow-main/scripts/migrateTasks.js), [`data/tasks.json`](file:///c:/Users/aradhya/OneDrive/Desktop/TaskFlow-main/data/tasks.json)

---

## 7. Recommended Development Priorities

1. **Enforce Database Persistence & Remove Silent In-Memory Auth:**
   - Provision a local MongoDB instance or MongoDB Atlas cluster; fail fast or clearly surface DB unavailability rather than silently storing users in `memoryUsers`.
2. **Secure All Task & Upload Endpoints (`middleware/auth.js` + Ownership Checks):**
   - Protect `/api/tasks` and `/api/tasks/:id/upload` with `verifyToken` and filter/verify `task.user === req.user.id`.
   - Replace public `/uploads` static serving with an authenticated download route that checks task ownership.
3. **Harden Backend & Middleware:**
   - Mount `notFoundHandler` for `/api/*` in `server.js`; fix `errorHandler` status code logic; add `helmet`, `express-rate-limit`, and MIME-type/magic-byte validation on Multer uploads; restrict `cors()` to allowed origins.
4. **Consolidate on the React SPA & Add Auth UI:**
   - Add `react-router-dom`, Auth Context, Login/Register/Google OAuth UI, and protected routes in `frontend/`.
   - Sanitize/escape any remaining Vanilla JS `innerHTML` rendering (`script.js`) to eliminate XSS.
5. **Implement Core Multi-User Productivity & Syllabus Features:**
   - Add Activity History model/logging, Calendar/Analytics views, Pomodoro Focus Zone, and Socket.IO real-time updates, followed by automated integration tests against a dedicated test database.

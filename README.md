# TaskFlow

**A full-stack student task management and productivity platform built with React 19, Express 5, MongoDB Atlas, Upstash Redis, Socket.IO, and a Python FastAPI + scikit-learn AI Smart Study Planner.**

[![Live Demo](https://img.shields.io/badge/Live%20App-taskflow--bzna.onrender.com-4F46E5?style=flat-square)](https://taskflow-bzna.onrender.com)
[![License: MIT](https://img.shields.io/badge/License-MIT-10B981?style=flat-square)](./LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D20.19.0%20%7C%20Express%205-339933?style=flat-square&logo=node.js&logoColor=white)](https://expressjs.com/)
[![React](https://img.shields.io/badge/React-19%20%2B%20Vite%206-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Atlas%20%2B%20Mongoose%209-47A248?style=flat-square&logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![FastAPI](https://img.shields.io/badge/AI%20Service-FastAPI%20%2B%20scikit--learn-009688?style=flat-square&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Socket.IO](https://img.shields.io/badge/Realtime-Socket.IO%204-010101?style=flat-square&logo=socket.io&logoColor=white)](https://socket.io/)

## Quick Links

| Resource | Configured URL | Notes |
| --- | --- | --- |
| **Live Application** | [https://taskflow-bzna.onrender.com](https://taskflow-bzna.onrender.com) | Render web service (React SPA + Express API) |
| **GitHub Repository** | [https://github.com/aradhyasharma07/TaskFlow](https://github.com/aradhyasharma07/TaskFlow) | Source code and documentation |
| **Swagger API Docs** | [https://taskflow-bzna.onrender.com/api-docs](https://taskflow-bzna.onrender.com/api-docs) | Interactive OpenAPI UI (`swagger-ui-express`) |
| **Backend Health** | [https://taskflow-bzna.onrender.com/api/health](https://taskflow-bzna.onrender.com/api/health) | Liveness check endpoint |
| **Backend Status** | [https://taskflow-bzna.onrender.com/api/status](https://taskflow-bzna.onrender.com/api/status) | Runtime, MongoDB, and Redis status |
| **AI Service** | [https://taskflow-ai-9kf9.onrender.com](https://taskflow-ai-9kf9.onrender.com) | Separate FastAPI microservice |
| **AI Service Health** | [https://taskflow-ai-9kf9.onrender.com/health](https://taskflow-ai-9kf9.onrender.com/health) | AI planner liveness and model version |


## Project Documentation

| Document | Format | Access |
| --- | --- | --- |
| Final Project Report | PDF | [View Report](./documentation/2410998514_Report.pdf) |
| Final Project Presentation | PDF | [View Presentation](./documentation/2410998514_ppt.pdf) |
| Editable PowerPoint Presentation | PPTX | [Download PPT](./documentation/TaskFlow%20ppt.pptx?raw=true) |
| Jest Testing Report | Markdown | [View Testing Report](./documentation/JEST_TESTING_REPORT.md) |


> **Availability Note:** The URLs above reflect the configured Render deployment endpoints; live HTTP responses were not probed during this documentation-only update, and Render free-tier services may take 30–60 seconds on cold start.

## Table of Contents

- [Overview](#overview)
- [Key Features](#key-features)
- [Technology Stack](#technology-stack)
- [System Architecture](#system-architecture)
- [Database Architecture](#database-architecture)
- [Authentication and Security Architecture](#authentication-and-security-architecture)
- [API Documentation](#api-documentation)
- [AI Smart Study Planner](#ai-smart-study-planner)
- [Frontend Architecture and UI](#frontend-architecture-and-ui)
- [Repository Structure](#repository-structure)
- [Local Installation and Setup](#local-installation-and-setup)
- [Environment Variable Configuration](#environment-variable-configuration)
- [Testing and Verification](#testing-and-verification)
- [Deployment Architecture](#deployment-architecture)
- [Known Limitations](#known-limitations)
- [Future Roadmap](#future-roadmap)
- [Team and Contributors](#team-and-contributors)
- [License](#license)

---

## Overview

TaskFlow is a full-stack student task management and academic productivity platform built to unify coursework tracking, deadlines, Pomodoro focus sessions, activity auditing, PDF/CSV reporting, real-time notifications, and AI-assisted study scheduling. The React 19 + Vite single-page application and Express 5 backend are served from a single origin on Render, backed by MongoDB Atlas, Upstash Redis, Gmail REST API email delivery, and an independent Python FastAPI + `scikit-learn` microservice.

---

## Key Features

1. **Secure Registration & Authentication:** Email/password registration and login using `bcryptjs` password hashing and signed JWTs (`jsonwebtoken`).
2. **Google Sign-In & Mandatory Email OTP Verification:** Google Identity Services (`google-auth-library`) sign-in and credential login both enforce a mandatory 6-digit email OTP verification step (`OtpChallenge`) before issuing an `otpVerified: true` session token, plus automated welcome email delivery on first verified registration.
3. **Role-Based Access Control (RBAC) & Admin Panel:** Protected `/admin`, `/admin/users`, and `/admin/settings` routes restricted to `admin` users, featuring system metrics, user search/filtering, user creation/updates/deletion serialized with MongoDB ACID transactions (`SystemLock`), self-protection rules, and last-active-admin protection.
4. **Task Management & CRUD Operations:** Full create, read, update, complete/reopen, search, sort, and filter workflows for academic tasks with priority levels (`low`, `medium`, `high`) and due dates.
5. **Persistent User-Isolated MongoDB Storage:** Every task, focus session, notification, study plan, and activity log is scoped to the authenticated `user` ObjectId.
6. **AI Smart Study Planner:** Standalone FastAPI + `scikit-learn` (`Ridge` regression) microservice that estimates task durations from qualifying focus history (with transparent deterministic heuristics below 5 samples) and generates prioritized Pomodoro study schedules saved to MongoDB.
7. **Real-Time Notifications:** Authenticated Socket.IO private user rooms (`user:<id>`) synchronized with REST endpoints, feeding a topbar unread badge and right-side slide-over Notification Drawer.
8. **Academic Calendar & Activity History:** Monthly/weekly deadline calendar views and a persistent, filterable audit trail (`ActivityLog`) recording task mutations, verified logins, and completed focus sessions.
9. **Pomodoro Focus Zone:** Timestamp-based focus, short break, long break, and custom timer modes with refresh persistence, optional task linking, duplicate-session prevention (`clientSessionKey`), and focus statistics.
10. **Productivity Analytics:** Live completion rates, priority distributions, overdue counts, and daily/monthly completion trends computed from MongoDB records.
11. **CSV & PDF Report Generation:** Filtered task summary previews and downloadable exports in formula-injection-sanitized CSV and multi-page PDF (`pdfkit`) formats (capped at 500 tasks per export with truncation notice).
12. **File Attachments:** Authenticated task file uploads and downloads via `multer` with file size and extension/MIME validation.
13. **Account Settings & Synchronized Theme Management:** Shared `SettingsPage` accessible from both `/settings` (Student Workspace) and `/admin/settings` (Admin Workspace) displaying read-only account details, OTP security status, Light/Dark theme persistence (defaulting to Dark Mode), and `Log out`.
14. **Public Pages & Contact Us:** Seven public informational routes (`/about`, `/features`, `/how-it-works`, `/user-guide`, `/faqs`, `/support`, `/contact`) plus a functional, rate-limited Contact Us form (`POST /api/contact`) with primary inbox delivery and visitor confirmation emails.
15. **Responsive Navigation & Modern UI:** Collapsible grouped sidebar (`236px` expanded / `72px` collapsed), floating Liquid Glass header, React portal account menu, mobile drawer, and animated WebGL2 backgrounds.

---

## Technology Stack

| Layer | Technologies & Verified Versions |
| --- | --- |
| **Frontend** | React `^19.0.0`, React Router `^7.18.7`, Vite `^6.2.0`, Tailwind CSS `^4.3.5`, Lucide React `^1.86.0`, `liquid-gl` `3.0.0`, Axios `^1.21.1`, Socket.IO Client `^4.8.4` |
| **Backend** | Node.js (`>=20.19.0`, `22 LTS` recommended), Express `^5.2.1`, Mongoose `^9.11.4`, Socket.IO `^4.8.4`, Helmet `^8.3.0`, CORS `^2.8.6`, Multer `^2.5.0`, PDFKit `^0.21.0` |
| **Auth & Email** | `jsonwebtoken` `^9.0.3`, `bcryptjs` `^3.0.3`, `google-auth-library` `^11.3.4`, Nodemailer `^10.6.2` (SMTP), Brevo HTTPS API, Gmail REST API |
| **Caching & Rate Limiting** | `ioredis` `^6.1.0` (Upstash Redis in production) with automatic in-memory fallback |
| **AI Microservice** | Python `3.10+`, FastAPI `0.165.0`, Uvicorn `0.55.0`, `scikit-learn` `1.9.1`, `numpy` `2.5.5`, Pydantic `2.14.4`, `httpx` `0.29.0` |
| **API Documentation** | `swagger-ui-express` `^5.0.1`, OpenAPI 3.0 JSON (`/api-docs.json`), Postman Collections |

---

## System Architecture

TaskFlow uses a **same-origin React + Express deployment** on Render (`taskflow-bzna.onrender.com`), where Express serves the compiled Vite SPA (`frontend/dist`), REST API (`/api` and `/api/v1`), Swagger UI (`/api-docs`), and Socket.IO WebSocket server. The **Python FastAPI AI microservice** runs as a separate Render web service (`taskflow-ai-9kf9.onrender.com`) authenticated via a shared `X-API-Key` header.

```mermaid
flowchart LR
    User["User Browser"] -->|HTTPS SPA & REST| Express["Express 5 + React 19 SPA (Render)"]
    User -->|WSS Real-Time Events| Express
    Express -->|Mongoose 9 ODM| Mongo[("MongoDB Atlas")]
    Express -->|ioredis Cache & Lua Rate Limit| Redis[("Upstash Redis")]
    Express -->|X-API-Key HTTPS| AI["FastAPI + scikit-learn AI Service (Separate Render Service)"]
    Express -->|ID Token Verification| Google["Google Identity Services"]
    Express -->|OAuth2 HTTPS / SMTP| Email["Gmail REST API (Prod) / Brevo / SMTP"]
```

---

## Database Architecture

TaskFlow uses **MongoDB Atlas** with **Mongoose 9** schemas because academic tasks, activity logs, focus sessions, notifications, and nested AI study schedules map naturally to document structures with fast user-scoped queries and built-in TTL cleanup.

### Collections Overview

| Collection | Model | Purpose | Key Indexes |
| --- | --- | --- | --- |
| `users` | `User` | User accounts, roles (`student`/`admin`), auth provider, status, `otpVerifiedAt` | Unique `email`; sparse unique `googleSub` |
| `tasks` | `Task` | User-owned academic tasks, priorities, due dates, attachments | `{ user: 1, createdAt: -1 }`; `{ user: 1, completed: 1, dueDate: 1 }` |
| `activitylogs` | `ActivityLog` | Persistent audit trail of task, login, and focus events | `{ user: 1, createdAt: -1 }`; `{ user: 1, action: 1, createdAt: -1 }` |
| `focussessions` | `FocusSession` | Recorded Pomodoro sessions and linked task durations | `{ user: 1, completedAt: -1 }`; unique `{ user: 1, clientSessionKey: 1 }` |
| `notifications` | `Notification` | Deadline, overdue, and focus completion alerts | `{ user: 1, createdAt: -1 }`; `{ user: 1, read: 1, createdAt: -1 }`; sparse unique `{ user: 1, dedupeKey: 1 }` |
| `otpchallenges` | `OtpChallenge` | HMAC-hashed 6-digit OTP challenges, attempts, lockouts | Unique `{ user: 1, purpose: 1 }`; TTL `{ expiresAt: 1 }` (`expireAfterSeconds: 3600`) |
| `studyplans` | `StudyPlan` | Saved AI-generated study schedules and warnings | `{ user: 1, createdAt: -1 }` |
| `systemlocks` | `SystemLock` | Distributed lock document for serialized admin transactions | Unique `key` |

> **Historical Production Observation:** Prior production database verification confirmed these **8 collections** and **26 indexes** on MongoDB Atlas.

### Data Isolation, Integrity & Concurrency

- **User Isolation:** Every query and mutation on tasks, focus sessions, notifications, activity logs, analytics, reports, and study plans filters by `req.user.id` (`user` ObjectId reference).
- **OTP Expiration:** `OtpChallenge` enforces logical `expiresAt` validation (default `5` minutes) and a MongoDB TTL index (`expireAfterSeconds: 3600`) for automatic cleanup.
- **Administrative Transactions:** Admin user updates, role changes, and cascading deletions (`routes/adminRoutes.js`) execute inside Mongoose ACID transactions coordinated through `SystemLock` to prevent concurrent last-admin demotion or deletion race conditions.

```mermaid
erDiagram
    USERS ||--o{ TASKS : owns
    USERS ||--o{ ACTIVITYLOGS : generates
    USERS ||--o{ FOCUSSESSIONS : logs
    USERS ||--o{ NOTIFICATIONS : receives
    USERS ||--o{ OTPCHALLENGES : verifies
    USERS ||--o{ STUDYPLANS : saves
    TASKS ||--o{ FOCUSSESSIONS : "optionally links"
    TASKS ||--o{ NOTIFICATIONS : triggers
    FOCUSSESSIONS ||--o{ NOTIFICATIONS : triggers
    USERS ||--o{ SYSTEMLOCKS : "locks via admin ops"
```

---

## Authentication and Security Architecture

### Authentication Lifecycle

1. **Registration or Login:** User submits credentials (`POST /api/auth/register` or `/login`) or a Google ID token (`POST /api/auth/google`).
2. **Identity Verification:** Passwords are verified against `bcryptjs` hashes; Google tokens are verified server-side via `google-auth-library` (`OAuth2Client.verifyIdToken`).
3. **Intermediate OTP Challenge:** An `OtpChallenge` record is created/updated with a 6-digit OTP hashed using HMAC-SHA256 (`OTP_HMAC_SECRET`), returning a short-lived `otpSessionToken`.
4. **Email OTP Delivery:** `services/emailService.js` dispatches the OTP via the configured `EMAIL_PROVIDER` (`gmail`, `brevo`, or `smtp`).
5. **OTP Verification:** User submits the 6-digit code to `POST /api/auth/verify-otp` (subject to attempt limits, resend cooldowns, and account-level lockouts).
6. **JWT Issuance:** Upon valid verification, `otpVerifiedAt` is persisted and an `otpVerified: true` JWT is issued.
7. **Authenticated API Access:** `verifyToken` middleware validates the Bearer token, checks `otpVerified: true`, and confirms the user account is active in MongoDB.
8. **Role-Based Authorization:** `requireAdmin` middleware restricts `/api/admin/*` endpoints to `role === 'admin'`.

### Security Controls Implemented

- **HTTP & CORS Hardening:** `helmet` security headers (with CSP directives for Google Identity Services and WebGL/React Bits assets) and configurable `CORS_ORIGIN` allowlisting.
- **Redis-Backed Rate Limiting:** Atomic Redis Lua scripts (`middleware/rateLimiter.js`) protect authentication, AI planner, report export, and contact endpoints, falling back safely to an in-memory store when Redis is offline.
- **Contact Form Anti-Spam:** `POST /api/contact` enforces a `16kb` JSON body limit, strict field length and email regex checks, `\r`/`\n` header-injection rejection, HTML-escaped email bodies, 2-minute SHA-256 duplicate-submission protection, and per-email confirmation cooldowns (`Reply-To` header without sender impersonation).
- **CSV Formula-Injection Protection:** `services/reportService.js` neutralizes leading `=`, `+`, `-`, `@`, `\t`, and `\r` characters in exported CSV cells.
- **Admin Safeguards:** Blocks self-deletion, self-deactivation, and demoting/deleting the last active admin; admin deactivation invalidates Redis user caches and disconnects active Socket.IO sessions.

> **Qualification:** TaskFlow implements substantial application-level security hardening, though free-tier infrastructure constraints (such as single-instance in-memory fallback when Redis is unavailable and local ephemeral upload storage) mean it should not be treated as an enterprise-hardened multi-region deployment.

---

## API Documentation

All API routes are mounted under both **`/api`** and **`/api/v1`** (configured in `server.js`). Interactive Swagger documentation is served at `/api-docs` (`/api-docs.json`), and Postman collections are available at [docs/TaskFlow_v2_API.postman_collection.json](./docs/TaskFlow_v2_API.postman_collection.json) and [docs/TaskFlow_API.postman_collection.json](./docs/TaskFlow_API.postman_collection.json).

### Endpoint Reference

| Group | Base Path | Endpoints |
| --- | --- | --- |
| **Health & Status** | `/api` | `GET /health`, `GET /ready`, `GET /status` |
| **Authentication** | `/api/auth` | `POST /register`, `POST /login`, `POST /google`, `POST /verify-otp`, `POST /resend-otp`, `GET /me` |
| **Tasks** | `/api/tasks` | `GET /`, `GET /stats`, `GET /:id`, `POST /`, `PUT /:id`, `DELETE /:id`, `POST /:id/upload`, `GET /:id/attachment` |
| **Focus Zone** | `/api/focus` | `GET /sessions`, `GET /stats`, `POST /sessions` |
| **Notifications** | `/api/notifications` | `GET /`, `GET /unread-count`, `PATCH /read-all`, `PATCH /:id/read`, `DELETE /:id` |
| **Analytics & History** | `/api` | `GET /analytics`, `GET /history` |
| **Reports** | `/api/reports` | `GET /summary`, `GET /export/csv`, `GET /export/pdf` |
| **AI Study Planner** | `/api/ai` | `GET /model-info`, `GET /history`, `POST /generate-plan` |
| **Contact Us** | `/api/contact` | `POST /` *(public, rate-limited)* |
| **Study Tips** | `/api/tips` | `GET /daily`, `GET /` |
| **Admin** | `/api/admin` | `GET /stats`, `GET /users`, `GET /users/:id`, `POST /users`, `PUT /users/:id`, `DELETE /users/:id` |

### Common HTTP Status Codes

| Status | Meaning |
| --- | --- |
| `200` / `201` | Request succeeded / resource created |
| `400` | Validation error, malformed payload, or invalid parameters |
| `401` | Missing, expired, or non-OTP-verified JWT |
| `403` | Authenticated user lacks required `admin` role or ownership |
| `404` | Requested resource or endpoint not found |
| `429` | Rate limit, OTP resend cooldown, or duplicate-submission limit exceeded |
| `500` | Unexpected server error |
| `503` | Database, AI microservice, or email provider unavailable/unconfigured |

### Illustrative Request & Response Examples

<details>
<summary>POST /api/auth/login — Step 1 (Triggers OTP Challenge)</summary>

```json
// Request
{
  "email": "student@example.edu",
  "password": "ExamplePassword123!"
}

// Response (200 OK)
{
  "success": true,
  "requiresOtp": true,
  "purpose": "login",
  "otpSessionToken": "<illustrative-otp-session-token>",
  "expiresInSeconds": 300,
  "resendCooldownSeconds": 60,
  "maskedEmail": "st***@example.edu"
}
```

</details>

<details>
<summary>POST /api/tasks — Create Task (Authenticated)</summary>

```json
// Request (Authorization: Bearer <illustrative-jwt>)
{
  "title": "Finish Distributed Systems Lab",
  "description": "Implement Raft log replication tests",
  "priority": "high",
  "dueDate": "2026-12-15"
}

// Response (201 Created)
{
  "success": true,
  "task": {
    "_id": "6756a1b2c3d4e5f607182930",
    "title": "Finish Distributed Systems Lab",
    "priority": "high",
    "completed": false,
    "dueDate": "2026-12-15"
  }
}
```

</details>

<details>
<summary>POST /api/contact — Public Contact Submission</summary>

```json
// Request
{
  "name": "Riya Sharma",
  "email": "riya@example.edu",
  "subject": "Question about Focus Zone exports",
  "message": "Can I export completed focus sessions alongside tasks?"
}

// Response (200 OK)
{
  "success": true,
  "message": "Your message has been sent successfully.",
  "confirmationSent": true
}
```

</details>

---

## AI Smart Study Planner

TaskFlow's AI service (`ai-service/`) is a dedicated **study scheduling and task-duration estimation** microservice (not a conversational chatbot).

### Model Specification

| Property | Implementation (`ai-service/planner.py` & `ai-service/main.py`) |
| --- | --- |
| **Algorithm** | `Ridge` Regression (`alpha=1.0`) |
| **Learning Type** | Supervised Learning |
| **Problem Type** | Regression |
| **ML & API Frameworks** | `scikit-learn` (`1.9.1`), `numpy` (`2.5.5`), `FastAPI` (`0.165.0`) |
| **Minimum Training Samples** | `5` qualifying completed-task observations (`MIN_TRAINING_SAMPLES = 5`) |
| **Qualifying Filter** | `completed_task == True` and `5 <= actual_focus_minutes <= 360` |
| **Cold-Start Strategy** | Deterministic heuristics (`high`: 60m, `medium`: 45m, `low`: 25m + description bonus) |
| **Input Features** | `[priority_weight (1..3), min(len(description), 500)/100, has_due_date (0|1)]` |
| **Target Variable** | Recorded `actual_focus_minutes` |
| **Output** | Estimated task durations (rounded to 5m, clamped 15–240m), deadline risk warnings, and study/break blocks |

### Scheduling & Integration Workflow

1. **Cold-Start vs. ML-Assisted Mode:** When a user has fewer than 5 qualifying completed task observations, `planner.py` uses deterministic priority + description-length heuristics. Once `>= 5` qualifying user observations exist, `Ridge` regression is trained on that user's own history (`ml-assisted` mode).
2. **Prioritization & Block Allocation:** Pending tasks are scored by priority weight, overdue/due-today/upcoming due-date urgency, and single-block fit, then split into Pomodoro study blocks with breaks within `available_minutes`.
3. **Persistence & Service Security:** Express (`services/aiService.js`) calls FastAPI over HTTP with `X-API-Key` (`AI_SERVICE_API_KEY`) and saves generated plans to the `studyplans` MongoDB collection.

---

## Frontend Architecture and UI

- **Apple Liquid Glass Design System & `liquid-gl` (`v3.0.0`):** `frontend/src/index.css` defines theme-aware `--glass-*` surface tokens with `@supports` `backdrop-filter` progressive enhancement and near-opaque fallbacks for unsupported browsers. `LiquidGlassSurface.jsx` lazy-loads `liquid-gl` (`engine: 'auto'`: `WebGPU` → `WebGL2` → `WebGL1` → CSS fallback) with `content: false` so form inputs, header controls, and sidebar links remain crisp and un-rasterized while refracting `.auth-panel-bg`/`.grainient-canvas` on `/login` and `.aurora-bg-layer`/`.aurora-canvas` on `.app-sidebar-pro` and the floating `.topbar-pro` header.
- **Official React Bits WebGL2 Backgrounds:** `Aurora.jsx` (`AuroraBackground.jsx`) renders persistently at `.app-shell` level across authenticated student and admin workspaces; `Grainient.jsx` renders behind the right-side `AuthLayout` panel. Both support `dpr={1}`, `IntersectionObserver` gating, `visibilitychange` pausing when `document.hidden`, `prefers-reduced-motion`, and CSS gradient fallbacks on WebGL2 failure.
- **React Portal Account Menu & Shared Settings:** `SidebarProfileMenu.jsx` renders the floating account menu and right-side account details submenu via `createPortal` into `document.body`. `SettingsPage.jsx` uses `useOptionalTasks()` so both `/settings` (`AppLayout`) and `/admin/settings` (`AdminLayout`) share synchronized Light/Dark theme persistence (`localStorage` key `taskflow_theme`) and logout handling.
- **Notification Drawer & Public Pages:** Topbar bell opens a right-side `NotificationDrawer` with backdrop blur and keyboard focus trapping (`/notifications` redirects cleanly to `/`). Public routes (`/about`, `/features`, `/how-it-works`, `/user-guide`, `/faqs`, `/support`, `/contact`) are registered in `REACT_SPA_ROUTES` inside `server.js` for direct URL access and refreshes.

---

## Repository Structure

```text
TaskFlow/
├── ai-service/                 # Python FastAPI + scikit-learn AI Smart Study Planner
│   ├── main.py                 # FastAPI endpoints (/health, /model-info, /predict-duration, /generate-plan)
│   ├── planner.py              # Ridge regression duration model & heuristic scheduling logic
│   ├── requirements.txt        # Pinned Python dependencies
│   └── tests/test_planner.py   # Python unit & API security tests
├── config/                     # MongoDB (db.js), Redis (redis.js), and Swagger (swagger.js)
├── docs/                       # Postman collections (v1 & v2) and project workflow docs
├── frontend/                   # React 19 + Vite 6 SPA
│   ├── src/
│   │   ├── api/                # API client helpers
│   │   ├── components/         # UI primitives, TaskCard, TaskForm, NotificationDrawer, Aurora, Grainient, LiquidGlassSurface, SidebarProfileMenu, PublicFooter
│   │   ├── context/            # AuthContext, TaskContext, NotificationContext
│   │   ├── layouts/            # AppLayout, AdminLayout, AuthLayout, PublicPageLayout
│   │   └── pages/              # Dashboard, Tasks, Calendar, History, Analytics, Reports, FocusZone, AIPlanner, Settings, Admin, and 7 Public Info Pages
│   └── package.json
├── middleware/                 # JWT/OTP auth, Redis rate limiter, validation, Multer upload, error handler
├── models/                     # 8 Mongoose schemas (User, Task, ActivityLog, FocusSession, Notification, OtpChallenge, StudyPlan, SystemLock)
├── routes/                     # Express API route modules (auth, tasks, focus, notifications, contact, analytics, history, reports, ai, tips, admin)
├── scripts/                    # Regression suites (testPhase9C, testPhase40A, testContactUs, etc.), DB verification, admin setup
├── services/                   # Email providers (Gmail/Brevo/SMTP), OTP, Socket.IO, AI client, reports, deadlines, cache
├── .env.example                # Environment variable template (no secrets)
├── LICENSE                     # MIT License
├── package.json                # Root server scripts and dependencies
└── server.js                   # Express 5 + Socket.IO + SPA server entry point
```

---

## Local Installation and Setup

### Prerequisites

- **Node.js `>= 20.19.0`** (required by `mongoose@^9.11.4`; **Node.js 22 LTS** recommended) and **npm**
- **Python `>= 3.10`** (for `ai-service/`)
- **MongoDB** (local MongoDB or MongoDB Atlas; for Atlas, ensure your current IP address is allowlisted in Atlas Network Access)
- **Redis** *(optional — TaskFlow automatically falls back to single-instance in-memory rate limiting when Redis is unavailable)*

### Setup Steps

1. **Clone the repository and install Node.js dependencies:**

   ```powershell
   git clone https://github.com/aradhyasharma07/TaskFlow.git
   cd TaskFlow
   npm install
   npm --prefix frontend install
   ```

2. **Configure environment variables before building:**

   ```powershell
   Copy-Item .env.example .env
   ```

   Populate `.env` with your `MONGO_URI`, `JWT_SECRET`, `OTP_HMAC_SECRET`, `GOOGLE_CLIENT_ID`, email provider settings (`EMAIL_PROVIDER=gmail` or `smtp`/`brevo`), `CONTACT_RECIPIENT_EMAIL`, and a strong shared `AI_SERVICE_API_KEY` (never commit `.env` or expose secrets).

3. **Create and activate the Python virtual environment (Windows PowerShell):**

   ```powershell
   cd ai-service
   python -m venv venv
   .\venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   ```

4. **Start the FastAPI AI microservice (Terminal 1):**

   ```powershell
   # Inside ai-service/ with venv active and AI_SERVICE_API_KEY set in environment/.env
   $env:AI_SERVICE_API_KEY="your_shared_ai_service_api_key"
   uvicorn main:app --host 0.0.0.0 --port 8000
   ```

5. **Build the React production frontend and start the Express server (Terminal 2, from repo root):**

   ```powershell
   npm run build:react
   npm start
   ```

   - **Local Application:** `http://localhost:3000`
   - **Local Swagger API Docs:** `http://localhost:3000/api-docs`

6. **Optional — Frontend Hot-Reload Development:**

   Run the Express backend and Vite dev server in separate terminals:

   ```powershell
   # Terminal A (backend with nodemon)
   npm run dev

   # Terminal B (Vite dev server)
   npm run dev:react
   ```

---

## Environment Variable Configuration

See [.env.example](./.env.example) for the complete template. Never commit `.env` or expose server-side secrets to `frontend/`.

| Group | Variables | Purpose |
| --- | --- | --- |
| **Server** | `PORT`, `NODE_ENV`, `CORS_ORIGIN` | HTTP port, environment mode, and allowed origins |
| **Database** | `MONGO_URI`, `MONGO_TIMEOUT_MS`, `MONGO_TEST_URI` | Required MongoDB connection string and isolated test URI |
| **JWT & Sessions** | `JWT_SECRET`, `JWT_EXPIRES_IN`, `SESSION_SECRET` | JWT signing and session secret |
| **OTP Security** | `OTP_HMAC_SECRET`, `OTP_EXPIRY_MINUTES`, `OTP_MAX_ATTEMPTS`, `OTP_RESEND_COOLDOWN_SECONDS` | HMAC OTP hashing, expiry, and lockout controls |
| **Google OAuth** | `GOOGLE_CLIENT_ID` | Google Identity Services Web Client ID |
| **Email Provider** | `EMAIL_PROVIDER` (`smtp` \| `brevo` \| `gmail`) | Selects active transactional email provider |
| **Gmail API** | `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`, `GMAIL_SENDER_EMAIL`, `GMAIL_SENDER_NAME` | Production HTTPS email delivery via Gmail REST API |
| **Brevo / SMTP** | `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | Alternative HTTPS and local SMTP providers |
| **Contact Form** | `CONTACT_RECIPIENT_EMAIL` | Target inbox for `POST /api/contact` submissions |
| **Redis (Optional)** | `REDIS_URL`, `REDIS_TIMEOUT_MS` | Upstash / local Redis caching and rate limiting |
| **AI Service** | `AI_SERVICE_URL`, `AI_SERVICE_API_KEY`, `AI_SERVICE_TIMEOUT_MS` | Express-to-FastAPI URL, shared key, and timeout |
| **Uploads** | `MAX_FILE_SIZE_MB`, `UPLOAD_DIR` | Multer attachment limit (default `2` MB) and folder |

---

## Testing and Verification

### Resource-Wise Jest Assessment Suite (15 Tests)

TaskFlow's Jest assessment suite tests request-body validation and normalization in `middleware/validate.js` across three independent resources using mocked Express `req`, `res`, and `next` objects:

| Resource | Number of Assessment Tests |
| --- | ---: |
| Registration | 5 |
| Login | 5 |
| Task Management | 5 |
| Total | 15 |

- **Run all 15 assessment tests:** `npm test`
- **Run by resource (5 tests each):** `npm run test:registration`, `npm run test:login`, `npm run test:tasks`
- **Run a single test case by ID:** `npm test -- -t "REG01"`, `npm test -- -t "LOG02"`, `npm test -- -t "TASK03"` (works for `REG01`–`REG05`, `LOG01`–`LOG05`, `TASK01`–`TASK05`)
- **Coverage & Watch:** `npm run test:coverage`, `npm run test:watch`
- **Existing Auth/OTP Regression Suite (10 tests, `tests/authValidation.test.js`):** `npm run test:regression`
- **Combined Assessment + Regression (25 tests):** `npm run test:all`
- **Full Report:** See [Jest Testing Report](documentation/JEST_TESTING_REPORT.md).

> **Scope Note:** These isolated Jest middleware tests verify input validation and normalization only; they do not constitute complete registration, login, database CRUD, or end-to-end API testing.

### Automated Test Suites in Repository

| Suite | Command | Scope & Type |
| --- | --- | --- |
| **Jest Assessment Suites** | `npm test` / `npm run test:coverage` | 15 mocked Jest unit tests across `tests/registration.test.js`, `tests/login.test.js`, and `tests/taskManagement.test.js`; see [Jest Testing Report](documentation/JEST_TESTING_REPORT.md) |
| **Jest Auth Regression Suite** | `npm run test:regression` / `npm run test:all` | Existing 10 mocked unit tests in `tests/authValidation.test.js` (`TC01`–`TC10`) |
| **Consolidated Regression Runner (Unit-Only)** | `node scripts/testPhase9C.js --unit-only` | Unit & security checks (Phases 7, 8, 8A, 8B, 9A), Python `unittest`, React production build |
| **Consolidated Regression Runner (Full Local)** | `node scripts/testPhase9C.js` | Full integration against isolated `taskflow_test_verify` DB + DNS SRV setup |
| **Email Providers (Mocked)** | `node scripts/testPhase40A.js` | Mocked SMTP, Brevo HTTPS, and Gmail REST API OAuth/MIME tests (8 cases) |
| **Contact Us Endpoint (Mocked)** | `node scripts/testContactUs.js` | Mocked `POST /api/contact` validation, rate limit, duplicate guard, and delivery tests (8 cases) |
| **Python AI Planner Tests** | `cd ai-service && python -m unittest discover -s tests -v` | Heuristic/ML planner, API key enforcement, and validation tests |
| **Database Connectivity & CRUD** | `node scripts/verifyDatabase.js` | Isolated `taskflow_test_verify` connection, CRUD, and reconnection checks |

### Recorded Verification Evidence

- **Mocked Unit Suites & Production Build (Executed in Prior Sessions):** `scripts/testPhase40A.js` (8/8 passed), `scripts/testContactUs.js` (8/8 passed), and `npm run build:react` passed in prior feature commits; `liquidGL` WebGPU login card, public footer, and `/contact` UI validation were also verified via local Vite preview.
- **Historical Integration & Production Verification Observations:** Prior project verification recorded passing isolated MongoDB CRUD and reconnection checks, production `GET /api/status` (`200`), confirmed production MongoDB Atlas and Upstash Redis connectivity, `GET /api/tasks` returning `401` unauthenticated and `200` authenticated, and verified welcome email and OTP email delivery.
- **Pending Live Checks:** Live end-to-end `POST /api/contact` delivery to `CONTACT_RECIPIENT_EMAIL` and live authenticated browser verification of the latest floating Liquid Glass workspace header/sidebar and `/admin/settings` on Render remain pending manual verification.

---

## Deployment Architecture

| Component | Platform | Notes |
| --- | --- | --- |
| **React Frontend + Express 5 Backend** | Render (`taskflow-bzna.onrender.com`) | Same-origin Web Service: `npm install && npm --prefix frontend install && npm run build:react` -> `npm start` |
| **FastAPI AI Microservice** | Separate Render Web Service (`taskflow-ai-9kf9.onrender.com`) | `pip install -r requirements.txt` -> `uvicorn main:app --host 0.0.0.0 --port $PORT` |
| **Database** | MongoDB Atlas | Persistent document store (`MONGO_URI`) |
| **Cache & Rate Limiting** | Upstash Redis | `rediss://` TLS connection (`REDIS_URL`) |
| **Production Email Provider** | Gmail REST API (`EMAIL_PROVIDER=gmail`) | Integrated over HTTPS (`gmail.googleapis.com`) to bypass cloud host outbound SMTP port restrictions; `brevo` and `smtp` remain supported in code |
| **Source Control** | GitHub | `aradhyasharma07/TaskFlow` |

- **Health Check Paths:** `/api/health` (Express liveness) and `/health` (FastAPI liveness).
- **Required Render Environment Variables:** `MONGO_URI`, `JWT_SECRET`, `OTP_HMAC_SECRET`, `GOOGLE_CLIENT_ID`, `EMAIL_PROVIDER=gmail`, `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`, `GMAIL_SENDER_EMAIL`, `CONTACT_RECIPIENT_EMAIL`, `REDIS_URL`, `AI_SERVICE_URL`, `AI_SERVICE_API_KEY`, `CORS_ORIGIN`.

---

## Known Limitations

- **Render Free-Tier Cold Starts:** Inactive Render web services sleep and require 30–60 seconds to wake on the first request.
- **Ephemeral Local Attachment Storage:** Multer writes uploaded task attachments to local `uploads/` storage, which is cleared when free-tier cloud containers restart or redeploy.
- **Gmail OAuth Testing Mode Expiry:** In Google Cloud External Testing mode, `GMAIL_REFRESH_TOKEN` expires after **7 days** and must be re-issued until the OAuth app is published.
- **Redis In-Memory Fallback:** When `REDIS_URL` is unset or unreachable, rate limiting falls back to single-instance memory and caching is bypassed.
- **AI Cold-Start Threshold:** Ridge regression requires at least `5` qualifying completed tasks with `5–360` focus minutes per user; below that threshold, transparent heuristics are used.
- **WebGPU / WebGL2 Browser Support:** Advanced `liquid-gl` (`WebGPU`), `Aurora`, and `Grainient` visual effects depend on browser GPU/WebGL2 support and fall back to CSS styling when unavailable or when `prefers-reduced-motion` is enabled.

---

## Future Roadmap

- Password recovery / Forgot Password workflow
- Editable user profiles
- Weekly study goals tracking
- Recurring tasks
- Permanent cloud object storage (e.g., S3) for task attachments
- Mobile application
- Institutional calendar and LMS integration
- Collaborative task management
- Expanded AI duration estimation with richer historical features
- Automated database backups and enhanced production monitoring/scalability

---

## Team and Contributors

- **Aradhya Sharma** (Repository Maintainer) — [https://github.com/aradhyasharma07](https://github.com/aradhyasharma07)
- **Aaryan Chhabra** — [https://github.com/Chhabra-hash](https://github.com/Chhabra-hash)
- **Gunit Batra** — [https://github.com/Gunit12345-crypto](https://github.com/Gunit12345-crypto)


---

## License

This project is licensed under the **MIT License** — see the [LICENSE](./LICENSE) file for details.

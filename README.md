# TaskFlow

**A full-stack student task management and productivity platform with real-time notifications, Pomodoro focus tracking, analytics, PDF/CSV reporting, and an AI Smart Study Planner.**

[![Live Demo](https://img.shields.io/badge/Live%20App-taskflow--bzna.onrender.com-4F46E5?style=flat-square)](https://taskflow-bzna.onrender.com)
[![License: MIT](https://img.shields.io/badge/License-MIT-10B981?style=flat-square)](./LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-Express%205-339933?style=flat-square&logo=node.js&logoColor=white)](https://expressjs.com/)
[![React](https://img.shields.io/badge/React-19%20%2B%20Vite-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose-47A248?style=flat-square&logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![FastAPI](https://img.shields.io/badge/AI%20Service-FastAPI%20%2B%20scikit--learn-009688?style=flat-square&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Socket.IO](https://img.shields.io/badge/Realtime-Socket.IO-010101?style=flat-square&logo=socket.io&logoColor=white)](https://socket.io/)

**Live Application:** [https://taskflow-bzna.onrender.com](https://taskflow-bzna.onrender.com)  
**Repository:** [https://github.com/aradhyasharma07/TaskFlow](https://github.com/aradhyasharma07/TaskFlow)

---

## Overview

TaskFlow is a full-stack student productivity web application designed to organize coursework, deadlines, focus sessions, and study schedules in one workspace. It pairs a React 19 single-page application with an Express 5 REST and Socket.IO backend, MongoDB persistence, optional Redis caching and rate limiting, and a standalone Python FastAPI microservice for study schedule generation.

---

## Key Features

- **Apple Liquid Glass UI & GPU Rendering (`liquid-gl` v3.0.0):** Restrained Apple-inspired CSS glass design system (`--glass-bg`, `--glass-blur`, `--glass-border`, `--glass-highlight`) across cards, modals, notification drawer, account menu, and public pages, combined with `liquid-gl` (`v3.0.0`) GPU-rendered frosted glass (`WebGPU` with automatic `WebGL2` / `WebGL1` / CSS `backdrop-filter` fallback) on the `/login` card over Grainient and on the floating student/admin sidebars and headers over Aurora.
- **Global Official React Bits Aurora Background:** Persistent animated WebGL2 Aurora background (`Aurora.jsx` / `Aurora.css`) rendered across the entire authenticated student and admin workspace (including Settings) in both light and dark modes, with smooth wave motion, intro reveal, cursor interaction, `prefers-reduced-motion` support, automatic pausing when the browser tab is hidden, and a CSS gradient fallback if WebGL2 fails.
- **Grainient Authentication Background:** Official React Bits WebGL2 Grainient background (`Grainient.jsx` / `Grainient.css`) rendered behind the right-side authentication panel across the shared Login, Registration, and OTP layout (`AuthLayout`), matching TaskFlow's indigo/blue/violet palette with interactive cursor stirring, click swirl, light/dark theme adaptation, `prefers-reduced-motion` support, and a CSS gradient fallback on WebGL2 failure (leaving the left promotional panel unchanged).
- **Public Footer & Informational Pages:** Full-width, responsive four-column public footer (`PublicFooter.jsx`) placed below the split-screen authentication layout and across all public routes (two-column on tablet, stacked on mobile), with Light/Dark theme support, functional navigation and repository resource links, an MIT License bottom bar, and reduced-motion-aware `Back to top` smooth scrolling. Includes seven public routes accessible without login (`/about`, `/features`, `/how-it-works`, `/contact` with a functional Contact Us form backed by `POST /api/contact`, Gmail/Brevo/SMTP delivery, and visitor confirmation emails, `/user-guide`, `/faqs` with an interactive accordion, and `/support`).
- **Responsive Collapsible Sidebar & Minimal Header:** Compact, rounded, grouped sidebar inspired by React Bits App Sidebar 1 (`236px` expanded, `72px` collapsed icon-only with tooltips, collapse control above the footer, and mobile slide-in drawer) paired with a minimal topbar containing page breadcrumbs, title, mobile navigation trigger, and the notification bell.
- **Floating Account Menu & Shared Settings:** ChatGPT-style React portal-based floating account menu above the bottom sidebar profile trigger (`SidebarProfileMenu.jsx`) with a right-side account details submenu showing the signed-in user's registered email, avatar, role, and active checkmark, plus direct `Settings` (navigating to `/settings` in the Student Workspace or `/admin/settings` in the Admin Workspace, alongside `Student Workspace` for admins) and `Log out` actions. The shared `SettingsPage.jsx` displays verified account details (name, email, sign-in method, role, and OTP verification status), synchronized Light/Dark theme selection (`localStorage` + `App.jsx` state), and a dedicated `Log out` button.
- **Real-Time Notification Drawer:** Topbar bell badge synchronized over Socket.IO that opens a right-side slide-over drawer with background blur, unread counts, All/Unread filtering, mark-as-read, mark-all-as-read, delete actions, keyboard focus trapping, and backward-compatible `/notifications` routing.
- **Task Management & Attachments:** Create, filter, search, complete, edit, and delete user-isolated tasks with priorities, due dates, and file attachments (`multer`).
- **Calendar & Activity History:** Interactive deadline calendar view and persistent audit trail of task, focus, and account events.
- **Focus Zone (Pomodoro):** Configurable focus and break timer that records completed study sessions to MongoDB and triggers completion notifications.
- **Analytics & Reports:** Productivity metrics and downloadable summary exports in formula-safe CSV and PDF (`pdfkit`) formats.
- **AI Smart Study Planner:** Dedicated FastAPI + `scikit-learn` microservice that estimates task durations and generates prioritized study blocks from pending tasks and focus history.
- **Authentication & Role-Based Admin Panel:** Email/password registration, Google Sign-In, mandatory 6-digit email OTP verification, welcome emails, and a role-protected Admin Workspace (`/admin`, `/admin/users`, and `/admin/settings`) for user management, system metrics, and admin settings.

---

## Technology Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, React Router v7, Vite 6, Tailwind CSS v4, Lucide React, `liquid-gl` v3.0.0, Axios, Socket.IO Client |
| **Backend** | Node.js, Express 5, Mongoose (MongoDB), Socket.IO, Helmet, CORS, Multer, PDFKit |
| **Auth & Email** | JWT (`jsonwebtoken`), `bcryptjs`, `google-auth-library`, Nodemailer (SMTP), Brevo HTTPS API, Gmail REST API |
| **Caching & Rate Limiting** | Redis (`ioredis`) with automatic in-memory fallback |
| **AI Microservice** | Python, FastAPI, Uvicorn, Pydantic, `scikit-learn` (`Ridge` regression) |
| **API Documentation** | OpenAPI / Swagger UI (`swagger-ui-express`), Postman Collection |

---

## Frontend Architecture & UI Details

- **WebGL2 Aurora & CSS Fallback:** `Aurora.jsx` implements the official React Bits WebGL2 shader (`Oklab`/`Oklch` color ramp) with `dpr={1}`, `IntersectionObserver` visibility gating, `visibilitychange` pausing when `document.hidden` is true, `prefers-reduced-motion` detection, and an automatic CSS gradient fallback (`aurora-fallback-light` / `aurora-fallback-dark`) if WebGL2 initialization fails or context is lost. `AuroraBackground.jsx` mounts a single persistent canvas per workspace layout (`AppLayout` and `AdminLayout`) at `.app-shell` level inside `.aurora-bg-layer` (`position: fixed; inset: 0; pointer-events: none;`), spanning behind both the sidebar and workspace content.
- **Liquid Glass System & `liquid-gl` v3.0.0:** `index.css` defines theme-aware `--glass-*` tokens with `@supports` `backdrop-filter` progressive enhancement and near-opaque fallbacks for unsupported browsers. `LiquidGlassSurface.jsx` lazy-loads `liquid-gl` (`engine: 'auto'`: `WebGPU` → `WebGL2` → `WebGL1` → CSS fallback) with `content: false` so form inputs, header controls, and sidebar links remain crisp and un-rasterized, refracting `.auth-panel-bg` / `.grainient-canvas` on `/login` and `.aurora-bg-layer` / `.aurora-canvas` on `.app-sidebar-pro` and the floating `.topbar-pro` header, while respecting `prefers-reduced-motion` and releasing GPU resources on unmount.
- **WebGL2 Grainient Auth Panel & Fallback:** `Grainient.jsx` and `Grainient.css` render the official React Bits two-pass WebGL2 Grainient shader inside `AuthLayout`'s right-side `.auth-panel-bg` layer (`z-index: 0; pointer-events: none`) behind the centered Login, Registration, and OTP form card, supporting `dpr={1}`, `lightMode` theme adaptation, `prefers-reduced-motion`, hidden-tab pausing, and `.grainient-fallback-light` / `.grainient-fallback-dark` on WebGL2 failure.
- **React Portal Account Menu & Shared Settings:** `SidebarProfileMenu.jsx` renders the floating account menu and right-side account details submenu into `document.body` via `createPortal`, preventing clipping from sidebar scrolling and ensuring proper layering above Aurora while supporting pointer-bridge hover, outside-click dismissal, `Escape`, and arrow-key navigation. `SettingsPage.jsx` uses `useOptionalTasks()` from `TaskContext.jsx` so the same Settings page renders safely inside both `/settings` (`AppLayout`) and the role-protected `/admin/settings` (`AdminLayout`) route.
- **Responsive Layouts & Theme Persistence:** Desktop (`236px` expanded / `72px` collapsed) and mobile (`<= 768px` drawer) layouts share theme-matched CSS custom properties toggled via `data-theme="light" | "dark"` in Settings, synchronized across Student and Admin workspaces via `App.jsx` state and persisted in `localStorage` (`taskflow_theme`).
- **Public Pages & Express SPA Routing:** `PublicPageLayout.jsx` and `PublicFooter.jsx` provide consistent Light/Dark public navigation and informational pages (`/about`, `/features`, `/how-it-works`, `/contact`, `/user-guide`, `/faqs`, `/support`), all registered in `REACT_SPA_ROUTES` inside `server.js` so direct URL access and browser refreshes work seamlessly in production.

---

## System Architecture

```mermaid
flowchart LR
    Client["React 19 SPA (Vite)"] -->|HTTPS REST / WebSocket| Express["Express 5 + Socket.IO Server"]
    Express -->|Mongoose ODM| Mongo[("MongoDB")]
    Express -->|Cache & Lua Rate Limit| Redis[("Redis (Optional)")]
    Express -->|X-API-Key HTTP| AI["FastAPI AI Planner Service"]
    Express -->|SMTP / Brevo / Gmail API| Email["Email Delivery Providers"]
    Express -->|Token Verification| Google["Google OAuth 2.0"]
```

---

## Repository Structure

```text
TaskFlow/
├── ai-service/                 # Python FastAPI + scikit-learn study planner microservice
│   ├── main.py                 # FastAPI endpoints (/health, /model-info, duration & plan APIs)
│   ├── planner.py              # Ridge regression duration model & heuristic scheduling logic
│   └── requirements.txt        # Python dependencies
├── config/                     # Database, Redis, and Swagger/OpenAPI configuration
├── docs/                       # Postman collections and architecture documentation
├── frontend/                   # React 19 + Vite SPA
│   ├── src/
│   │   ├── api/                # API client helpers
│   │   ├── components/         # UI primitives, TaskCard, TaskForm, NotificationDrawer, Aurora (.jsx/.css), Grainient (.jsx/.css), LiquidGlassSurface, SidebarProfileMenu, PublicFooter
│   │   ├── context/            # AuthContext, TaskContext, NotificationContext
│   │   ├── layouts/            # AppLayout, AdminLayout, AuthLayout, PublicPageLayout
│   │   └── pages/              # Dashboard, Tasks, Calendar, Focus, Analytics, Reports, AI Planner, Admin, Public Info Pages (About, Features, HowItWorks, UserGuide, Faqs, Support, Contact)
│   └── package.json
├── middleware/                 # JWT/OTP auth, rate limiting, validation, upload, error handling
├── models/                     # Mongoose schemas (User, Task, FocusSession, Notification, StudyPlan, etc.)
├── routes/                     # Express API route modules (auth, tasks, focus, notifications, contact, analytics, reports, ai, admin)
├── scripts/                    # Verification, unit tests (testPhase40A, testContactUs), admin setup, migration, and cleanup utilities
├── services/                   # Email providers, OTP, Socket.IO, AI client, reports, deadlines, cache
├── .env.example                # Environment variable template
├── LICENSE                     # MIT License
├── package.json                # Root server scripts and dependencies
└── server.js                   # Express + Socket.IO entry point
```

---

## Local Installation

### Prerequisites

- **Node.js** 18+ and **npm**
- **Python** 3.10+ (for the AI Smart Study Planner service)
- **MongoDB** (local instance or MongoDB Atlas)
- **Redis** *(optional — the server automatically falls back to in-memory rate limiting and uncached reads when Redis is unavailable)*

### Setup Steps

1. **Clone the repository and install Node.js dependencies:**

   ```bash
   git clone https://github.com/aradhyasharma07/TaskFlow.git
   cd TaskFlow
   npm install
   npm --prefix frontend install
   ```

2. **Build the React frontend bundle:**

   ```bash
   npm run build:react
   ```

3. **Install Python dependencies for the AI microservice:**

   ```bash
   cd ai-service
   pip install -r requirements.txt
   cd ..
   ```

4. **Configure environment variables:**

   Copy `.env.example` to `.env` and populate the required values (see below).

5. **Run the services locally:**

   In terminal 1 (AI microservice):

   ```bash
   cd ai-service
   uvicorn main:app --host 0.0.0.0 --port 8000
   ```

   In terminal 2 (Express API + React SPA at `http://localhost:3000`):

   ```bash
   npm start
   ```

   For frontend hot-reload development alongside the backend:

   ```bash
   npm run dev
   npm run dev:react
   ```

---

## Environment Variable Configuration

Create a `.env` file from `.env.example` and never commit it to version control.

| Variable Group | Key Variables | Purpose |
| --- | --- | --- |
| **Server** | `PORT`, `NODE_ENV`, `CORS_ORIGIN` | Port binding, environment mode, and allowed CORS origins |
| **Database** | `MONGO_URI`, `MONGO_TIMEOUT_MS` | Required MongoDB connection string and timeout |
| **JWT & Sessions** | `JWT_SECRET`, `JWT_EXPIRES_IN`, `SESSION_SECRET` | Token signing and session configuration |
| **OTP Security** | `OTP_HMAC_SECRET`, `OTP_EXPIRY_MINUTES`, `OTP_MAX_ATTEMPTS`, `OTP_RESEND_COOLDOWN_SECONDS` | HMAC-hashed OTP generation, verification limits, and lockouts |
| **Google Sign-In** | `GOOGLE_CLIENT_ID` | Google OAuth Web Client ID for sign-in verification |
| **Email Provider** | `EMAIL_PROVIDER` (`smtp` \| `brevo` \| `gmail`) | Selects Nodemailer SMTP, Brevo HTTPS API, or Gmail REST API |
| **SMTP** | `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM_NAME` | Used when `EMAIL_PROVIDER=smtp` |
| **Brevo API** | `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME`, `BREVO_TIMEOUT_MS` | Used when `EMAIL_PROVIDER=brevo` |
| **Gmail API** | `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`, `GMAIL_SENDER_EMAIL` | Used when `EMAIL_PROVIDER=gmail` |
| **Contact Form** | `CONTACT_RECIPIENT_EMAIL` | Target support inbox for `POST /api/contact` submissions |
| **Redis (Optional)** | `REDIS_URL`, `REDIS_TIMEOUT_MS` | Enables distributed rate limiting and caching when configured |
| **AI Service** | `AI_SERVICE_URL`, `AI_SERVICE_API_KEY`, `AI_SERVICE_TIMEOUT_MS` | Express-to-FastAPI integration and shared `X-API-Key` |
| **Uploads** | `MAX_FILE_SIZE_MB`, `UPLOAD_DIR` | Multer attachment size limit and directory |

---

## API Documentation

Interactive Swagger UI is served at `/api-docs` (OpenAPI JSON at `/api-docs.json`), and a Postman collection is available at [docs/TaskFlow_v2_API.postman_collection.json](./docs/TaskFlow_v2_API.postman_collection.json).

| Prefix | Highlights |
| --- | --- |
| `/api/health`, `/api/ready`, `/api/status` | Service liveness, readiness, and status checks |
| `/api/auth` | `POST /register`, `POST /login`, `POST /google`, `POST /verify-otp`, `POST /resend-otp`, `GET /me` |
| `/api/tasks` | `GET /`, `GET /stats`, `GET /:id`, `POST /`, `PUT /:id`, `DELETE /:id`, `POST /:id/upload`, `GET /:id/attachment` |
| `/api/focus` | `GET /sessions`, `GET /stats`, `POST /sessions` |
| `/api/notifications` | `GET /`, `GET /unread-count`, `PATCH /read-all`, `PATCH /:id/read`, `DELETE /:id` |
| `/api/analytics` | `GET /` — User productivity statistics |
| `/api/history` | `GET /` — Paginated user activity log |
| `/api/reports` | `GET /summary`, `GET /export/csv`, `GET /export/pdf` |
| `/api/ai` | `GET /model-info`, `GET /history`, `POST /generate-plan` |
| `/api/tips` | `GET /daily`, `GET /` — Study tips |
| `/api/contact` | `POST /` — Public rate-limited Contact Us submission (notifies `CONTACT_RECIPIENT_EMAIL` with `Reply-To` and sends a plain-text summary confirmation to the visitor) |
| `/api/admin` | `GET /stats`, `GET /users`, `GET /users/:id`, `POST /users`, `PUT /users/:id`, `DELETE /users/:id` |

---

## Security Features

- **Mandatory Two-Step OTP Verification:** Account logins and registrations issue an intermediate challenge and require a 6-digit email OTP (stored as an HMAC hash in MongoDB with attempt limits, resend cooldowns, and temporary lockouts) before issuing an `otpVerified: true` JWT.
- **Password & OAuth Hardening:** Passwords are hashed with `bcryptjs`, and Google Sign-In tokens are verified server-side via `google-auth-library`.
- **HTTP & Input Protection:** Configured with `helmet` security headers, strict `CORS_ORIGIN` allowlisting, request validation middleware, and formula-injection sanitization on CSV exports.
- **Rate Limiting:** Atomic Redis Lua rate limiters protect authentication, contact form, AI generation, and report export routes, with an automatic in-memory fallback when Redis is offline.
- **Contact Form Anti-Spam & Email Safety:** `POST /api/contact` enforces 16 KB body size limits, field length and email format validation, header-injection checks, HTML-escaped email bodies, duplicate-submission fingerprinting (2-minute window), and per-visitor confirmation email cooldowns without impersonating the sender (`Reply-To` only).
- **Transactional Admin Operations:** Admin user updates and deletions use MongoDB ACID transactions coordinated through `SystemLock`.

---

## AI Smart Study Planner

The `ai-service/` microservice (`FastAPI` + `scikit-learn`) accepts a student's pending tasks, available study minutes, preferred block length, break duration, and past focus observations:

1. **Duration Estimation:** When sufficient completed task and focus history observations are available (`MIN_TRAINING_SAMPLES`), a `Ridge` regression model trained on the user's observations assists in estimating task durations; otherwise, it falls back to deterministic priority- and description-based heuristics.
2. **Schedule Generation:** Tasks are prioritized by urgency, due date proximity, and priority level, then split into Pomodoro-aligned study blocks with breaks fitting the requested time window.
3. **Persistence:** Generated study plans are saved in MongoDB (`StudyPlan`) and can be reviewed in the AI Planner history panel.

---

## Deployment Architecture

TaskFlow is deployed on **Render** (`https://taskflow-bzna.onrender.com`):

- **Web Service:** Node.js / Express 5 server builds and serves the static React SPA (`frontend/dist`), REST API, and Socket.IO server from a single origin.
- **Database:** MongoDB Atlas stores users, tasks, OTP challenges, activity logs, focus sessions, notifications, and study plans.
- **Email Delivery:** Supports HTTPS transactional email providers (**Brevo** and **Gmail REST API**) in addition to SMTP so OTP, welcome, and Contact Us emails (targeting `CONTACT_RECIPIENT_EMAIL`) work reliably on PaaS hosts that restrict outbound SMTP ports.
- **AI Service:** Runs the `ai-service/` FastAPI application over HTTP authenticated with `AI_SERVICE_API_KEY`.

---

## Known Limitations

- **Render Free-Tier Cold Starts:** Services deployed on Render's free tier sleep after periods of inactivity, causing an initial cold-start delay on the first request.
- **Ephemeral Local Attachment Storage:** Task attachments uploaded via `multer` are stored on the local `uploads/` filesystem; on ephemeral cloud containers such as Render's free tier, uploaded files are lost on service restarts or redeployments.
- **Gmail OAuth Testing Mode Expiry:** If Google Cloud OAuth is kept in External Testing mode, the `GMAIL_REFRESH_TOKEN` expires after **7 days** and must be re-issued until the OAuth app is published.
- **Redis Fallback Mode:** When `REDIS_URL` is unset or Redis is unreachable, TaskFlow falls back to in-memory rate limiting and bypasses Redis caching, which is single-instance only.

---

## Future Roadmap

- Forgot Password flow
- Editable User Profile
- Weekly Study Goals
- Recurring Tasks
- Permanent cloud attachment storage (e.g., S3 / object storage)

---

## Author & Maintainer

Maintained by **Aradhya Sharma** ([GitHub](https://github.com/aradhyasharma07)).  
Contributors: Aradhya, Aaryan, and Gunit.

---

## License

This project is licensed under the **MIT License** — see the [LICENSE](./LICENSE) file for details.

# TaskFlow — Student Task Management System

TaskFlow is a full-stack student productivity platform built with **React + Vite**, **Node.js + Express 5**, **MongoDB + Mongoose**, **Redis**, **Socket.IO**, and a **Python FastAPI + Scikit-Learn** AI Smart Study Planner microservice.

---

## Architecture Overview

- **Unified Frontend (`frontend/`):** React 19 + React Router SPA served at `/` and `/app` with Light/Dark themes, Lucide icons, Axios & Fetch API clients, and Tailwind CSS v4 utilities.
- **Backend API (`server.js`, `routes/`, `services/`, `models/`, `middleware/`):**
  - **Authentication & Security:** Email/password & Google Sign-In (`google-auth-library`), mandatory 6-digit email OTP (`services/otpService.js`), welcome email delivery (`services/welcomeEmailService.js`), OTP-verified JWTs (`otpVerified: true`), Helmet CSP, CORS allowlist, and atomic Redis Lua rate limiting.
  - **Student Workspace:** User-isolated Task CRUD + Multer attachments (`routes/taskRoutes.js`), Academic Calendar, persistent Activity History, Productivity Analytics, CSV/PDF Reports (`pdfkit`, formula-safe CSV), Focus Zone (Pomodoro), and real-time Socket.IO Notifications.
  - **AI Smart Study Planner (`ai-service/`):** Independent FastAPI + Uvicorn + Scikit-Learn (`Ridge` regression) microservice secured by `X-API-Key`.
  - **Administration:** Role-based Admin Dashboard & User Management (`routes/adminRoutes.js`) serialized with MongoDB ACID transactions (`models/SystemLock.js`).
  - **API Docs:** Interactive Swagger UI at `/api-docs` and Postman collection in `docs/TaskFlow_v2_API.postman_collection.json`.

---

## Local Setup

### 1. Prerequisites
- **Node.js** >= 18 and **npm**
- **Python** >= 3.10 (for `ai-service/`)
- **MongoDB** (local or MongoDB Atlas)
- **Redis** *(optional — falls back safely to in-memory rate limiting when offline)*

### 2. Install & Build
```powershell
npm install
npm --prefix frontend install
npm run build:react
```

For the Python AI microservice:
```powershell
cd ai-service
pip install -r requirements.txt
```

### 3. Environment Configuration
Copy `.env.example` to `.env` and fill in your `MONGO_URI`, `JWT_SECRET`, `OTP_HMAC_SECRET`, `GOOGLE_CLIENT_ID`, `SMTP_*`, and `AI_SERVICE_API_KEY` values.

### 4. Run Locally
```powershell
# Terminal 1: Start Python AI Microservice
cd ai-service
uvicorn main:app --host 0.0.0.0 --port 8000

# Terminal 2: Start Express Server (serves API + React SPA at http://localhost:3000)
npm start
```

---

## Verification Commands

```powershell
# Safe unit-only regression suite + Python tests + React production build
node scripts/testPhase9C.js --unit-only

# Full local integration suite against isolated taskflow_test_verify DB
node scripts/testPhase9C.js

# Standalone Node.js academic scripts
npm run demo:all
```

For full 60-lecture CHO syllabus mapping (`24CAI0303`), see [docs/CHO_COVERAGE.md](docs/CHO_COVERAGE.md).

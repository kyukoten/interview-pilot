# InterviewPilot

[![CI](https://github.com/kyukoten/interview-pilot/actions/workflows/ci.yml/badge.svg)](https://github.com/kyukoten/interview-pilot/actions/workflows/ci.yml)
![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933)
![React](https://img.shields.io/badge/React-19-61DAFB)
![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-47A248)
![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)

Full-stack AI interview preparation and ATS resume analytics platform built with **React 19**, **Vite**, **SCSS**, **Node.js**, **Express 5**, **MongoDB/Mongoose**, and **Google Gemini (`@google/genai`)** with structured Zod JSON schemas and multi-model fallbacks.

---

## Standout Features

### 1. Interactive Mock Interview Simulator & AI STAR Grader
- Practice mode for technical and behavioral interview questions with a stopwatch timer, **voice dictation** (Web Speech API), and **persisted practice history** in MongoDB.
- STAR framework evaluation (**Situation**, **Task**, **Action**, **Result**) with a 0-100 score, strengths, targeted improvements, and a revised sample answer.

### 2. Deep ATS Resume Analytics & Keyword Matrix
- Multi-factor breakdown across **Keyword Alignment**, **Technical Skills**, **Soft Skills & Impact**, and **Experience & Scope**.
- Matched vs. missing keyword tags plus actionable resume-tailoring recommendations.

### 3. In-Memory PDF Parsing & LaTeX-Style Tailored Resume Export
- Streams uploaded PDFs (up to 5 MB, PDF MIME validated) in memory via `multer` and extracts text with `pdf-parse`.
- Renders a classic academic LaTeX-style A4 resume PDF from structured JSON via hardened headless Puppeteer (with system Chrome fallback) and caches structured resume data on the report (`?refresh=true` to regenerate).

### 4. Light / Dark Editorial Workspace & Report Management
- Crisp paper-and-ink light theme and warm obsidian dark theme (`localStorage`-persisted, OS-preference default).
- Split-screen auth, sidebar workspace with quick report switching and **owner-scoped report deletion**, and sticky tabbed report reader.

### 5. Authentication & Security Hardening
- Password hashing with `bcryptjs` (10 salt rounds) and JWT auth delivered via `httpOnly`, `SameSite=Lax` cookies (`Secure` in production).
- Token revocation via a MongoDB blacklist collection with a 24-hour TTL index (`expireAfterSeconds: 86400`).
- Owner-scoped queries (`_id` + `user`) on report reads and PDF exports to prevent IDOR.

---

## Tech Stack

- **Frontend:** React 19, Vite, React Router v7, Axios, SCSS
- **Backend:** Node.js, Express 5, Mongoose, Multer, `pdf-parse`, Puppeteer, Zod
- **AI:** `@google/genai` with Zod-to-JSON-Schema structured outputs and model fallback order
- **Database:** MongoDB Atlas
- **Auth & Security:** `helmet`, `express-rate-limit`, `bcryptjs`, JWT in `httpOnly` cookies, MongoDB TTL token blacklist with unique index, owner-scoped IDOR checks, and HTML sanitization + blocked network/JS execution inside Puppeteer.
- **CI:** GitHub Actions (`.github/workflows/ci.yml` — backend syntax check across all `.js` files + frontend `vite build`)

---

## Project Structure

```text
interview-pilot/
├── .github/workflows/ci.yml
├── Backend/
│   ├── .env.example
│   ├── package.json
│   ├── server.js
│   └── src/
│       ├── app.js
│       ├── config/database.js
│       ├── controllers/
│       ├── middlewares/
│       ├── models/
│       ├── routes/
│       └── services/ai.service.js
├── Frontend/
│   ├── .env.example
│   ├── package.json
│   ├── vite.config.js
│   └── src/
│       ├── App.jsx
│       ├── app.routes.jsx
│       └── features/
│           ├── auth/
│           └── interview/
├── LICENSE
└── README.md
```

---

## API Overview

- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/get-me`
- `POST /api/interview/` (multipart PDF + JD/self-description), `GET /api/interview/`, `GET /api/interview/report/:interviewId`
- `POST /api/interview/resume/pdf/:interviewReportId`, `POST /api/interview/evaluate-answer`

---

## Getting Started

### Prerequisites
- Node.js 20+ (22 recommended)
- MongoDB Atlas URI
- Google Gemini API key (`GEMINI_API_KEY`)

### 1. Clone
```bash
git clone https://github.com/kyukoten/interview-pilot.git
cd interview-pilot
```

### 2. Backend
```bash
cd Backend
npm install
cp .env.example .env
npm run dev
```

### 3. Frontend
```bash
cd ../Frontend
npm install
cp .env.example .env
npm run dev
```
Open `http://localhost:5173` (set `VITE_API_URL` if your API runs on another host).

---

## Notes & Limitations
- Puppeteer launches Chromium per PDF export; in high-traffic production deployments, pool browsers or offload PDF rendering to a worker queue.
- No automated integration/unit test runner is wired yet—CI currently validates backend syntax (`npm test`) and frontend production builds (`npm run build`).

---

## Author
- GitHub: [@kyukoten](https://github.com/kyukoten)

# InterviewPilot

[![Live Demo](https://img.shields.io/badge/Live%20Demo-interview--pilot--ashen.vercel.app-0F766E?style=flat&logo=vercel)](https://interview-pilot-ashen.vercel.app)
[![CI](https://github.com/kyukoten/interview-pilot/actions/workflows/ci.yml/badge.svg)](https://github.com/kyukoten/interview-pilot/actions/workflows/ci.yml)
![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933)
![React](https://img.shields.io/badge/React-19-61DAFB)
![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-47A248)
![Tests](https://img.shields.io/badge/Tests-18%20passing-0F766E)
![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)

Full-stack AI interview preparation and ATS resume analytics platform built with **React 19**, **Vite**, **SCSS**, **Node.js**, **Express 5**, **MongoDB/Mongoose**, and **Google Gemini (`@google/genai`)** with Zod-validated JSON schemas and multi-model fallbacks.

---

## Preview

| Home Workspace (100% Zoom) | Mock Practice & STAR Grader |
| :---: | :---: |
| ![InterviewPilot Home Workspace](docs/screenshots/home-workspace-dark.png) | ![InterviewPilot Mock Practice](docs/screenshots/interview-practice-dark.png) |

| Editable LaTeX Resume Preview | Split-Screen Auth (Light / Dark) |
| :---: | :---: |
| ![InterviewPilot Resume Editor](docs/screenshots/resume-editor-dark.png) | ![InterviewPilot Light Theme](docs/screenshots/login-light.png) |

<details>
<summary><strong>More Previews (Dark Auth & Sample LaTeX PDF)</strong></summary>

![InterviewPilot Dark Auth](docs/screenshots/login-dark.png)

![Sample Tailored Resume PDF](docs/screenshots/resume-latex-preview.png)

</details>

---

## Standout Features

### 1. Interactive Mock Interview Coach, Voice Input & Follow-Up Questions
- **`Practice & grade` shown first** (before peeking at the `Model answer`) with a clean 4-state recorder (**`idle → recording ↔ paused → finished`**) supporting Web Speech API dictation and a live timer.
- STAR framework grading (**Situation**, **Task**, **Action**, **Result**) with a 0–100 score, strengths, improvements, a polished rewrite, and **1–2 realistic interviewer follow-up questions** you can answer and grade inline.
- Every attempt persists in MongoDB (`practiceAttempts`) with a live **Practice progress** tracker and average score — clicking **`Start over`** clears both local state and the saved DB attempt.

### 2. Editable LaTeX-Style Resume Editor & Cached PDF Export
- Structured JSON extraction into a classic **academic LaTeX A4 resume template** (technical skills only — no Soft Skills), with **username-only normalization** for GitHub, LinkedIn, and LeetCode clickable profile links.
- Full-width **`Resume Editor`** tab with collapsible section forms, add/remove items & bullets, and a **live white A4 paper preview** right next to the editor.
- Powered by a **shared Puppeteer browser pool** (concurrent reuse, auto-reconnect on disconnect, 25-render memory recycle, 2-minute idle close, graceful `SIGINT`/`SIGTERM` shutdown) and system Chrome/Edge fallback.
- Caches structured resume data on the report (`X-Resume-Cache: HIT/MISS`) so edits and repeat downloads skip extra Gemini calls (`↻` / `?refresh=true` regenerates with AI).

### 3. Deep ATS Resume Analytics & Study Roadmap
- 4-factor scoring across **Keyword Density**, **Technical Skills**, **Soft Skills & Impact**, and **Experience & Scope**, plus a matched/missing keyword matrix, skill-gap severity tags, and actionable recommendations.
- Day-by-day **Study Roadmap** with **MongoDB-persisted checkboxes**, strikethrough completion state, and a live progress bar (`X / Y tasks done (%)`).
- One-click **`Export .md`** downloads the entire report (including checked roadmap tasks) as a clean Markdown study guide.

### 4. Editorial Light / Dark Workspace & Report Management
- Crisp paper-and-ink **Light** theme and warm obsidian **Dark** theme (`Instrument Serif` + `Plus Jakarta Sans` + `JetBrains Mono`), `localStorage`-persisted with OS-preference default and a zero-flash bootstrap script in `index.html`.
- Side-by-side `01 / 02` Home builder that fits in a single screen at 100% zoom, drag-and-drop PDF upload with client-side validation, quick sidebar switching, pagination (`?page=&limit=`), and an **in-app delete confirmation modal**.

### 5. Authentication & Security Hardening
- `bcryptjs` (10 rounds) + hybrid **cookie + `Authorization: Bearer` JWT auth** so sessions work reliably across both same-origin dev and cross-origin **Chrome Incognito / Safari / Brave** deployments.
- JWT signature verified before hitting a **unique-indexed MongoDB TTL token blacklist** (`expireAfterSeconds: 86400`), owner-scoped queries (`_id` + `user`) across every read/update/delete route, `helmet`, `express-rate-limit`, `escapeHtml()`, `sanitize-html`, disabled Chromium JS, and blocked external network requests in Puppeteer.

---

## Tech Stack

- **Frontend:** React 19, Vite 7, React Router v7, Axios, SCSS, Web Speech API, Vitest + React Testing Library
- **Backend:** Node.js, Express 5, Mongoose 9, Multer, `pdf-parse`, Puppeteer 24, `sanitize-html`, `helmet`, `express-rate-limit`, Zod
- **AI:** `@google/genai` with `responseJsonSchema` structured outputs and multi-model fallback (`gemini-3.5-flash-lite`, `gemini-3-flash-preview`, `gemini-2.5-flash`)
- **Database:** MongoDB Atlas
- **Testing & CI:** GitHub Actions (`.github/workflows/ci.yml`) running:
  - Backend: recursive syntax check (17 files) + **12 `node:test` integration & pool tests**
  - Frontend: ESLint + **6 Vitest / React Testing Library tests** + Vite production build

---

## API Overview

- **Health:** `GET /api/health`
- **Auth:** `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/get-me`
- **Reports:** `POST /api/interview/`, `GET /api/interview/?page=1&limit=50`, `GET /api/interview/report/:interviewId`, `DELETE /api/interview/:interviewId`
- **Practice & Roadmap:** `POST /api/interview/evaluate-answer`, `DELETE /api/interview/:interviewId/practice/:questionType/:questionIndex`, `PATCH /api/interview/:interviewId/roadmap`
- **Resume Editor & PDF:** `GET /api/interview/resume/:interviewReportId`, `PUT /api/interview/resume/:interviewReportId`, `POST /api/interview/resume/generate/:interviewReportId`, `POST /api/interview/resume/pdf/:interviewReportId` (`?refresh=true`)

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

### 4. Run Tests
```bash
# Backend (syntax check + API integration + browser pool tests)
cd Backend && npm test

# Frontend (ESLint + Vitest component tests + build)
cd Frontend && npm run lint && npm test && npm run build
```

---

## Deploy Live (Render + Vercel)

### 1. Backend on Render (Docker + Chromium)
This repo includes [render.yaml](render.yaml) (`plan: free`) and [Backend/Dockerfile](Backend/Dockerfile) (with Chromium + Liberation Serif fonts pre-installed so **Resume PDF** works out of the box).

1. On [Render](https://render.com), click **New + → Web Service** (or **Blueprint**) and connect `kyukoten/interview-pilot`.
2. Set **Root Directory** to `Backend`, **Runtime** to `Docker`, **Instance Type** to `Free`, and **Health Check Path** to `/api/health`.
3. Add environment variables: `NODE_ENV=production`, `COOKIE_SAME_SITE=none`, `PORT=3000`, `MONGODB_URI`, `JWT_SECRET`, `GEMINI_API_KEY`, and `FRONTEND_URL` (your Vercel URL, no trailing slash).
4. Verify `GET /api/health` returns `{ "status": "ok", "db": "connected" }`.

### 2. Frontend on Vercel
[Frontend/vercel.json](Frontend/vercel.json) is configured for React Router SPA rewrites.

1. On [Vercel](https://vercel.com), import `kyukoten/interview-pilot` and set **Root Directory** to `Frontend`.
2. Add `VITE_API_URL` = your Render backend URL (no trailing slash).
3. Deploy, then copy the final Vercel URL back into Render's `FRONTEND_URL`.

---

## Author
- GitHub: [@kyukoten](https://github.com/kyukoten)

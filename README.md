# Duolingo Clone — Full-Stack Language Learning App

A functional, Duolingo-inspired full-stack web application built with **Next.js (TypeScript + Tailwind CSS)** on the frontend and **FastAPI + SQLAlchemy + SQLite** on the backend.

It reproduces Duolingo's playful learning path, interactive lesson engine, backend-validated XP and hearts system, streaks, gems, daily XP goals, achievements, leaderboard, learner profile, and settings.

---

## Features Implemented

### 1. Multi-Course Learning Path & Dashboard (`/`)
- **3 Full Language Courses** stored in SQLite:
  1. **Hindi** (`🇮🇳`, English → Hindi, default course using Devanagari script)
  2. **Spanish** (`🇪🇸`, Spanish → English)
  3. **French** (`🇫🇷`, French → English)
- **720+ Seeded Exercises**: 6 themed Units per course (18 Units total), 4 Skills per Unit (72 Skills total), 2 Lessons per Skill (144 Lessons total), and 5 varied Exercises per Lesson (720 Exercises total).
- **Winding Duolingo Skill Tree** with distinct unit color themes, unit completion indicators, Guidebook grammar tips, circular 3D nodes, SVG progress rings, gold crowns, pulsing `START` bubble, and **Completed / Available / Locked** states.
- **Course Selector & Separate Progress**: Switching courses updates the learning path immediately while keeping per-course progress isolated and learner XP/streaks intact.
- **Gamification HUD & Daily Quests**: Active course flag, Streak counter, Gems, Hearts (with interactive refill modal), Daily XP Goal progress bar, and 3 live Daily Quests backed by SQLite.

### 2. Interactive Lesson Engine (`/lesson/[id]`)
All **5 mandatory exercise types** are included in every lesson:
1. **Multiple Choice** — Tactile option cards with keyboard-numbered badges.
2. **Translate Using Word Bank** — Clickable word tiles that build your answer sentence.
3. **Match Pairs** — Tap Hindi and English cards to match pairs with instant backend validation and heart deduction on mismatch.
4. **Fill in the Blank** — Inline sentence blank highlighted as you select an option.
5. **Type the Answer** — Free-text input with beginner-friendly normalization (case, punctuation, and accent-tolerant).

**Security & Integrity:**
- `correct_answer` is stored only on the backend and never sent in `/start` responses.
- Answers are validated server-side via `POST /api/lessons/attempts/{attempt_id}/answer` and `POST /api/lessons/attempts/{attempt_id}/check-pair`.
- XP and Gems are calculated and awarded securely on `POST /api/lessons/attempts/{attempt_id}/complete`, with duplicate-completion protection.

### 3. Gamification & Persistence
- **XP & Accuracy Bonus**: Base lesson XP + `+5 XP` bonus for zero mistakes.
- **Streaks & Daily Activity**: Tracks `current_streak`, `longest_streak`, and daily XP/lessons in SQLite.
- **Hearts System**: Deducts 1 heart on wrong answers, regenerates 1 heart every 30 minutes, blocks lessons at 0 hearts, and provides **50 Gems refill** or **Free Heart Recharge**.
- **Achievements**: Automatically unlocks badges (`First Steps`, `XP Hunter`, `Wildfire`, `Dedicated Learner`, `Rising Scholar`, `Language Sage`) when thresholds are met.

### 4. Leaderboard (`/leaderboard`), Profile (`/profile`), Settings (`/settings`)
- **Leaderboard**: Weekly Emerald League with **Top 3 Podium Cards**, rank badges, streak flames, and highlighted current learner.
- **Profile**: Display name, avatar badge, total XP, current & longest streaks, completed lessons/skills, **7-Day Streak Calendar**, daily XP activity chart, per-course progress cards, and **7 Achievements** (including `Unit Master`).
- **Settings**: Update display name, switch active language course, set daily XP goal (`20`, `30`, `50`, `100 XP`), toggle sound effects, animations, and reminder preferences persisted in SQLite.

---

## Tech Stack

- **Frontend**: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS
- **Backend**: Python, FastAPI, Pydantic, Uvicorn
- **Database**: SQLite with SQLAlchemy ORM

---

## Project Structure

```text
duolingo-clone/
├── backend/
│   ├── app/
│   │   ├── models/          # SQLAlchemy ORM models (12 tables)
│   │   ├── routers/         # FastAPI endpoints (courses, lessons, users)
│   │   ├── schemas/         # Pydantic request/response schemas
│   │   ├── services/        # Gamification, heart regen, answer checking
│   │   ├── database.py      # SQLite engine & session setup
│   │   ├── main.py          # FastAPI app, CORS, startup seeding
│   │   └── seed.py          # Starter Hindi course, users, achievements
│   ├── tests/
│   │   └── test_api.py      # End-to-end backend API tests
│   ├── .env.example
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── app/             # App Router pages (/, /lesson/[id], /leaderboard, /profile, /settings)
│   │   ├── components/      # AppShell, HeartsModal, OwlMascot
│   │   └── lib/             # Typed API client & TypeScript interfaces
│   ├── .env.example
│   └── package.json
├── render.yaml              # Render deployment blueprint for backend
└── README.md
```

---

## Database Schema

- `users`: Learner accounts (`username`, `display_name`, `email`, `avatar_color`)
- `user_stats`: Gamification state (`xp`, `hearts`, `max_hearts`, `gems`, `current_streak`, `longest_streak`, `daily_xp_goal`, settings flags)
- `courses`: Language courses (`Hindi`)
- `units`: Ordered course units
- `skills`: Ordered skills inside units with icons and guidebook tips
- `lessons`: Ordered lessons inside skills with XP rewards
- `exercises`: Exercises of 5 types (`multiple_choice`, `word_bank`, `match_pairs`, `fill_blank`, `type_answer`)
- `user_skill_progress`: Per-user unlock & completion tracking for each skill
- `lesson_attempts`: Tracks active/completed lesson sessions, score, mistakes, and answered exercise IDs
- `daily_activities`: Tracks daily XP earned and lessons completed
- `achievements` & `user_achievements`: Achievement catalog and unlocked awards

---

## Local Setup & Running

### 1. Backend (FastAPI)

```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

- API runs at: `http://localhost:8000`
- Interactive API Docs (Swagger UI): `http://localhost:8000/docs`
- SQLite database (`duolingo.db`) is created and seeded automatically on first startup.

### 2. Frontend (Next.js)

```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev
```

- Web app runs at: `http://localhost:3000`

---

## Running Tests & Checks

### Backend Tests
```bash
cd backend
venv/bin/python -m unittest discover -s tests -v
```

### Frontend Lint & Production Build
```bash
cd frontend
npm run lint
npm run build
```

---

## Deployment Guide (Render + Vercel)

### Deploy Backend to Render
1. Push this repository to GitHub.
2. Create a new **Web Service** (or **Blueprint** using `render.yaml`) on [Render](https://render.com) pointing to this repository.
3. Set:
   - **Root Directory**: `backend`
   - **Build Command**: `pip install -r requirements.txt`
   - **Start Command**: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
4. Optional for persistent SQLite across redeploys: attach a Render Disk at `/var/data` and set `DATABASE_URL=sqlite:////var/data/duolingo.db`.
5. Set `CORS_ORIGINS` to your deployed Vercel frontend URL (for example `https://your-app.vercel.app`).

### Deploy Frontend to Vercel
1. Import this repository in [Vercel](https://vercel.com).
2. Set **Root Directory** to `frontend`.
3. Add Environment Variable:
   - `NEXT_PUBLIC_API_URL` = your Render backend URL (for example `https://duolingo-clone-api.onrender.com`).
4. Deploy!

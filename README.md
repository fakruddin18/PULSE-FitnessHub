# Pulse | Fitness & Wellness Hub (Full-Stack Edition)

> **Pulse** is a responsive 5-page full-stack fitness and wellness tracking web application built with **HTML5, CSS3, and Vanilla JavaScript (ES6+)** on the frontend, powered by a **Node.js + Express.js** REST API and **MySQL 8.0** database on the backend.

It preserves the dark glassmorphism UI, concentric activity rings, Web Audio HIIT interval timer, smart macro auto-calculator, interactive SVG analytics charts, custom liquid scrollbar, and guest-mode fallback while adding secure session-based user accounts and persistent MySQL storage.

---

## 🛠️ Technology Stack

### Frontend
- **HTML5 & CSS3** (responsive dark glassmorphism design system, 4 switchable neon accent themes)
- **Vanilla JavaScript (ES6+)** + **Fetch API** (`credentials: 'include'`)
- **Pure SVG Visualizations** (concentric activity rings & interactive bar charts — zero chart libraries)
- **Web Audio API Synthesizer** (procedural workout timer cues)
- **Progressive Web App (PWA)** (`manifest.json` + Service Worker bypassing `/api/*`)

### Backend
- **Node.js** & **Express.js** (REST API architecture, same-origin static frontend serving)
- **MySQL 8.0** with **mysql2** promise connection pool (parameterized SQL queries)
- **MySQL Workbench** for schema management and inspection

### Security
- **bcrypt** (cost factor 12) for password hashing — plain-text passwords are never stored
- **express-session** + **express-mysql-session** (server-side sessions stored in MySQL)
- HTTP-only, `SameSite=Lax` cookies (`Secure` in production) with session regeneration on login/register
- **Helmet** security headers & Content Security Policy
- **express-rate-limit** (general API limiter + stricter auth credential limiter)
- Strict input validation & per-user ownership checks on every protected route
- Environment variables via **dotenv** (`.env` is gitignored and never committed)

---

## 📂 Project Structure

```text
pulse-fitness-hub/
├── frontend/
│   ├── index.html               # Overview Dashboard (rings, metrics, date selector, timeline, insights)
│   ├── workouts.html            # HIIT timer, routine library, custom workouts & workout log
│   ├── nutrition.html           # Macro progress bars, smart food calc, add/edit/delete meal diary
│   ├── analytics.html           # 7D/30D SVG charts, 28-day real heatmap & weight history
│   ├── settings.html            # Profile, goals, macro targets, theme, units, export & migration
│   ├── offline.html             # Dedicated offline fallback page
│   ├── manifest.json            # PWA manifest
│   ├── sw.js                    # Service worker (bypasses /api/* caching)
│   ├── css/style.css            # Complete dark glassmorphism design system
│   ├── icons/                   # PWA icons & favicon
│   ├── images/workouts/         # Local routine images
│   └── js/
│       ├── api.js               # Reusable Fetch API client
│       ├── auth.js              # Session-based auth modal & user dropdown
│       ├── store.js             # Dual-mode state store (MySQL when signed in, localStorage guest)
│       ├── dashboard.js         # Overview controller
│       ├── workouts.js          # Timer, Web Audio cues, routines & custom workouts controller
│       ├── nutrition.js         # Smart food calculator, meal diary CRUD & custom foods
│       ├── analytics.js         # Real SVG trend charts, heatmap & weight history
│       ├── settings.js          # Profile/goals/preferences, JSON export & localStorage migration
│       ├── notifications.js     # Bell dropdown & quick hydration action
│       ├── liquid-scrollbar.js  # Canvas liquid scrollbar animation
│       └── pwa.js               # PWA install & connectivity banners
│
├── backend/
│   ├── config/database.js       # MySQL2 connection pool & health check
│   ├── controllers/             # Auth, activity, workouts, nutrition, analytics, settings, migration
│   ├── middleware/              # requireAuth & centralized MySQL-aware errorHandler
│   ├── models/                  # Parameterized SQL queries strictly scoped by user_id
│   ├── routes/                  # Express routers mounted under /api/*
│   ├── utils/dateUtils.js       # YYYY-MM-DD validation & calendar helpers
│   └── server.js                # Express entry point (serves frontend/ & REST API)
│
├── database/
│   └── schema.sql               # Normalized 13-table MySQL 8.0 schema for MySQL Workbench
│
├── .env.example                 # Safe environment variable template
├── .gitignore                   # Excludes .env, node_modules/, credentials & logs
├── package.json
└── README.md
```

---

## ✅ Prerequisites

- **Node.js** 18+ (tested on Node `v24.21.0`) and **npm**
- **MySQL Server 8.0** running locally (e.g. `MySQL80` Windows service)
- **MySQL Workbench 8.0** (recommended for importing and viewing the database)

---

## 🗄️ MySQL Database Setup

1. Ensure **MySQL Server 8.0** is running (`services.msc` → `MySQL80` → **Start**).
2. Open **MySQL Workbench 8.0** and connect to your local instance.
3. Go to **File → Open SQL Script...** and select `database/schema.sql`.
4. Click the **⚡ Execute** button to create the `pulse_fitness_hub` database and all 13 tables:
   - `users`, `user_profiles`, `user_settings`, `fitness_goals`
   - `daily_activity`, `water_logs`
   - `workout_sessions`, `custom_workouts`, `workout_exercises`
   - `custom_foods`, `nutrition_entries`
   - `weight_history`, `sessions`

---

## ⚙️ Environment Configuration

1. Copy the template file:
   ```powershell
   Copy-Item .env.example .env
   ```
2. Generate a strong random `SESSION_SECRET`:
   ```powershell
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```
3. Open `.env` and fill in your local values (never commit `.env`):
   ```env
   NODE_ENV=development
   PORT=3000

   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_USER=root
   DB_PASSWORD=your_mysql_password
   DB_NAME=pulse_fitness_hub
   DB_CONNECTION_LIMIT=10
   DB_SSL=false

   SESSION_SECRET=paste_generated_hex_secret_here
   SESSION_NAME=pulse.sid
   SESSION_MAX_AGE_MS=604800000
   ```
   > **Note:** On localhost without TLS, `backend/config/database.js` automatically enables `allowPublicKeyRetrieval: true` for MySQL 8 `caching_sha2_password`. In production over a network, set `DB_SSL=true`.

---

## 📦 Installation & Running Locally

```powershell
# 1. Install backend dependencies
npm install

# 2. Verify live MySQL connection
npm run test:db

# 3. Start the server (serves frontend + API on http://127.0.0.1:3000)
npm start

# Optional: Development mode with auto-restart
npm run dev
```

Open **http://127.0.0.1:3000** in your browser (and check **http://127.0.0.1:3000/api/health** for live server & database status).

> **Important:** Always access the app via `http://127.0.0.1:3000` (not Live Server port `5500`) so the frontend and REST API share the same origin and HTTP-only session cookies work properly.

---

## 🔐 Authentication & Data Privacy

- New accounts are created with `POST /api/auth/register`, which atomically inserts into `users`, `user_profiles`, `user_settings`, and `fitness_goals`.
- Passwords must be 8–72 characters and are hashed with **bcrypt** (`$2b$12$...`).
- Login regenerates the session ID to prevent session fixation; invalid credentials return a generic `401` error to prevent account enumeration.
- All user data endpoints require `requireAuth` and filter strictly by `req.session.userId`.
- Legacy client-side `localStorage` data (`pulse_fitness_data_v1` and `pulse_custom_foods_v1`) is **never deleted automatically**. After signing in, open **Settings → Account → Import Local Data to MySQL** to confirm a safe, duplicate-resistant migration.

---

## 🔌 REST API Overview

### Health
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | No | Server & live MySQL connectivity status |

### Authentication & Migration
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | No | Create account (rate-limited, bcrypt) |
| `POST` | `/api/auth/login` | No | Sign in & issue HTTP-only session cookie |
| `POST` | `/api/auth/logout` | No | Destroy session & clear cookie |
| `GET` | `/api/auth/me` | Yes | Return current user, profile, settings & goals |
| `POST` | `/api/auth/migrate-local` | Yes | Safe confirmed `localStorage` → MySQL import (deduplicated) |

### Dashboard & Daily Activity
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/activity/today` | Yes | Today's activity, timeline, goals & insights |
| `GET` | `/api/activity?date=YYYY-MM-DD` | Yes | Activity snapshot for any specific date |
| `GET` | `/api/activity/timeline?date=YYYY-MM-DD` | Yes | Real timeline events for a date |
| `GET` | `/api/activity/comparison?period=7d\|30d` | Yes | Period-over-period averages & deltas |
| `GET` | `/api/activity/insights?date=YYYY-MM-DD` | Yes | Rule-based personalized insights |
| `POST` | `/api/activity/water` | Yes | Log water intake (ml) |
| `POST` | `/api/activity/steps` | Yes | Log steps (+ estimated kcal burned) |
| `POST` | `/api/activity/quick-workout` | Yes | Quick-log workout & update daily streak |

### Workouts & Custom Templates
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/workouts?date=&from=&to=&limit=` | Yes | List workout sessions (+ exercises) |
| `POST` | `/api/workouts` | Yes | Save completed workout & update streak |
| `DELETE` | `/api/workouts/:id` | Yes | Delete session & reverse daily rollup |
| `GET` | `/api/workouts/custom` | Yes | List custom workout templates |
| `POST` | `/api/workouts/custom` | Yes | Create custom workout (+ exercises) |
| `PUT` | `/api/workouts/custom/:id` | Yes | Update custom workout (+ exercises) |
| `DELETE` | `/api/workouts/custom/:id` | Yes | Delete custom workout template |

### Nutrition & Custom Foods
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/meals?date=YYYY-MM-DD` | Yes | List meals & SQL-calculated macro totals |
| `GET` | `/api/meals/history?days=7` | Yes | Daily nutrition totals over recent days |
| `POST` | `/api/meals` | Yes | Add meal entry |
| `PUT` | `/api/meals/:id` | Yes | Edit meal entry |
| `DELETE` | `/api/meals/:id` | Yes | Delete meal entry |
| `GET` | `/api/foods/custom` | Yes | List user-saved custom foods |
| `POST` | `/api/foods/custom` | Yes | Save/update custom food |
| `DELETE` | `/api/foods/custom/:id` | Yes | Delete custom food |

### Analytics & Weight History
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/analytics/summary?period=7d\|30d` | Yes | KPI averages, active hours, sessions & consistency |
| `GET` | `/api/analytics/trends?metric=calories\|steps\|water\|nutrition&period=7d\|30d` | Yes | Daily chart series + goal target |
| `GET` | `/api/analytics/heatmap?days=28` | Yes | Real 28-day workout intensity grid |
| `GET` | `/api/analytics/weight` | Yes | Weight history + delta summary |
| `POST` | `/api/analytics/weight` | Yes | Log/update daily weight (kg) |
| `DELETE` | `/api/analytics/weight/:id` | Yes | Delete weight entry |

### Settings & Export
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/settings` | Yes | Read profile, goals & app preferences |
| `PUT` | `/api/settings/profile` | Yes | Update display name, age, height & gender |
| `PUT` | `/api/settings/goals` | Yes | Update daily & macro fitness targets |
| `PUT` | `/api/settings/preferences` | Yes | Update accent theme, units & reminders |
| `GET` | `/api/settings/export` | Yes | Download full user backup JSON (no credentials) |

---

## 📱 Installing Pulse as a Mobile App (PWA)

When served over **HTTPS** (no Play Store or App Store publishing required):

### Android (Chrome)
1. Open the app over **HTTPS** in **Chrome**.
2. Tap **Install** on the **Install Pulse App** banner (or tap **`⋮` → Install app / Add to Home screen**).
3. Launch **Pulse** from your home screen — it opens in full-screen standalone mode with the Pulse icon, dark splash screen, and 4 long-press shortcuts (`Overview`, `Workouts`, `Nutrition`, `Analytics`).

### iPhone / iPad (Safari)
1. Open the app over **HTTPS** in **Safari**.
2. Tap the **Share** icon (square with arrow pointing up).
3. Scroll down and tap **Add to Home Screen** → confirm **Pulse** → tap **Add**.
4. Launch **Pulse** from your home screen in standalone mode.

> **Offline note:** Cached pages, the HIIT workout timer (with Web Audio cues), and the built-in food database work offline, with `offline.html` shown for uncached pages. Private `/api/*` responses are never cached; live MySQL sync resumes automatically when back online.

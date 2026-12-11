# Sweety — Blood Glucose Tracker

A small web app where a diabetes patient records up to 4 blood glucose readings a day
and views daily and monthly reports. Built for the Kenpath Junior Full Stack Developer
take-home assignment (Job ID KP-BLR-JFSD-2026-004).

**Stack:** Node.js + Express API · PostgreSQL · React (Vite) frontend · Redis + BullMQ
(optional, for the cache and the reminder job).

## What I built

- **Sign up / log in** — name, email, password, and a role (patient by default, or
  doctor). Passwords are hashed with bcrypt and never stored in plain text. Every API
  query is scoped to the logged-in user, so a user only ever sees their own readings
  (tested: user B gets 404 for user A's data).
- **Readings — add, view, edit, delete.** Each reading has a date, a time slot
  (Morning (fasting), After breakfast, After lunch, After dinner) and a value in mg/dl.
  Validation uses the exact error messages from the brief, enforced in the form, the
  API **and** a `UNIQUE (user_id, date, slot)` database constraint, so two simultaneous
  requests cannot create a duplicate slot:
  - `Please enter a glucose value.` — value missing
  - `Value must be between 40 and 600 mg/dl.` — not a whole number in 40–600
  - `You already have an After lunch reading for this date.` — one reading per slot per day
  - `You can add only 4 readings per day.` — maximum 4 per day
  - `Date cannot be in the future.` — future dates rejected
- **Reports** — highest, lowest, average (rounded to 1 decimal) and number of readings,
  with a friendly empty state when there are none:
  - Daily — the selected date, listing each reading with its slot
  - Month-to-date — 1st of the month to the selected date
  - Monthly — the whole previous month
- **Bonuses — all seven from the brief:**
  - Recharts trend chart with the 70–180 mg/dl target band shaded.
  - `GET /readings?page&limit` pagination (total count, limit capped at 100 server-side).
  - `docker-compose.yml` (Postgres + Redis + API + client, one command).
  - React Testing Library tests (22 tests across the reading form, report card, slot chips, toast, doctor picker and login).
  - **Redis report caching** — each report is cached per (user, report type, date)
    for one hour and invalidated on every reading write, so a cached report is never
    stale. Optional: without `REDIS_URL` the app works exactly as before.
  - **BullMQ daily reminder job** — every day at 20:00 IST a repeatable job creates
    one persisted reminder row per patient with fewer than 4 readings logged that
    day, stating how many they logged (e.g. "You logged 2 of 4 readings today."). A
    `UNIQUE` constraint makes re-runs idempotent. `GET /api/reminders` shows a user
    their own reminders, and the app shows them in an amber banner.
  - **Doctor role** — doctors sign up with the doctor role and read a patient's
    readings (read-only) at `/api/doctor`. Patients pick one doctor ("My doctor",
    `POST /api/assignments`); a doctor only ever sees the patients assigned to
    them, and unassigned patients answer 404. Doctors get 403 if they try to add,
    edit or delete a reading, and patients get 403 on all doctor endpoints.
  - **Polished UI** — teal/green design system with a gradient header and wordmark,
    colour-coded reading values using the same ADA per-slot targets as the
    in-range % (fasting 80–130, other slots 70–180; amber outside target, red
    below 70; informational only), a "Today's slots" indicator for the 4 daily
    slots, toast confirmations on add/edit/delete, and a gradient-filled trend
    chart. No streaks or gamification — the slot chips only show factual progress
    on the required 4-a-day structure.
  - Plus the honest rule-based in-range summary (% in ADA target range, counts below
    70 / above 180) labelled informational with an "ask your doctor" disclaimer — it
    is descriptive statistics, never a diagnosis; accessible UI (labelled fields,
    aria-live errors, keyboard-usable, works at 360px wide, loading/empty/error states).
- **Tests:** 28 backend tests (validation boundaries, duplicate slot, 4-per-day,
  future dates, report maths, auth isolation, pagination, cache hit/miss/invalidation,
  reminder creation + idempotency, doctor access + write block, assignment
  pick/replace/clear, async error handling) and 22 frontend tests (including the slot chips, the toast,
  the doctor picker and the value-colour rule).
  Backend tests run against an in-memory database (pg-mem); frontend tests use
  Vitest + jsdom. No database or Redis server is needed to run either suite.

## Run it

### Option A — Docker (one command)

```bash
docker compose up --build
```

Open http://localhost:5173 and log in as **demo@sweety.app** / **Demo1234**.
(The API applies migrations and seeds the demo user on first start. The compose file
is validated with `docker compose config`; on the build machine the end-to-end
`docker compose up` could not run because that VM's Docker daemon cannot create
networks and its Docker Hub pulls time out — see "What I'd do next". The manual
path below was verified end-to-end instead.)

### Option B — manual install

Prerequisites: Node.js 20+, PostgreSQL 16. Redis 7 is optional — only needed for
the report cache and the reminder job; without it the app runs exactly as before.

```bash
# 1. Database — create the database and user (change the password for real use):
createdb sweety
psql -c "CREATE USER sweety WITH PASSWORD 'sweety_dev';"
psql -c "GRANT ALL PRIVILEGES ON DATABASE sweety TO sweety;"

# 2. Server
cd server
cp ../.env.example .env        # then edit DATABASE_URL / JWT_SECRET if needed
npm install
npm run migrate                # applies migrations/001_init.sql + 002_bonuses.sql + 003_assignments.sql
npm run seed                   # creates demo@sweety.app / Demo1234 (and the demo doctor)
npm start                      # API on http://localhost:4000

# 3. Client (new terminal)
cd client
npm install
npm run dev                    # app on http://localhost:5173
```

With Redis running locally (`redis-server`), set `REDIS_URL=redis://localhost:6379`
in `server/.env` to enable the report cache and the daily reminder job. The reminder
check can also be run once by hand: `npm run reminders` in `server/`.

### Tests

```bash
cd server && npm test          # 28 tests, no database or Redis needed
cd client && npm test          # 22 tests (Vitest + Testing Library)
cd server && npm run lint      # ESLint (flat config, recommended rules)
cd client && npm run lint      # ESLint (recommended + React rules)
```

### Demo logins

- Patient: `demo@sweety.app` / `Demo1234` — a month of sample readings, so all three
  reports have data on first login.
- Doctor: `doctor@sweety.app` / `Demo1234` — read-only view of the demo patient's
  readings. The demo patient is assigned to the demo doctor by the seed script,
  so the doctor view has a patient to show on first login.

The seed script creates both users. Re-running the seed is safe — it never duplicates
readings (or the demo accounts, or the assignment).

## Project layout

```
server/
  src/
    index.js            # entry point: checks env, starts the server + reminder queue
    app.js              # builds the Express app (db + cache injected, so tests can pass fakes)
    db.js               # pg connection pool
    cache.js            # optional Redis report cache (no-op without REDIS_URL)
    reminders.js        # BullMQ daily reminder job + the check it runs
    dates.js            # IST "today", month ranges — all date logic lives here
    validation.js       # reading rules + the exact error strings
    reports.js          # report maths (average, in-range summary)
    middleware/auth.js  # JWT check — user id + role from the token / database
    routes/auth.js      # POST /api/auth/register, /login (role on register)
    routes/readings.js  # GET/POST/PUT/DELETE /api/readings (paginated, doctors blocked from writes)
    routes/reports.js   # GET /api/reports/daily | month-to-date | monthly (cached)
    routes/reminders.js # GET /api/reminders (own reminders only)
    routes/doctor.js    # GET /api/doctor/patients, /patients/:id/readings (doctors only, assigned patients only)
    routes/assignments.js # GET/POST /api/assignments, GET /api/assignments/doctors (patients only)
  migrations/001_init.sql   # users + readings tables, unique constraint, index
  migrations/002_bonuses.sql # role column, reminders table
  migrations/003_assignments.sql # assignments table (doctor_id, patient_id, one doctor per patient)
  scripts/migrate.js    # applies migrations in order, tracks what ran
  scripts/seed.js       # demo patient + demo doctor + sample readings + assignment
  scripts/run-reminders.js # run the daily reminder check once, by hand
  tests/                # node:test suites (validation, reports, API, cache, reminders, doctor, assignments)
client/
  src/
    api.js              # fetch wrapper + token handling
    App.jsx             # logged-in / logged-out shell; patient dashboard or doctor view
    components/AuthForm.jsx      # sign up / log in (role picker on sign-up)
    components/ReadingForm.jsx   # add / edit a reading
    components/ReadingsList.jsx  # list with edit, delete, pagination
    components/ReportCard.jsx    # one report: stats + in-range summary
    components/ReadingsChart.jsx # Recharts trend chart (gradient area, 70–180 band)
    components/RemindersList.jsx # daily reminder banner (only when there is one)
    components/DoctorView.jsx    # assigned patients + one patient's readings, read-only
    components/DoctorPicker.jsx  # "My doctor" picker (patient only)
    components/SlotChips.jsx     # today's 4 slot chips (factual progress, no streaks)
    components/Toast.jsx         # confirmation toast after add / edit / delete
    readingValue.js              # value colour rule (green 70–180, amber >180, red <70)
  public/
    favicon.svg                  # teal droplet favicon
```

See **WALKTHROUGH.md** for how each feature works, file by file, and likely
interview questions with short answers.

## Decisions

- **Dates are stored as `DATE`, not timestamps, and "today" is computed in
  Asia/Kolkata.** A UTC "today" is the wrong day for much of the IST evening, and
  the future-date rule and the month reports are both date rules, not time rules.
- **Validation in three places:** the form (instant feedback), the API (the real
  check), and a `UNIQUE (user_id, date, slot)` constraint (the race-condition
  backstop). The API returns the brief's exact error strings verbatim.
- **Migrations, not `CREATE TABLE` in the README.** Schema changes live in
  `server/migrations/` and are applied by `npm run migrate`, which records what ran.
- **Cache correctness over cache speed.** Report keys are per (user, type, date)
  with a 1-hour TTL, and every reading write deletes that user's cached reports, so
  a report is never stale after a change. The cache is a wrapper that degrades to a
  no-op when Redis is missing — a cache failure never fails a request.
- **Reminders are rows, not log lines.** The BullMQ job only decides *when* the
  check runs (20:00 IST daily); the check itself is a plain function that inserts
  one reminder per patient with fewer than 4 readings that day, stating how many
  they logged, and the `UNIQUE (user_id, date, type)` constraint makes re-runs
  idempotent. The schedule uses BullMQ v6's Job Scheduler API
  (`upsertJobScheduler`) — the old `repeat` option on `queue.add` runs the job
  once and does not repeat, which I caught by inspecting the scheduler.
- **Doctor access is enforced in the API, not just hidden in the UI.** The auth
  middleware loads the role per request; write routes return 403 for doctors, and
  doctor routes return 403 for patients. Assignment is a table, not a claim: a
  patient picks one doctor (`POST /api/assignments`, one doctor per patient), and
  the doctor endpoints join through it — a doctor only ever sees their assigned
  patients, and an unassigned patient answers 404 exactly as if they did not
  exist. There is no invite or approval flow; picking a doctor is the assignment.
- **Async errors go through one wrapper.** Express 4 does not forward rejected
  promises from async route handlers to the error middleware, so a database
  error in a GET route would hang the request. Every async handler is wrapped
  in `server/src/asyncHandler.js`, which forwards rejections to `next(err)`,
  and the central error handler in `app.js` answers with a plain 500 JSON —
  never a stack trace or database detail. Three regression tests stub the
  database to throw and expect that clean 500.
- **Plain JavaScript, no TypeScript, no ORM.** The app is small; raw SQL with
  parameterised queries is the most readable choice here, and every query is easy
  to explain in a walkthrough.
- **JWT in `localStorage`, 7-day expiry.** Good enough for a take-home; a production
  app would use httpOnly cookies (see "What I'd do next").
- **Seed data is fixed per day-of-month**, so the demo looks the same on every run
  and re-seeding never duplicates a reading.

## Notes — assumptions

- The four slots are exactly: Morning (fasting), After breakfast, After lunch,
  After dinner.
- "Monthly" means the whole **previous calendar month** relative to the selected
  date (e.g. selected 15 Oct 2026 → 1–30 Sep 2026), not the last 30 days.
- The in-range summary uses ADA target ranges for most non-pregnant adults with
  diabetes (fasting 80–130 mg/dl, after meals under 180 mg/dl, under 70 mg/dl is
  low). It is shown as informational statistics with a disclaimer, never as
  medical advice.
- The reminder job runs at 20:00 IST, after the last slot of the day, and only
  reminds patients with fewer than 4 readings logged that day, stating the count.
- The demo passwords `Demo1234` are only for the seeded demo accounts; real users
  choose their own passwords (minimum 6 characters).

## What I'd do next

- **A real reminder channel** (email/push the user opts into) — right now a reminder
  is a row the user sees when they open the app, which is honest but not a nudge.
- **httpOnly-cookie auth** instead of a localStorage token, and refresh tokens.
- **Run `docker compose up` end-to-end** on a machine with working Docker networking
  and Docker Hub access. On the build machine the compose file validates
  (`docker compose config`) and every service was verified by running it manually
  (local Postgres + local Redis + the Node servers), but the containerised run
  itself was blocked by the VM: its Docker daemon cannot create networks, and its
  Docker Hub pulls time out on TLS handshake.
- **A deployed demo link** — only after the repo is frozen and the link is verified
  from a fresh browser.

## Screenshots

In `screenshots/`: login, the polished dashboard with all three reports + chart +
slot chips, the validation / duplicate-slot error states, the sign-up role picker,
a daily reminder banner, the "My doctor" picker, the doctor's patient view, and
the fresh-clone dashboard. `11-mobile.png`, `12-tablet.png`, `13-desktop.png`
and `14-wide.png` show the same dashboard at 360px, 768px, 1280px and 1920px —
verified responsive across that range with no horizontal overflow and no clipped
text at any width. A short screen recording (2–3 min) of the app working
is linked in the submission email.

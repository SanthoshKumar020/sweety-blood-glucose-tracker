# Sweety — Blood Glucose Tracker

A small web app where a diabetes patient records up to 4 blood glucose readings a day
and views daily and monthly reports. Built for the Kenpath Junior Full Stack Developer
take-home assignment (Job ID KP-BLR-JFSD-2026-004).

**Stack:** Node.js + Express API · PostgreSQL · React (Vite) frontend.

## What I built

- **Sign up / log in** — name, email, password. Passwords are hashed with bcrypt and
  never stored in plain text. Every API query is scoped to the logged-in user, so a
  user only ever sees their own readings (tested: user B gets 404 for user A's data).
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
- **Bonuses:** a Recharts trend chart with the 70–180 mg/dl target band shaded;
  `GET /readings?page&limit` pagination (total count, limit capped at 100 server-side);
  `docker-compose.yml` (Postgres + API + client, one command); an honest rule-based
  in-range summary (% in ADA target range, counts below 70 / above 180) labelled
  informational with an "ask your doctor" disclaimer — it is descriptive statistics,
  never a diagnosis; accessible UI (labelled fields, aria-live errors, keyboard-usable,
  works at 360px wide, loading/empty/error states).
- **Tests:** 16 backend tests — validation boundaries (39/40/600/601, decimals),
  duplicate slot, 4-per-day, future dates, report maths (average to 1 decimal, month
  boundaries, empty state), auth isolation, pagination. Run with `npm test` in `server/`.
  They run against an in-memory database (pg-mem), so no Postgres is needed to run them.

## Run it

### Option A — Docker (one command)

```bash
docker compose up --build
```

Open http://localhost:5173 and log in as **demo@sweety.app** / **Demo1234**.
(The API applies migrations and seeds the demo user on first start.)

### Option B — manual install

Prerequisites: Node.js 20+, PostgreSQL 16.

```bash
# 1. Database — create the database and user (change the password for real use):
createdb sweety
psql -c "CREATE USER sweety WITH PASSWORD 'sweety_dev';"
psql -c "GRANT ALL PRIVILEGES ON DATABASE sweety TO sweety;"

# 2. Server
cd server
cp ../.env.example .env        # then edit DATABASE_URL / JWT_SECRET if needed
npm install
npm run migrate                # applies migrations/001_init.sql
npm run seed                   # creates demo@sweety.app / Demo1234 with sample readings
npm start                      # API on http://localhost:4000

# 3. Client (new terminal)
cd client
npm install
npm run dev                    # app on http://localhost:5173
```

### Tests

```bash
cd server
npm test                       # 16 tests, no database server needed
```

### Demo login

- Email: `demo@sweety.app`
- Password: `Demo1234`

The seed script creates this user with a month of sample readings (previous month in
full + this month up to today), so all three reports have data on first login.
Re-running the seed is safe — it never duplicates readings.

## Project layout

```
server/
  src/
    index.js            # entry point: checks env, starts the server
    app.js              # builds the Express app (db injected, so tests can pass a fake one)
    db.js               # pg connection pool
    dates.js            # IST "today", month ranges — all date logic lives here
    validation.js       # reading rules + the exact error strings
    reports.js          # report maths (average, in-range summary)
    middleware/auth.js  # JWT check — user id comes from the token, never the request
    routes/auth.js      # POST /api/auth/register, /login
    routes/readings.js  # GET/POST/PUT/DELETE /api/readings (paginated)
    routes/reports.js   # GET /api/reports/daily | month-to-date | monthly
  migrations/001_init.sql   # users + readings tables, unique constraint, index
  scripts/migrate.js    # applies migrations in order, tracks what ran
  scripts/seed.js       # demo user + sample readings
  tests/                # node:test suites (validation, reports, API)
client/
  src/
    api.js              # fetch wrapper + token handling
    App.jsx             # logged-in / logged-out shell, loads reports + readings
    components/AuthForm.jsx      # sign up / log in
    components/ReadingForm.jsx   # add / edit a reading
    components/ReadingsList.jsx  # list with edit, delete, pagination
    components/ReportCard.jsx    # one report: stats + in-range summary
    components/ReadingsChart.jsx # Recharts trend chart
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
- The demo password `Demo1234` is only for the seeded demo account; real users
  choose their own passwords (minimum 6 characters).

## What I cut / would do next

- **Redis report caching — cut.** Reports query at most ~120 rows a month; they are
  already instant. A cache would add a service the reviewer must run and could serve
  stale reports after an edit. If readings ever grew large, I would cache per
  (user, report, date) and invalidate on every write.
- **BullMQ daily-reminder job — cut.** A background queue that only writes a log line
  is not a reminder. The honest next step is a reminder job plus a real channel
  (email/push) the user opts into.
- **Doctor role — cut.** It would break the core promise ("a user only sees their own
  readings") unless the authorisation is perfect. The design would be a `role` column
  on users plus an assignments table, with every query still scoped server-side.
- **httpOnly-cookie auth** instead of a localStorage token, and refresh tokens.
- **React Testing Library tests** for the reading form (backend tests cover the rules;
  form tests would cover the error display).
- **A deployed demo link** — only after the repo is frozen and the link is verified
  from a fresh browser.

## Screenshots

In `screenshots/`: login, the dashboard with all three reports + chart, and the
validation / duplicate-slot error states. A short screen recording (2–3 min) of the
app working is linked in the submission email.

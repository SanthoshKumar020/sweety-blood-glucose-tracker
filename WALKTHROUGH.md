# Sweety — Walkthrough

Plain-language notes for walking an interviewer through this codebase.
Written for the author (Santhoshkumar) to revise in his own words before the call.

## Architecture (one paragraph)

A React single-page app talks to an Express REST API over JSON; the API talks to
PostgreSQL with the `pg` driver and raw, parameterised SQL. There is no ORM and no
TypeScript — the app is small enough that plain JavaScript + SQL is the most
readable choice. Auth is a JWT: the client stores the token after login and sends
it as a `Bearer` header; the server reads the user id out of the token, so every
query is scoped to that user. Dates are stored as Postgres `DATE` columns, and
"today" is always computed in Asia/Kolkata, on both the server and the client.
Redis is optional: when `REDIS_URL` is set it backs the report cache and the
BullMQ reminder queue; when it is not set (or unreachable) both features degrade
to nothing and the app works exactly as before.

```
Browser (React, Vite, port 5173)
   │  fetch /api/*, Authorization: Bearer <JWT>
   ▼
Express API (Node, port 4000) ── pg pool ──► PostgreSQL 16
   │  routes/auth.js · routes/readings.js · routes/reports.js
   │  routes/reminders.js · routes/doctor.js
   │  validation.js · reports.js · dates.js (pure, unit-tested)
   │  cache.js (Redis, optional) · reminders.js (BullMQ, optional)
   └─────────────── Redis 7 (optional) ◄── BullMQ worker (same process)
```

## How each feature works

### 1. Sign up / log in (`server/src/routes/auth.js`)

- `POST /api/auth/register` takes name, email, password, and an optional `role`
  (`patient` by default, or `doctor` — anything else is rejected with 400). The
  password is hashed with `bcrypt.hash(password, 10)` and only the hash is stored
  — the plain password never touches the database.
- `POST /api/auth/login` looks up the user by email and checks the password with
  `bcrypt.compare`. Wrong email and wrong password return the same message
  ("Incorrect email or password.") so the API does not leak which accounts exist.
- Both return `{ user, token }`. The user object includes the role. The token is a
  JWT signed with `JWT_SECRET`, valid 7 days, carrying only `{ userId }`.
- `src/middleware/auth.js` (`requireAuth`) verifies the token on every protected
  route and sets `req.userId` — and loads the role from the database into
  `req.userRole` (one small query per request). The user id never comes from a
  query parameter or request body — that is what makes "a user only sees their own
  readings" true.

### 2. Readings CRUD (`server/src/routes/readings.js`)

- `GET /api/readings?date=…&page=1&limit=20` — lists the user's readings, newest
  first, with `total` so the frontend can paginate. `limit` is capped at 100.
- `POST /api/readings` — validates, then inserts. Before inserting it checks
  (a) no existing reading for that user/date/slot, and (b) fewer than 4 readings
  that day. If two requests for the same slot arrive at the same instant and both
  pass the checks, the `UNIQUE (user_id, date, slot)` constraint rejects the
  second one — the `catch` maps Postgres error `23505` to the same duplicate
  message. That is the answer to "what happens if two requests update the same
  thing at once?"
- `PUT /api/readings/:id` — first checks the reading belongs to this user; if not,
  it returns 404 (not 403) so ids cannot be probed. Then the same validation and
  duplicate check, excluding the reading being edited.
- `DELETE /api/readings/:id` — deletes only where `id = ? AND user_id = ?`; 404 if
  nothing was deleted.
- **Doctors are blocked from all three writes** (`forbidDoctorWrites`, 403) — the
  check is in the API, not just hidden in the UI.
- Every successful write calls `req.cache.invalidateUser(userId)`, which deletes
  that user's cached reports so the next read recomputes.
- All values go through `$1, $2…` parameters, never string concatenation — no SQL
  injection.

### 3. Validation (`server/src/validation.js`)

One function, `validateReadingFields({ date, slot, value })`, returns the exact
error string from the brief or `null`. It is used by the API, and the same rules
are mirrored in the React form for instant feedback — but the server is the source
of truth; a request that skips the form still gets rejected. Rules in order:
empty value → whole number 40–600 → valid slot → valid date → not in the future.
The "whole number" check rejects decimals and text (`Number.isInteger` plus a
string round-trip check, so `"120.5"` and `"abc"` both fail).

### 4. Reports (`server/src/routes/reports.js`, `server/src/reports.js`)

- All three endpoints take `?date=` (default: today in IST) and return
  `{ start, end, count, highest, lowest, average, inRange, readings }`.
- Daily: `start = end = date`, and `readings` is the day's list with slots.
- Month-to-date: `start` is the 1st of the selected month (`dates.monthStart`).
- Monthly: the whole previous calendar month (`dates.previousMonthRange`), so
  15 Oct 2026 → 1–30 Sep 2026. Not "the last 30 days".
- Average is rounded to 1 decimal in `summarize()` (`Math.round(x * 10) / 10`).
  An empty list gives `count: 0` and `null` stats, and the frontend shows the
  friendly empty state.
- `inRangeSummary()` is plain arithmetic: fasting 80–130, after meals under 180,
  under 70 is low (ADA ranges for most non-pregnant adults with diabetes). It is
  descriptive statistics with a disclaimer, never a diagnosis, and never called
  "AI".
- **Caching:** each endpoint goes through `serveReport()`, which checks the Redis
  cache first (key `report:{userId}:{type}:{endDate}`, 1-hour TTL), computes from
  PostgreSQL on a miss, and stores the result. See section 7.

### 5. Frontend (`client/src/`)

- `api.js` — one `request()` helper: base URL from `VITE_API_URL`, token from
  `localStorage`, server error messages thrown as `Error`s. Also `listReminders`,
  `listPatients`, `patientReadings`, and the assignment calls (`getAssignment`,
  `listDoctors`, `setAssignment`).
- `App.jsx` — if no user is saved, shows `AuthForm`. If the user is a doctor, shows
  `DoctorView`. Otherwise loads the readings list, all three reports and the
  reminders in parallel (`Promise.all`) whenever the page, the selected date, or the
  user changes. Add/edit/delete show a toast confirmation (`Toast.jsx`, cleared
  after 3 seconds).
- `AuthForm.jsx` — sign-up / log-in; sign-up has a role picker (Patient / Doctor).
  Server errors are shown verbatim in an `aria-live` region.
- `ReadingForm.jsx` — add/edit form; the same form is reused for editing (the
  `key` prop remounts it with the reading's values). Server errors are shown
  verbatim in an `aria-live` region.
- `ReadingsList.jsx` — newest first, Edit fills the form, Delete removes the
  row, Previous/Next paginate using the `total` from the API. Values are
  colour-coded with the same ADA per-slot targets as the in-range %
  (fasting 80–130, other slots 70–180; amber outside target, red below 70).
- `ReportCard.jsx` — one report: four stat boxes (numbers stay neutral, so the
  colour of a value always agrees with the in-range %), the in-range line, the
  disclaimer, and (daily only) the readings list.
- `ReadingsChart.jsx` — Recharts area chart of the month's readings with a teal
  gradient fill under the line and the 70–180 band shaded (`ReferenceArea`). The
  x-axis labels only the first reading of each day so it stays readable; the
  tooltip shows the value plus the date and slot.
- `RemindersList.jsx` — the amber reminder banner; renders nothing when there are
  no reminders.
- `DoctorPicker.jsx` — "My doctor": the patient picks one doctor from the list of
  doctor accounts (or clears it). Only the picked doctor can view their readings.
- `SlotChips.jsx` — "Today's slots": four chips showing which of the day's slots
  are logged, from the daily report. Factual progress on the required 4-a-day
  structure — not a streak, not gamification.
- `DoctorView.jsx` — assigned patients (buttons), then the selected patient's
  readings with stat boxes and pagination. No write buttons anywhere.
- `readingValue.js` — the one place that maps a value to a colour tone
  (`valueTone`: low < 70, ok 70–180, high > 180) and the short slot labels.
- `styles.css` — plain CSS, no framework: teal/green design system, gradient
  header with a droplet wordmark, card shadows, rounded corners. Large tap targets
  (44px buttons), visible focus outlines, works at 360px wide. Verified
  responsive at 360 / 768 / 1280 / 1920px with no horizontal overflow and no
  clipped text. One layout lesson worth knowing: the report stat boxes used to
  be four columns everywhere with `white-space: nowrap` values, and that forced
  the whole reports grid 213px past the viewport at tablet width (grid items
  take their min-content width by default). The fix was `min-width: 0` on grid
  items, wrapping allowed on values, and four stat columns only on the
  full-width daily card — half-width cards use two columns.

### 6. Database (`server/migrations/`)

- `001_init.sql`: `users(id, name, email UNIQUE, password_hash, created_at)`;
  `readings(id, user_id → users, date DATE, slot CHECK, value 40–600 CHECK,
  UNIQUE (user_id, date, slot))`, plus an index on `(user_id, date)` since every
  report filters that way.
- `002_bonuses.sql`: `role` column on users (`patient` | `doctor`, default
  `patient`); `reminders(id, user_id → users, date, type, message,
  UNIQUE (user_id, date, type))` plus an index on `(user_id, date)`.
- `003_assignments.sql`: `assignments(id, doctor_id → users, patient_id →
  users, UNIQUE (doctor_id, patient_id), UNIQUE (patient_id))` — one doctor per
  patient — plus an index on `doctor_id`.
- `scripts/migrate.js` applies migration files in order and records them in
  `schema_migrations`, so re-running is safe.
- `scripts/seed.js` creates `demo@sweety.app` / `Demo1234` (patient, one fixed set
  of readings per day: previous month in full + this month to today) and
  `doctor@sweety.app` / `Demo1234` (doctor), and assigns the demo patient to the
  demo doctor. Re-running it never duplicates anything (`ON CONFLICT DO
  NOTHING`).

### 7. Redis report cache (`server/src/cache.js`)

- `ReportCache` wraps an ioredis client: `getReport / setReport / invalidateUser`,
  keys `report:{userId}:{type}:{date}`, TTL 1 hour.
- **Optional by design.** `createCacheFromEnv()` returns a disabled cache when
  `REDIS_URL` is unset. If Redis is unreachable, the first failed command logs one
  line ("Redis cache disabled: …") and disables the cache for the rest of the
  process — requests keep working from PostgreSQL. Verified live: with Redis
  stopped, reports still served and readings still wrote (201).
- **Correctness:** every reading write invalidates that user's cached reports, so
  a report is never stale after a change. Verified live: an empty report cached,
  a reading added, the key gone, the next read recomputed (count 1).
- **Tests:** `tests/cache.test.js` uses a fake Redis client (a `Map`) so the suite
  needs no Redis: a report is served from cache on the second request (proven by
  deleting the row from the database and still seeing it), and a write invalidates
  it (proven by the recomputed average).

### 8. BullMQ daily reminders (`server/src/reminders.js`)

- **The queue only decides *when*; a plain function decides *what*.**
  `runReminderCheck(db, date)` counts each patient's readings for that date
  and inserts one reminder row for every patient with fewer than 4, stating
  how many they logged (e.g. "You logged 2 of 4 readings today."). The
  `UNIQUE (user_id, date, type)` constraint makes it idempotent — run it
  twice and there is still one reminder. `GET /api/reminders` returns the
  logged-in user's own reminders.
- **Scheduling uses BullMQ v6's Job Scheduler API** (`queue.upsertJobScheduler`,
  pattern `0 20 * * *`, timezone `Asia/Kolkata`, id `daily-reminder`). I first
  used the old `repeat` option on `queue.add` — and caught by inspecting the
  scheduler that it runs the job once and does **not** repeat. The scheduler
  version was verified: one scheduler exists with `next` = today 20:00 IST and
  one delayed job waiting for it.
- **Optional like the cache:** `startReminderQueue()` returns `null` (and logs why)
  when `REDIS_URL` is unset or Redis does not answer a ping within 2 seconds.
  The API never hangs on a dead queue.
- **Manual run:** `npm run reminders` in `server/` runs the check once
  (`scripts/run-reminders.js`) — useful for trying it without waiting for 20:00.
- **Tests:** `tests/reminders.test.js` calls `runReminderCheck` directly against
  pg-mem: reminders for 0, 2 and 3 readings (with the exact messages), none for
  4 readings, zero created on a second run, and each user only sees their own
  reminders.

### 9. Doctor role and assignment (`server/src/routes/doctor.js`, `server/src/routes/assignments.js`, `server/src/routes/auth.js`)

- Role is chosen at sign-up (radio: Patient / Doctor, default Patient) and stored
  in `users.role`. The login response includes it, and the client shows the doctor
  view for `role === 'doctor'`.
- A patient picks one doctor in "My doctor" (`DoctorPicker.jsx`):
  `GET /api/assignments` returns the current doctor, `GET /api/assignments/doctors`
  lists doctor accounts, `POST /api/assignments { doctorId }` sets (or replaces)
  it, `{ doctorId: null }` clears it. The endpoints are patients-only (doctors get
  403), and the doctorId must be an existing doctor account (404 otherwise).
- `requireDoctor` (in the doctor router) returns 403 unless `req.userRole` is
  `'doctor'`. `GET /api/doctor/patients` lists only the patients assigned to that
  doctor (a join through `assignments`); `GET /api/doctor/patients/:id/readings`
  returns an assigned patient's readings, paginated — an unassigned (or unknown)
  patient answers 404 exactly as if they did not exist, so a doctor cannot probe
  for other patients.
- Doctors are blocked from writing in `routes/readings.js` (`forbidDoctorWrites`,
  403 on POST/PUT/DELETE). This is server-side — hiding the buttons in the UI
  would not be enough.
- **Tests:** `tests/doctor.test.js` — patient gets 403 on doctor endpoints; a
  doctor sees nobody until picked, then lists the assigned patient and reads
  their readings while another doctor still sees nothing; doctor gets 403 on
  add/edit/delete and the patient's reading is untouched; unknown role rejected
  at register. `tests/assignments.test.js` — pick, replace, clear; 404 for an
  unknown id or a patient as doctor; doctors get 403 on the assignment endpoints.

### 10. Frontend tests (`client/src/**/*.test.jsx`)

Vitest + React Testing Library + jsdom, run with `cd client && npm test`
(22 tests, ~6s). The `api` module is mocked with `vi.mock` (real `SLOTS` and
`todayIst` kept via `importOriginal`); only the API methods under test are stubbed.

- `ReadingForm.test.jsx` (5): empty value → "Please enter a glucose value.";
  value 39 → "Value must be between 40 and 600 mg/dl."; future date → "Date
  cannot be in the future."; a server rejection shows the exact message; a
  successful add calls `onSaved` with the returned reading.
- `ReportCard.test.jsx` (4): empty report → empty state; report with readings →
  Highest/Lowest/Average/Readings; in-range line; loading text.
- `AuthForm.test.jsx` (2): failed login shows "Incorrect email or password.";
  switching to register shows the Name field.
- `DoctorPicker.test.jsx` (3): doctor list + "no doctor" state; current doctor
  shown when picked; saving calls `setAssignment` with the picked id and
  confirms it.
- `SlotChips.test.jsx` (2): four chips, logged slots carry a check mark; another
  date is labelled with its date instead of "today".
- `Toast.test.jsx` (2): message renders in a polite live region; nothing renders
  without a message.
- `readingValue.test.js` (4): fasting uses 80–130, other slots 70–180, below 70
  always low, and the broad 70–180 band when no slot is given.
- Two things the tests taught: Vitest without `globals` needs explicit
  `afterEach(cleanup)` (in `src/setupTests.js`), and jsdom's native `min`/`max`
  validation blocks button-click submits, so the out-of-range and future-date
  cases submit the form directly with `fireEvent.submit`.

## Tests

- `cd server && npm test` — **25 tests** (~7s, no database or Redis needed):
  - `validation-reports.test.js` — pure-logic tests: empty value, 39/40/600/601,
    decimals, future dates, average to 1 decimal, month boundaries (including the
    Jan → Dec year boundary), empty state, in-range counts.
  - `api.test.js` — end-to-end through the real Express app: register/login,
    duplicate slot (exact message), 4-per-day, future date, cross-user isolation
    (user B gets 404 on read/edit/delete of user A's reading), the three report
    ranges, pagination (`total` + pages).
  - `cache.test.js` — report served from cache on the second request; a write
    invalidates it.
  - `reminders.test.js` — reminders for 0, 2 and 3 readings (exact messages),
    none for 4 readings, none on a re-run, each user sees only their own.
  - `doctor.test.js` — patient 403 on doctor endpoints; doctor sees nobody until
    picked, then reads the assigned patient's readings while another doctor sees
    nothing; doctor 403 on add/edit/delete; unknown role rejected.
  - `assignments.test.js` — pick, replace, clear; 404 for unknown id or a patient
    as doctor; doctors get 403 on the assignment endpoints.
- `cd client && npm test` — **22 tests** (Vitest + Testing Library, see section 10).

## Likely interview questions (short answers)

**Why is validation in three places (form, API, DB)?**
The form is for instant feedback; the API is the real check because anyone can
call it directly; the DB constraint is the backstop for two requests arriving at
the same time. Each layer catches what the one above it cannot.

**Why `DATE` and not a timestamp?**
A reading belongs to a calendar day, not a moment. A timestamp would make the
future-date rule and the month reports depend on the time of day and the server's
timezone. "Today" is computed in Asia/Kolkata because the user is in India.

**What happens if two requests add the same slot at the same time?**
Both pass the app-level check, both try to insert, Postgres allows one and rejects
the other with a unique-violation (23505), which the route maps to the duplicate
error message. No duplicate is ever stored.

**What happens if the database goes down mid-request?**
Express 4 does not forward rejected promises from async route handlers to the
error middleware — without a wrapper, a thrown error hangs the request and can
crash Node on an unhandled rejection. Every async handler is wrapped in
`server/src/asyncHandler.js`, which forwards rejections to `next(err)`, and the
central error handler in `app.js` answers with a plain 500 JSON, never a stack
trace or database detail. I proved it two ways: three regression tests stub the
database to throw and expect that clean 500, and a live check ran the API
against a non-existent database — readings, login and an uncached report all
returned the 500 in ~15ms instead of hanging. (A cached report still serves
from Redis while the database is down, which is a side benefit of the cache.)

**How do you know user B can't see user A's data?**
Every readings/report query has `WHERE user_id = $1` with the id from the JWT,
and there is a test that registers two users and asserts B gets an empty list and
404s on A's reading id.

**How does the Redis cache stay correct?**
Keys are per (user, report type, date) with a 1-hour TTL, and every reading write
deletes that user's cached reports. The worst case is a report that is up to an
hour old *only if no write happened* — and any write clears it. A test proves it:
delete the row from the database and the cached report still shows it; then write
a new reading and the next read recomputes.

**What happens if Redis goes down?**
Nothing the user sees. The cache wrapper catches the failure, logs one line, and
disables caching for the rest of the process — reports come from PostgreSQL.
The reminder queue is only started if Redis answers a ping at boot; otherwise it
is skipped with a log line. Verified live by stopping Redis mid-run.

**How is the reminder job idempotent?**
The check inserts one row per patient with fewer than 4 readings that day,
stating how many they logged, and the `UNIQUE (user_id, date, type)` constraint
makes a second run a no-op (`ON CONFLICT DO NOTHING`). The job itself is a
BullMQ Job Scheduler (`upsertJobScheduler`, daily 20:00 IST) — the old `repeat`
option on `queue.add` looks like it works but only runs once, which I caught by
inspecting the scheduler list.

**How is the doctor kept read-only — and how does assignment work?**
Three layers: the doctor router returns 403 for non-doctors, the readings
write routes return 403 for doctors (`req.userRole`, loaded per request in the
auth middleware), and the doctor endpoints join through the `assignments` table,
so a doctor only sees patients who picked them — anyone else answers 404. A
patient picks one doctor (`POST /api/assignments`); picking another replaces
it. The UI has no write buttons for doctors, but that is cosmetic — the API is
the enforcement. Tests cover all three write verbs, the patient 403, and the
assignment pick/replace/clear/404 cases.

**What would you change at 100× traffic?**
Paginate the reports the same way readings are paginated (or aggregate in SQL
with `MIN/MAX/AVG` instead of loading rows), add an index per query pattern, move
auth to httpOnly cookies, and put the API behind a real migration + backup story.
The schema already has the index the reports need. The cache would also start to
matter — right now it is a correctness exercise more than a performance one.

**What are you least happy with?**
Three honest ones: (1) the JWT lives in `localStorage`, so an XSS flaw could
steal it — httpOnly cookies would be better; (2) a reminder is a row the user
sees when they open the app, not a real nudge — there is no email/push channel;
(3) `docker-compose.yml` validates and every service was verified by running it
manually, but the containerised run itself was not possible on the build machine
(its Docker daemon cannot create networks, and its Docker Hub pulls time out) —
see the verification section.

## Verification done on the build machine

- `npm test` (server) — 28/28 pass (validation, reports, API, auth isolation,
  pagination, cache, reminders, doctor, assignments, error handling).
  `npm test` (client) — 22/22 pass. `npm run lint` passes in both
  `server/` and `client/`.
- Real PostgreSQL 16 + Redis 7: migrate + seed (164 readings, demo patient +
  demo doctor, patient assigned to doctor), then curl checks — login, daily
  report (average 144.5), 39 rejected, duplicate slot rejected with the exact
  message, monthly report 1–30 Nov (120 readings, average 137.6).
- Cache, live: report cached in Redis after the first read; a reading write
  removed the key and the next read recomputed; with Redis stopped, reports still
  served and writes still returned 201.
- Reminders, live: patients with 0, 2 and 3 readings got exactly 1 reminder each
  stating the count; a patient with 4 got none; a second run created 0. The
  BullMQ scheduler was inspected: one scheduler (`daily-reminder`, `0 20 * * *`,
  `Asia/Kolkata`) with one delayed job for 20:00 IST.
- Doctor + assignment, live: the demo doctor lists only the assigned demo patient
  and reads their 164 readings, and gets 403 on POST/PUT/DELETE; a patient gets
  403 on the doctor endpoints; a second doctor with no assignment sees an empty
  list and 404 on the patient's readings; the patient picked the doctor through
  the "My doctor" picker in the UI.
- Error handling, live: the API was run against a non-existent database —
  readings GET, login and an uncached daily report all returned the central
  handler's clean 500 JSON in ~15ms instead of hanging. A cached report still
  served from Redis while the database was down.
- Client: `npm run build` passes; the app was driven in a headless browser —
  login as the demo patient and as the demo doctor, all three reports + chart
  render, validation and duplicate errors show the exact messages, the slot chips
  show the logged slots, adding a reading shows a toast, the reminder banner
  shows for a patient with a reminder, the doctor view lists only the assigned
  patient and their readings (screenshots in `screenshots/`).
- Fresh-clone check: cloned the pushed repo to a new folder and followed the
  README's manual install steps exactly (see commit history for the result).

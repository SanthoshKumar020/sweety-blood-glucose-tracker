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

```
Browser (React, Vite, port 5173)
   │  fetch /api/*, Authorization: Bearer <JWT>
   ▼
Express API (Node, port 4000) ── pg pool ──► PostgreSQL 16
   │  routes/auth.js · routes/readings.js · routes/reports.js
   │  validation.js · reports.js · dates.js (pure, unit-tested)
```

## How each feature works

### 1. Sign up / log in (`server/src/routes/auth.js`)

- `POST /api/auth/register` takes name, email, password. The password is hashed
  with `bcrypt.hash(password, 10)` and only the hash is stored — the plain password
  never touches the database.
- `POST /api/auth/login` looks up the user by email and checks the password with
  `bcrypt.compare`. Wrong email and wrong password return the same message
  ("Incorrect email or password.") so the API does not leak which accounts exist.
- Both return `{ user, token }`. The token is a JWT signed with `JWT_SECRET`,
  valid 7 days, carrying only `{ userId }`.
- `src/middleware/auth.js` (`requireAuth`) verifies the token on every protected
  route and sets `req.userId`. The user id never comes from a query parameter or
  request body — that is what makes "a user only sees their own readings" true.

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

### 5. Frontend (`client/src/`)

- `api.js` — one `request()` helper: base URL from `VITE_API_URL`, token from
  `localStorage`, server error messages thrown as `Error`s.
- `App.jsx` — if no user is saved, shows `AuthForm`; otherwise loads the readings
  list and all three reports in parallel (`Promise.all`) whenever the page, the
  selected date, or the user changes.
- `ReadingForm.jsx` — add/edit form; the same form is reused for editing (the
  `key` prop remounts it with the reading's values). Server errors are shown
  verbatim in an `aria-live` region.
- `ReadingsList.jsx` — newest first, Edit fills the form, Delete removes the
  row, Previous/Next paginate using the `total` from the API.
- `ReportCard.jsx` — one report: four stat boxes, the in-range line, the
  disclaimer, and (daily only) the readings list.
- `ReadingsChart.jsx` — Recharts line chart of the month's readings with the
  70–180 band shaded (`ReferenceArea`). The x-axis labels only the first reading
  of each day so it stays readable.
- `styles.css` — plain CSS, no framework. Large tap targets (44px buttons),
  visible focus outlines, works at 360px wide.

### 6. Database (`server/migrations/001_init.sql`)

- `users(id, name, email UNIQUE, password_hash, created_at)`.
- `readings(id, user_id → users, date DATE, slot CHECK, value 40–600 CHECK,
  UNIQUE (user_id, date, slot))`, plus an index on `(user_id, date)` since every
  report filters that way.
- `scripts/migrate.js` applies migration files in order and records them in
  `schema_migrations`, so re-running is safe.
- `scripts/seed.js` creates `demo@sweety.app` / `Demo1234` and one fixed set of
  readings per day (previous month in full + this month to today). Re-running it
  never duplicates anything (`ON CONFLICT DO NOTHING`).

## Tests

`server/tests/` — run with `cd server && npm test` (16 tests, ~3s, no database
server needed; API tests use pg-mem, an in-memory Postgres):

- `validation-reports.test.js` — pure-logic tests: empty value, 39/40/600/601,
  decimals, future dates, average to 1 decimal, month boundaries (including the
  Jan → Dec year boundary), empty state, in-range counts.
- `api.test.js` — end-to-end through the real Express app: register/login,
  duplicate slot (exact message), 4-per-day, future date, cross-user isolation
  (user B gets 404 on read/edit/delete of user A's reading), the three report
  ranges, pagination (`total` + pages).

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

**How do you know user B can't see user A's data?**
Every readings/report query has `WHERE user_id = $1` with the id from the JWT,
and there is a test that registers two users and asserts B gets an empty list and
404s on A's reading id.

**Why no Redis / BullMQ / Doctor role?**
Reports query at most ~120 rows a month — already instant, and a cache could serve
stale data after an edit. A BullMQ job that only logs is not a reminder. A Doctor
role would break the core promise ("only your own readings") unless the
authorisation is perfect. All three are listed honestly in the README under
"What I'd do next", with the design sketched.

**What would you change at 100× traffic?**
Paginate the reports the same way readings are paginated (or aggregate in SQL
with `MIN/MAX/AVG` instead of loading rows), add an index per query pattern, move
auth to httpOnly cookies, and put the API behind a real migration + backup story.
The schema already has the index the reports need.

**What are you least happy with?**
Three honest ones: (1) the JWT lives in `localStorage`, so an XSS flaw could
steal it — httpOnly cookies would be better; (2) there are no React Testing
Library tests for the form, only backend tests; (3) `docker-compose.yml` is
syntax-checked but was not run end-to-end on the build machine (its Docker
daemon cannot create networks in that VM) — the manual install path was verified
end-to-end instead, and the compose file is the standard three-service layout.

## Verification done on the build machine

- `npm test` — 16/16 pass (validation, reports, API, auth isolation, pagination).
- Real PostgreSQL 16: migrate + seed (164 readings), then curl checks — login,
  daily report (average 144.5), 39 rejected, duplicate slot rejected with the exact
  message, monthly report 1–30 Nov (120 readings, average 137.6).
- Client: `npm run build` passes; the app was driven in a headless browser —
  login as the demo user, all three reports + chart render, validation and
  duplicate errors show the exact messages (screenshots in `screenshots/`).
- Fresh-clone check: cloned the pushed repo to a new folder and followed the
  README's manual install steps exactly (see commit history for the result).

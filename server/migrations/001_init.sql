-- Sweety schema — run with `npm run migrate` (applies every file in order).
-- One table per concept, foreign keys on, and a UNIQUE constraint that makes
-- "one reading per slot per day" true even if two requests arrive at once.

CREATE TABLE IF NOT EXISTS users (
  id         SERIAL PRIMARY KEY,
  name       TEXT NOT NULL,
  email      TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS readings (
  id         SERIAL PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  -- DATE, not a timestamp: a reading belongs to a calendar day in IST.
  date       DATE NOT NULL,
  slot       TEXT NOT NULL CHECK (slot IN (
               'Morning (fasting)',
               'After breakfast',
               'After lunch',
               'After dinner'
             )),
  value      INTEGER NOT NULL CHECK (value BETWEEN 40 AND 600),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, date, slot)
);

CREATE INDEX IF NOT EXISTS readings_user_date_idx ON readings (user_id, date);

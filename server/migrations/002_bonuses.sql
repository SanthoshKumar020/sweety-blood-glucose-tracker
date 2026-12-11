-- Bonus features: doctor role + daily reminders.
-- Run with `npm run migrate` (applies every file in order, once each).

-- 'patient' is the default. A 'doctor' can view patients' readings but
-- can never add, edit or delete them (enforced in the API, not just the UI).
ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'patient'
  CHECK (role IN ('patient', 'doctor'));

-- Reminders are persisted rows, not log lines: the daily BullMQ job creates
-- one per patient per day, and the UNIQUE constraint makes re-runs
-- idempotent — run the job twice and there is still only one reminder.
CREATE TABLE IF NOT EXISTS reminders (
  id         SERIAL PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  date       DATE NOT NULL,
  type       TEXT NOT NULL DEFAULT 'daily',
  message    TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, date, type)
);

CREATE INDEX IF NOT EXISTS reminders_user_date_idx ON reminders (user_id, date);

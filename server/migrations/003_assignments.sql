-- Doctor–patient assignments: a doctor only sees the patients assigned to
-- them (the brief: a doctor "can view reports of patients assigned to
-- them"). A patient picks one doctor ("My doctor"); picking another
-- replaces the old one, so UNIQUE (patient_id) enforces one doctor per
-- patient. Run with `npm run migrate` (applies every file in order, once
-- each).

CREATE TABLE IF NOT EXISTS assignments (
  id         SERIAL PRIMARY KEY,
  doctor_id  INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  patient_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (doctor_id, patient_id),
  UNIQUE (patient_id)
);

CREATE INDEX IF NOT EXISTS assignments_doctor_idx ON assignments (doctor_id);

const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { toReading } = require('./readings');

const router = express.Router();
router.use(requireAuth);

// Every doctor route runs through this: only role='doctor' gets in.
// Patients (and anyone else) get a 403 — they cannot list patients or
// read another patient's readings.
async function requireDoctor(req, res, next) {
  if (req.userRole !== 'doctor') {
    return res.status(403).json({ error: 'Only doctors can view patient reports.' });
  }
  next();
}

router.use(requireDoctor);

// GET /api/doctor/patients — every patient account, for the doctor's list.
router.get('/patients', async (req, res) => {
  const { rows } = await req.db.query(
    "SELECT id, name, email FROM users WHERE role = 'patient' ORDER BY name"
  );
  res.json({ patients: rows });
});

// GET /api/doctor/patients/:id/readings — one patient's readings, read-only.
// Paginated like GET /readings; the doctor cannot change anything here.
router.get('/patients/:id/readings', async (req, res) => {
  const patient = await req.db.query(
    "SELECT id, name, email FROM users WHERE id = $1 AND role = 'patient'",
    [req.params.id]
  );
  if (patient.rows.length === 0) {
    return res.status(404).json({ error: 'Patient not found.' });
  }
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
  const offset = (page - 1) * limit;
  const params = [req.params.id];
  let where = 'WHERE user_id = $1';
  if (req.query.date) {
    params.push(req.query.date);
    where += ` AND date = $${params.length}`;
  }
  const totalResult = await req.db.query(
    `SELECT COUNT(*)::int AS total FROM readings ${where}`,
    params
  );
  const { rows } = await req.db.query(
    `SELECT id, date, slot, value FROM readings ${where}
     ORDER BY date DESC, created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, offset]
  );
  res.json({
    patient: patient.rows[0],
    readings: rows.map(toReading),
    total: totalResult.rows[0].total,
    page,
    limit,
  });
});

module.exports = router;

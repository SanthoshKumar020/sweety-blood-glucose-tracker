const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { asyncHandler } = require('../asyncHandler');

const router = express.Router();
router.use(requireAuth);

// "My doctor": only patients pick a doctor. Doctors get a 403 here —
// their side of the assignment is the read-only patient list at
// /api/doctor/patients, which only shows patients assigned to them.
function requirePatient(req, res, next) {
  if (req.userRole !== 'patient') {
    return res.status(403).json({ error: 'Only patients can choose a doctor.' });
  }
  next();
}

router.use(requirePatient);

// GET /api/assignments — the logged-in patient's current doctor, if any.
router.get('/', asyncHandler(async (req, res) => {
  const { rows } = await req.db.query(
    `SELECT u.id, u.name, u.email FROM users u
     JOIN assignments a ON a.doctor_id = u.id
     WHERE a.patient_id = $1`,
    [req.userId]
  );
  res.json({ doctor: rows[0] || null });
}));

// GET /api/assignments/doctors — every doctor account, for the picker.
router.get('/doctors', asyncHandler(async (req, res) => {
  const { rows } = await req.db.query(
    "SELECT id, name, email FROM users WHERE role = 'doctor' ORDER BY name"
  );
  res.json({ doctors: rows });
}));

// POST /api/assignments { doctorId } — pick (or replace) the patient's
// doctor. { doctorId: null } clears the assignment. The doctorId must be
// an existing doctor account, otherwise 404.
router.post('/', asyncHandler(async (req, res) => {
  const { doctorId } = req.body || {};
  if (doctorId === null || doctorId === undefined) {
    await req.db.query('DELETE FROM assignments WHERE patient_id = $1', [req.userId]);
    return res.json({ doctor: null });
  }
  const doctor = await req.db.query(
    "SELECT id, name, email FROM users WHERE id = $1 AND role = 'doctor'",
    [doctorId]
  );
  if (doctor.rows.length === 0) {
    return res.status(404).json({ error: 'Doctor not found.' });
  }
  // One doctor per patient: replace any previous assignment.
  await req.db.query('DELETE FROM assignments WHERE patient_id = $1', [req.userId]);
  await req.db.query(
    'INSERT INTO assignments (doctor_id, patient_id) VALUES ($1, $2)',
    [doctorId, req.userId]
  );
  res.json({ doctor: doctor.rows[0] });
}));

module.exports = router;

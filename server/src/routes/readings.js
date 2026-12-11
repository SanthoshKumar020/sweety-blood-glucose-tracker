const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { asyncHandler } = require('../asyncHandler');
const { SLOTS, validateReadingFields } = require('../validation');

const router = express.Router();
router.use(requireAuth);

// Slot order for display: morning first, dinner last.
const SLOT_ORDER = Object.fromEntries(SLOTS.map((s, i) => [s, i]));

function sortReadings(rows) {
  return rows.sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    return SLOT_ORDER[a.slot] - SLOT_ORDER[b.slot];
  });
}

function toReading(row) {
  return {
    id: row.id,
    date: row.date instanceof Date ? row.date.toISOString().slice(0, 10) : row.date,
    slot: row.slot,
    value: row.value,
  };
}

// "an After lunch reading", but "a Morning (fasting) reading" — the
// assignment's example message uses "an", so match it per slot.
function duplicateError(slot) {
  const article = /^[aeiou]/i.test(slot) ? 'an' : 'a';
  return `You already have ${article} ${slot} reading for this date.`;
}

// Doctors are read-only: they may view patients' readings through the
// doctor endpoints, but they can never add, edit or delete a reading.
// This is enforced here in the API, not just hidden in the UI.
function forbidDoctorWrites(req, res) {
  if (req.userRole === 'doctor') {
    res.status(403).json({ error: 'Doctors have read-only access and cannot change readings.' });
    return true;
  }
  return false;
}

// GET /api/readings?date=YYYY-MM-DD&page=1&limit=20
// Without a date it returns all of the user's readings, newest first.
// `total` lets the frontend paginate; limit is capped server-side at 100.
router.get('/', asyncHandler(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
  const offset = (page - 1) * limit;
  const params = [req.userId];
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
  res.json({ readings: rows.map(toReading), total: totalResult.rows[0].total, page, limit });
}));

// POST /api/readings
router.post('/', asyncHandler(async (req, res) => {
  if (forbidDoctorWrites(req, res)) return;
  const { date, slot, value } = req.body || {};
  const fieldError = validateReadingFields({ date, slot, value });
  if (fieldError) return res.status(400).json({ error: fieldError });

  // One reading per slot per day.
  const dup = await req.db.query(
    'SELECT id FROM readings WHERE user_id = $1 AND date = $2 AND slot = $3',
    [req.userId, date, slot]
  );
  if (dup.rows.length > 0) {
    return res.status(400).json({ error: duplicateError(slot) });
  }
  // Maximum 4 readings per day.
  const count = await req.db.query(
    'SELECT COUNT(*)::int AS count FROM readings WHERE user_id = $1 AND date = $2',
    [req.userId, date]
  );
  if (count.rows[0].count >= 4) {
    return res.status(400).json({ error: 'You can add only 4 readings per day.' });
  }

  try {
    const { rows } = await req.db.query(
      'INSERT INTO readings (user_id, date, slot, value) VALUES ($1, $2, $3, $4) RETURNING id, date, slot, value',
      [req.userId, date, slot, value]
    );
    // A new reading changes every report, so drop the cached ones.
    await req.cache.invalidateUser(req.userId);
    res.status(201).json({ reading: toReading(rows[0]) });
  } catch (err) {
    // The UNIQUE (user_id, date, slot) constraint is the backstop: if two
    // requests for the same slot arrive at the same time, the second one
    // fails here instead of creating a duplicate.
    if (err.code === '23505') {
      return res.status(400).json({ error: duplicateError(slot) });
    }
    throw err;
  }
}));

// PUT /api/readings/:id — a user can only edit their own reading; anything
// else looks like "not found" so ids cannot be probed.
router.put('/:id', asyncHandler(async (req, res) => {
  if (forbidDoctorWrites(req, res)) return;
  const { date, slot, value } = req.body || {};
  const fieldError = validateReadingFields({ date, slot, value });
  if (fieldError) return res.status(400).json({ error: fieldError });

  const existing = await req.db.query(
    'SELECT id FROM readings WHERE id = $1 AND user_id = $2',
    [req.params.id, req.userId]
  );
  if (existing.rows.length === 0) {
    return res.status(404).json({ error: 'Reading not found.' });
  }
  const dup = await req.db.query(
    'SELECT id FROM readings WHERE user_id = $1 AND date = $2 AND slot = $3 AND id <> $4',
    [req.userId, date, slot, req.params.id]
  );
  if (dup.rows.length > 0) {
    return res.status(400).json({ error: duplicateError(slot) });
  }
  try {
    const { rows } = await req.db.query(
      'UPDATE readings SET date = $1, slot = $2, value = $3, updated_at = NOW() WHERE id = $4 AND user_id = $5 RETURNING id, date, slot, value',
      [date, slot, value, req.params.id, req.userId]
    );
    await req.cache.invalidateUser(req.userId);
    res.json({ reading: toReading(rows[0]) });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(400).json({ error: duplicateError(slot) });
    }
    throw err;
  }
}));

// DELETE /api/readings/:id
router.delete('/:id', asyncHandler(async (req, res) => {
  if (forbidDoctorWrites(req, res)) return;
  const { rowCount } = await req.db.query(
    'DELETE FROM readings WHERE id = $1 AND user_id = $2',
    [req.params.id, req.userId]
  );
  if (rowCount === 0) {
    return res.status(404).json({ error: 'Reading not found.' });
  }
  await req.cache.invalidateUser(req.userId);
  res.status(204).send();
}));

module.exports = router;
module.exports.sortReadings = sortReadings;
module.exports.toReading = toReading;

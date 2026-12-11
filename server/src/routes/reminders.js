const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { asyncHandler } = require('../asyncHandler');

const router = express.Router();
router.use(requireAuth);

// GET /api/reminders — the logged-in user's own reminders, newest first.
// A user can only ever see their own rows (user_id comes from the token).
router.get('/', asyncHandler(async (req, res) => {
  const { rows } = await req.db.query(
    'SELECT id, date, type, message, created_at FROM reminders WHERE user_id = $1 ORDER BY date DESC, created_at DESC LIMIT 50',
    [req.userId]
  );
  res.json({
    reminders: rows.map((r) => ({
      id: r.id,
      date: r.date instanceof Date ? r.date.toISOString().slice(0, 10) : r.date,
      type: r.type,
      message: r.message,
      createdAt: r.created_at,
    })),
  });
}));

module.exports = router;

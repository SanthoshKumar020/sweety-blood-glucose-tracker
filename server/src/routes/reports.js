const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { summarize, inRangeSummary, monthStart, previousMonthRange } = require('../reports');
const { todayIst } = require('../dates');
const { toReading, sortReadings } = require('./readings');

const router = express.Router();
router.use(requireAuth);

async function readingsBetween(db, userId, start, end) {
  const { rows } = await db.query(
    'SELECT id, date, slot, value FROM readings WHERE user_id = $1 AND date >= $2 AND date <= $3',
    [userId, start, end]
  );
  return sortReadings(rows.map(toReading));
}

function buildReport(start, end, readings) {
  return {
    start,
    end,
    ...summarize(readings),
    inRange: inRangeSummary(readings),
    readings,
  };
}

// Daily: the selected date only. Also lists each reading with its slot.
router.get('/daily', async (req, res) => {
  const date = req.query.date || todayIst();
  const readings = await readingsBetween(req.db, req.userId, date, date);
  res.json(buildReport(date, date, readings));
});

// Month-to-date: 1st of the month up to the selected date.
router.get('/month-to-date', async (req, res) => {
  const date = req.query.date || todayIst();
  const start = monthStart(date);
  const readings = await readingsBetween(req.db, req.userId, start, date);
  res.json(buildReport(start, date, readings));
});

// Monthly: the whole previous month (not the last 30 days).
router.get('/monthly', async (req, res) => {
  const date = req.query.date || todayIst();
  const { start, end } = previousMonthRange(date);
  const readings = await readingsBetween(req.db, req.userId, start, end);
  res.json(buildReport(start, end, readings));
});

module.exports = router;

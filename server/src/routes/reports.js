const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { asyncHandler } = require('../asyncHandler');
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

// One path for every report: check the Redis cache first (keyed by user,
// report type and end date), compute from PostgreSQL on a miss, then store
// the result for an hour. If Redis is disabled the cache calls are no-ops
// and nothing here changes.
async function serveReport(req, res, type, start, end) {
  const cached = await req.cache.getReport(req.userId, type, end);
  if (cached) return res.json(cached);
  const readings = await readingsBetween(req.db, req.userId, start, end);
  const report = buildReport(start, end, readings);
  await req.cache.setReport(req.userId, type, end, report);
  res.json(report);
}

// Daily: the selected date only. Also lists each reading with its slot.
router.get('/daily', asyncHandler(async (req, res) => {
  const date = req.query.date || todayIst();
  await serveReport(req, res, 'daily', date, date);
}));

// Month-to-date: 1st of the month up to the selected date.
router.get('/month-to-date', asyncHandler(async (req, res) => {
  const date = req.query.date || todayIst();
  await serveReport(req, res, 'month-to-date', monthStart(date), date);
}));

// Monthly: the whole previous month (not the last 30 days).
router.get('/monthly', asyncHandler(async (req, res) => {
  const date = req.query.date || todayIst();
  const { start, end } = previousMonthRange(date);
  await serveReport(req, res, 'monthly', start, end);
}));

module.exports = router;

// Report maths — pure functions, easy to unit-test without a database.
const { monthStart, previousMonthRange } = require('./dates');

/** Summarise a list of readings: { count, highest, lowest, average }. */
function summarize(readings) {
  const count = readings.length;
  if (count === 0) {
    return { count: 0, highest: null, lowest: null, average: null };
  }
  const values = readings.map((r) => r.value);
  const highest = Math.max(...values);
  const lowest = Math.min(...values);
  const average = Math.round((values.reduce((a, b) => a + b, 0) / count) * 10) / 10;
  return { count, highest, lowest, average };
}

/**
 * Honest, rule-based in-range summary (ADA target ranges for most
 * non-pregnant adults with diabetes: fasting 80-130 mg/dl, after meals
 * under 180 mg/dl, under 70 mg/dl is low). Descriptive statistics only —
 * never a diagnosis. The frontend shows the "targets vary, ask your doctor"
 * disclaimer next to these numbers.
 */
function inRangeSummary(readings) {
  let inRange = 0;
  let below70 = 0;
  let above180 = 0;
  for (const r of readings) {
    if (r.value < 70) below70 += 1;
    if (r.value > 180) above180 += 1;
    const low = r.slot === 'Morning (fasting)' ? 80 : 70;
    const high = r.slot === 'Morning (fasting)' ? 130 : 180;
    if (r.value >= low && r.value <= high) inRange += 1;
  }
  const count = readings.length;
  return {
    count,
    inRange,
    below70,
    above180,
    inRangePercent: count === 0 ? null : Math.round((inRange / count) * 1000) / 10,
  };
}

module.exports = { summarize, inRangeSummary, monthStart, previousMonthRange };

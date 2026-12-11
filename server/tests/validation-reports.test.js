const test = require('node:test');
const assert = require('node:assert/strict');
const { validateReadingFields, SLOTS } = require('../src/validation');
const { summarize, inRangeSummary, monthStart, previousMonthRange } = require('../src/reports');
const { todayIst, isFutureDate } = require('../src/dates');

// Validation boundaries: the brief's exact rules, tested at the edges.
test('validation: empty value', () => {
  assert.equal(
    validateReadingFields({ date: '2026-12-10', slot: SLOTS[0], value: '' }),
    'Please enter a glucose value.'
  );
  assert.equal(
    validateReadingFields({ date: '2026-12-10', slot: SLOTS[0], value: undefined }),
    'Please enter a glucose value.'
  );
});

test('validation: 39 and 601 are rejected, 40 and 600 pass', () => {
  const base = { date: '2026-12-10', slot: SLOTS[0] };
  assert.equal(validateReadingFields({ ...base, value: 39 }), 'Value must be between 40 and 600 mg/dl.');
  assert.equal(validateReadingFields({ ...base, value: 601 }), 'Value must be between 40 and 600 mg/dl.');
  assert.equal(validateReadingFields({ ...base, value: 40 }), null);
  assert.equal(validateReadingFields({ ...base, value: 600 }), null);
});

test('validation: decimals and text are rejected (whole numbers only)', () => {
  const base = { date: '2026-12-10', slot: SLOTS[0] };
  assert.equal(validateReadingFields({ ...base, value: 120.5 }), 'Value must be between 40 and 600 mg/dl.');
  assert.equal(validateReadingFields({ ...base, value: 'abc' }), 'Value must be between 40 and 600 mg/dl.');
});

test('validation: future date is rejected', () => {
  // A date one year from now is in the future in any timezone.
  const nextYear = `${Number(todayIst().slice(0, 4)) + 1}-01-01`;
  assert.equal(isFutureDate(nextYear), true);
  assert.equal(
    validateReadingFields({ date: nextYear, slot: SLOTS[0], value: 120 }),
    'Date cannot be in the future.'
  );
  assert.equal(validateReadingFields({ date: todayIst(), slot: SLOTS[0], value: 120 }), null);
});

// Report maths.
test('reports: average rounds to 1 decimal', () => {
  const s = summarize([{ value: 100 }, { value: 101 }, { value: 102 }]);
  assert.deepEqual(s, { count: 3, highest: 102, lowest: 100, average: 101 });
  assert.equal(summarize([{ value: 100 }, { value: 101 }]).average, 100.5);
});

test('reports: empty list gives a friendly empty state', () => {
  assert.deepEqual(summarize([]), { count: 0, highest: null, lowest: null, average: null });
  assert.equal(inRangeSummary([]).inRangePercent, null);
});

test('reports: month-to-date starts on the 1st', () => {
  assert.equal(monthStart('2026-10-15'), '2026-10-01');
});

test('reports: monthly is the whole previous month, including year boundary', () => {
  assert.deepEqual(previousMonthRange('2026-10-15'), { start: '2026-09-01', end: '2026-09-30' });
  assert.deepEqual(previousMonthRange('2026-01-15'), { start: '2025-12-01', end: '2025-12-31' });
  assert.deepEqual(previousMonthRange('2026-03-10'), { start: '2026-02-01', end: '2026-02-28' });
});

test('reports: in-range summary counts below 70 and above 180', () => {
  const r = inRangeSummary([
    { slot: 'Morning (fasting)', value: 100 }, // in range
    { slot: 'Morning (fasting)', value: 65 }, // below 70, out of range
    { slot: 'After lunch', value: 200 }, // above 180, out of range
    { slot: 'After lunch', value: 150 }, // in range
  ]);
  assert.equal(r.count, 4);
  assert.equal(r.inRange, 2);
  assert.equal(r.below70, 1);
  assert.equal(r.above180, 1);
  assert.equal(r.inRangePercent, 50);
});

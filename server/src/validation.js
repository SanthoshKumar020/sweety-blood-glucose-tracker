// Reading validation. The exact error strings come from the assignment brief
// and are returned verbatim by the API, so the frontend can show them as-is.
const SLOTS = [
  'Morning (fasting)',
  'After breakfast',
  'After lunch',
  'After dinner',
];

const { isFutureDate } = require('./dates');

/**
 * Validate a reading's fields (not the per-user duplicate / 4-per-day rules,
 * which need the database). Returns an error string, or null when valid.
 */
function validateReadingFields({ date, slot, value }) {
  if (value === undefined || value === null || value === '') {
    return 'Please enter a glucose value.';
  }
  // Must be a whole number: reject decimals, text and anything outside 40-600.
  const num = typeof value === 'number' ? value : Number(value);
  if (
    typeof value === 'boolean' ||
    !Number.isInteger(num) ||
    String(value).trim() !== String(num) ||
    num < 40 ||
    num > 600
  ) {
    return 'Value must be between 40 and 600 mg/dl.';
  }
  if (!SLOTS.includes(slot)) {
    return 'Please choose a time slot.';
  }
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return 'Please choose a valid date.';
  }
  if (isFutureDate(date)) {
    return 'Date cannot be in the future.';
  }
  return null;
}

module.exports = { SLOTS, validateReadingFields };

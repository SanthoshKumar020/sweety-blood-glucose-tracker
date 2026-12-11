// Date helpers. All "today" logic uses Asia/Kolkata, because the user is in
// India: a UTC "today" would be the wrong day for much of the IST evening.
const TIME_ZONE = 'Asia/Kolkata';

/** Today's date in IST as 'YYYY-MM-DD'. */
function todayIst() {
  return new Date().toLocaleDateString('en-CA', { timeZone: TIME_ZONE });
}

/** Is the given 'YYYY-MM-DD' string after today (IST)? */
function isFutureDate(dateStr) {
  return dateStr > todayIst();
}

/** First day of the month containing dateStr, as 'YYYY-MM-DD'. */
function monthStart(dateStr) {
  return dateStr.slice(0, 8) + '01';
}

/** Whole previous month for the month containing dateStr: { start, end }. */
function previousMonthRange(dateStr) {
  const [y, m] = dateStr.split('-').map(Number);
  // First day of this month, minus one day, is the last day of last month.
  const lastDay = new Date(Date.UTC(y, m - 1, 0));
  const end = lastDay.toISOString().slice(0, 10);
  return { start: end.slice(0, 8) + '01', end };
}

module.exports = { TIME_ZONE, todayIst, isFutureDate, monthStart, previousMonthRange };

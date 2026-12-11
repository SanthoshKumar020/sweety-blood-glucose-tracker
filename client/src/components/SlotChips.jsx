import { SLOT_ORDER, SLOT_SHORT } from '../readingValue';

// "Today's slots": the four daily slots as chips, showing which ones are
// logged for the selected date. This is factual progress on the required
// 4-readings-a-day structure — not a streak, not gamification.
export default function SlotChips({ readings, date, isToday }) {
  const logged = new Set((readings || []).map((r) => r.slot));
  return (
    <section className="card slot-chips-card" aria-label="Slots logged">
      <h2>{isToday ? "Today's slots" : `Slots · ${date}`}</h2>
      <p className="muted">
        {logged.size} of 4 readings logged{' '}
        {isToday ? 'today' : `on ${date}`} — one per time slot.
      </p>
      <div className="slot-chips">
        {SLOT_ORDER.map((slot) => {
          const done = logged.has(slot);
          return (
            <span key={slot} className={`slot-chip${done ? ' logged' : ''}`}>
              {SLOT_SHORT[slot]}
              {done ? ' ✓' : ''}
            </span>
          );
        })}
      </div>
    </section>
  );
}

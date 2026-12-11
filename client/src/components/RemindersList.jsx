// The user's reminders — the daily "you haven't logged a reading today"
// notes created by the BullMQ job. Renders nothing when there are none,
// so most days this section simply isn't there.
export default function RemindersList({ reminders }) {
  if (!reminders || reminders.length === 0) return null;
  return (
    <section className="card reminder-banner" aria-live="polite">
      <h2>Reminders</h2>
      <ul className="reminders-list">
        {reminders.map((r) => (
          <li key={r.id}>
            <strong>{r.date}</strong> — {r.message}
          </li>
        ))}
      </ul>
      <p className="muted">Reminders are checked once a day, at 20:00 IST.</p>
    </section>
  );
}

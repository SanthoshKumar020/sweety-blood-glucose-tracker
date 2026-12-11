import { useState } from 'react';
import { api, SLOTS, todayIst } from '../api';

// Add / edit form for one reading. The server is the source of truth for
// validation; this form also checks the two rules it can check locally so
// the user gets instant feedback, and always shows the server's exact
// error message when the server disagrees.
export default function ReadingForm({ initial, onSaved, onCancel }) {
  const [date, setDate] = useState(initial?.date || todayIst());
  const [slot, setSlot] = useState(initial?.slot || SLOTS[0]);
  const [value, setValue] = useState(initial?.value != null ? String(initial.value) : '');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (value.trim() === '') {
      setError('Please enter a glucose value.');
      return;
    }
    const num = Number(value);
    if (!Number.isInteger(num) || num < 40 || num > 600) {
      setError('Value must be between 40 and 600 mg/dl.');
      return;
    }
    if (date > todayIst()) {
      setError('Date cannot be in the future.');
      return;
    }
    setLoading(true);
    try {
      const data = initial
        ? await api.updateReading(initial.id, { date, slot, value: num })
        : await api.addReading({ date, slot, value: num });
      onSaved(data.reading);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <form className="card reading-form" onSubmit={handleSubmit}>
      <h2>{initial ? 'Edit reading' : 'Add a reading'}</h2>
      <div className="form-row">
        <label>
          Date
          <input
            type="date"
            value={date}
            max={todayIst()}
            onChange={(e) => setDate(e.target.value)}
            required
          />
        </label>
        <label>
          Time slot
          <select value={slot} onChange={(e) => setSlot(e.target.value)}>
            {SLOTS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <label>
          Glucose value (mg/dl)
          <input
            type="number"
            inputMode="numeric"
            min="40"
            max="600"
            step="1"
            placeholder="e.g. 120"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            aria-describedby="value-help"
          />
          <span id="value-help" className="help">
            Whole number, 40–600 mg/dl.
          </span>
        </label>
      </div>
      {error && (
        <p className="error" role="alert" aria-live="polite">
          {error}
        </p>
      )}
      <div className="form-actions">
        <button className="btn primary" type="submit" disabled={loading}>
          {loading ? 'Saving…' : initial ? 'Save changes' : 'Add reading'}
        </button>
        {initial && (
          <button className="btn" type="button" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

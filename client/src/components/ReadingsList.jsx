import { useState } from 'react';
import { api } from '../api';
import { valueTone } from '../readingValue';

// The user's readings, newest first, with edit / delete and pagination.
export default function ReadingsList({ readings, total, page, setPage, onEdit, onDeleted }) {
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState('');

  const limit = 20;
  const totalPages = Math.max(1, Math.ceil(total / limit));

  async function handleDelete(id) {
    setError('');
    setDeletingId(id);
    try {
      await api.deleteReading(id);
      if (onDeleted) onDeleted();
    } catch (err) {
      setError(err.message);
    } finally {
      setDeletingId(null);
    }
  }

  if (readings.length === 0) {
    return (
      <div className="card">
        <h2>Your readings</h2>
        <p className="empty-state">
          No readings yet. Add your first one above — up to 4 a day, one per time slot.
        </p>
      </div>
    );
  }

  return (
    <div className="card">
      <h2>Your readings</h2>
      {error && (
        <p className="error" role="alert" aria-live="polite">
          {error}
        </p>
      )}
      <ul className="readings-list">
        {readings.map((r) => (
          <li key={r.id}>
            <div>
              <strong className={valueTone(r.value, r.slot)}>{r.value} mg/dl</strong>
              <span className="muted">
                {' '}
                · {r.slot} · {r.date}
              </span>
            </div>
            <div className="row-actions">
              <button className="btn small" type="button" onClick={() => onEdit(r)}>
                Edit
              </button>
              <button
                className="btn small danger"
                type="button"
                disabled={deletingId === r.id}
                onClick={() => handleDelete(r.id)}
              >
                {deletingId === r.id ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </li>
        ))}
      </ul>
      <div className="pagination">
        <button
          className="btn small"
          type="button"
          disabled={page <= 1}
          onClick={() => setPage(page - 1)}
        >
          ← Previous
        </button>
        <span className="muted">
          Page {page} of {totalPages} · {total} readings
        </span>
        <button
          className="btn small"
          type="button"
          disabled={page >= totalPages}
          onClick={() => setPage(page + 1)}
        >
          Next →
        </button>
      </div>
    </div>
  );
}

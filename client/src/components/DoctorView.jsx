import { useEffect, useState } from 'react';
import { api } from '../api';
import { valueTone } from '../readingValue';

// The doctor's view: pick a patient, see their readings (read-only) with
// a small summary. Doctors can never add, edit or delete — the API
// answers 403 if they try — so this view has no write buttons at all.
function summarize(readings) {
  if (readings.length === 0) return null;
  const values = readings.map((r) => r.value);
  const average =
    Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10;
  return {
    count: readings.length,
    highest: Math.max(...values),
    lowest: Math.min(...values),
    average,
  };
}

export default function DoctorView() {
  const [patients, setPatients] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [readings, setReadings] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api
      .listPatients()
      .then((d) => setPatients(d.patients))
      .catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    setLoading(true);
    api
      .patientReadings(selectedId, { page, limit: 20 })
      .then((d) => {
        setReadings(d.readings);
        setTotal(d.total);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [selectedId, page]);

  const selected = patients.find((p) => p.id === selectedId);
  const summary = summarize(readings);
  const totalPages = Math.max(1, Math.ceil(total / 20));

  return (
    <div>
      <section className="card">
        <h2>Your patients</h2>
        <p className="muted">
          Only patients who picked you as their doctor appear here. Read-only:
          you can view a patient’s readings, but not change them.
        </p>
        {error && (
          <p className="error" role="alert" aria-live="polite">
            {error}
          </p>
        )}
        {patients.length === 0 ? (
          <p className="empty-state">No patients assigned to you yet.</p>
        ) : (
          <ul className="patient-list">
            {patients.map((p) => (
              <li key={p.id}>
                <button
                  className={`btn small${selectedId === p.id ? ' primary' : ''}`}
                  type="button"
                  onClick={() => {
                    setSelectedId(p.id);
                    setPage(1);
                  }}
                >
                  {p.name} · {p.email}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {selected && (
        <section className="card">
          <h2>{selected.name}’s readings</h2>
          {loading ? (
            <p className="muted">Loading…</p>
          ) : readings.length === 0 ? (
            <p className="empty-state">No readings yet for this patient.</p>
          ) : (
            <>
              {summary && (
                <div className="stats">
                  <div className="stat">
                    <span className="stat-label">Highest</span>
                    <span className={`stat-value value-${valueTone(summary.highest)}`}>
                      {summary.highest}
                      <small> mg/dl</small>
                    </span>
                  </div>
                  <div className="stat">
                    <span className="stat-label">Lowest</span>
                    <span className={`stat-value value-${valueTone(summary.lowest)}`}>
                      {summary.lowest}
                      <small> mg/dl</small>
                    </span>
                  </div>
                  <div className="stat">
                    <span className="stat-label">Average</span>
                    <span className="stat-value">
                      {summary.average}
                      <small> mg/dl</small>
                    </span>
                  </div>
                  <div className="stat">
                    <span className="stat-label">Readings</span>
                    <span className="stat-value">{summary.count}</span>
                  </div>
                </div>
              )}
              <ul className="readings-list">
                {readings.map((r) => (
                  <li key={r.id}>
                    <div>
                      <strong className={valueTone(r.value)}>{r.value} mg/dl</strong>
                      <span className="muted">
                        {' '}
                        · {r.slot} · {r.date}
                      </span>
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
            </>
          )}
        </section>
      )}
    </div>
  );
}

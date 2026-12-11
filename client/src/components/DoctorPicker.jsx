import { useEffect, useState } from 'react';
import { api } from '../api';

// "My doctor": the patient picks one doctor from the list of doctor
// accounts. Only the picked doctor can view this patient's readings.
// Picking another doctor replaces the old one; "No doctor" clears it.
export default function DoctorPicker() {
  const [doctors, setDoctors] = useState([]);
  const [currentId, setCurrentId] = useState(null);
  const [selectedId, setSelectedId] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([api.getAssignment(), api.listDoctors()])
      .then(([a, d]) => {
        setDoctors(d.doctors);
        setCurrentId(a.doctor ? a.doctor.id : null);
        setSelectedId(a.doctor ? String(a.doctor.id) : '');
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  async function handleSave() {
    setError('');
    setSaved('');
    try {
      const res = await api.setAssignment(selectedId === '' ? null : Number(selectedId));
      setCurrentId(res.doctor ? res.doctor.id : null);
      setSaved(res.doctor ? `Your doctor is now ${res.doctor.name}.` : 'Doctor cleared.');
    } catch (err) {
      setError(err.message);
    }
  }

  const current = doctors.find((d) => d.id === currentId);

  return (
    <section className="card">
      <h2>My doctor</h2>
      <p className="muted">
        Only the doctor you pick here can view your readings. You can change or
        remove them at any time.
      </p>
      {error && (
        <p className="error" role="alert" aria-live="polite">
          {error}
        </p>
      )}
      {loading ? (
        <p className="muted">Loading…</p>
      ) : (
        <>
          <p>
            {current ? (
              <>
                Your doctor: <strong>{current.name}</strong> · {current.email}
              </>
            ) : (
              'No doctor picked yet.'
            )}
          </p>
          <div className="doctor-picker-row">
            <label>
              Choose a doctor
              <select value={selectedId} onChange={(e) => setSelectedId(e.target.value)}>
                <option value="">No doctor</option>
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} · {d.email}
                  </option>
                ))}
              </select>
            </label>
            <button className="btn primary" type="button" onClick={handleSave}>
              Save
            </button>
          </div>
          {saved && (
            <p className="saved-note" role="status" aria-live="polite">
              {saved}
            </p>
          )}
        </>
      )}
    </section>
  );
}

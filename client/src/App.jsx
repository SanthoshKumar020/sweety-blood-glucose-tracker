import { useCallback, useEffect, useRef, useState } from 'react';
import { api, getSavedUser, clearSession, todayIst } from './api';
import AuthForm from './components/AuthForm';
import ReadingForm from './components/ReadingForm';
import ReadingsList from './components/ReadingsList';
import ReportCard from './components/ReportCard';
import ReadingsChart from './components/ReadingsChart';
import RemindersList from './components/RemindersList';
import DoctorPicker from './components/DoctorPicker';
import SlotChips from './components/SlotChips';
import Toast from './components/Toast';
import DoctorView from './components/DoctorView';

function formatRange(start, end) {
  if (start === end) return start;
  return `${start} to ${end}`;
}

export default function App() {
  const [user, setUser] = useState(() => getSavedUser());
  const [selectedDate, setSelectedDate] = useState(todayIst());
  const [readings, setReadings] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(null);
  const [daily, setDaily] = useState(null);
  const [monthToDate, setMonthToDate] = useState(null);
  const [monthly, setMonthly] = useState(null);
  const [reportsLoading, setReportsLoading] = useState(false);
  const [listError, setListError] = useState('');
  const [reminders, setReminders] = useState([]);
  const [toast, setToast] = useState('');
  const toastTimer = useRef(null);

  // Show a confirmation toast for a few seconds after an add / edit /
  // delete. A new toast replaces the old one.
  function showToast(message) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 3000);
  }

  const loadAll = useCallback(async () => {
    if (!user || user.role === 'doctor') return;
    setReportsLoading(true);
    setListError('');
    try {
      const [list, d, mtd, m, rems] = await Promise.all([
        api.listReadings({ page, limit: 20 }),
        api.dailyReport(selectedDate),
        api.monthToDateReport(selectedDate),
        api.monthlyReport(selectedDate),
        api.listReminders(),
      ]);
      setReadings(list.readings);
      setTotal(list.total);
      setDaily(d);
      setMonthToDate(mtd);
      setMonthly(m);
      setReminders(rems.reminders);
    } catch (err) {
      if (err.status === 401) {
        clearSession();
        setUser(null);
      } else {
        setListError(err.message);
      }
    } finally {
      setReportsLoading(false);
    }
  }, [user, page, selectedDate]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  function handleSaved() {
    showToast(editing ? 'Reading updated.' : 'Reading added.');
    setEditing(null);
    loadAll();
  }

  function handleDeleted() {
    showToast('Reading deleted.');
    loadAll();
  }

  function handleLogout() {
    clearSession();
    setUser(null);
    setReadings([]);
    setDaily(null);
    setMonthToDate(null);
    setMonthly(null);
    setReminders([]);
  }

  if (!user) {
    return (
      <main className="container narrow">
        <header className="brand">
          <div className="brand-mark">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 2C12 2 5 10 5 15a7 7 0 0 0 14 0C19 10 12 2 12 2Z" fill="#fff" />
            </svg>
            <h1>Sweety</h1>
          </div>
          <p>Simple blood glucose tracking — up to 4 readings a day.</p>
        </header>
        <AuthForm onLoggedIn={setUser} />
        <footer className="footer">
          <p className="muted">
            Sweety stores your readings privately, under your account only. It is a tracker,
            not medical advice.
          </p>
        </footer>
      </main>
    );
  }

  // Doctors get a different screen: their patients, read-only.
  if (user.role === 'doctor') {
    return (
      <main className="container">
        <header className="topbar">
          <div className="brand-mark">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 2C12 2 5 10 5 15a7 7 0 0 0 14 0C19 10 12 2 12 2Z" fill="#fff" />
            </svg>
            <div>
              <h1>Sweety</h1>
              <p>Hello, {user.name} · Doctor</p>
            </div>
          </div>
          <button className="btn btn-light" type="button" onClick={handleLogout}>
            Log out
          </button>
        </header>
        <DoctorView />
        <footer className="footer">
          <p className="muted">Sweety is a tracker, not medical advice.</p>
        </footer>
      </main>
    );
  }

  return (
    <main className="container">
      <header className="topbar">
        <div className="brand-mark">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 2C12 2 5 10 5 15a7 7 0 0 0 14 0C19 10 12 2 12 2Z" fill="#fff" />
          </svg>
          <div>
            <h1>Sweety</h1>
            <p>Hello, {user.name} · {user.email}</p>
          </div>
        </div>
        <button className="btn btn-light" type="button" onClick={handleLogout}>
          Log out
        </button>
      </header>

      {listError && (
        <p className="error" role="alert" aria-live="polite">
          {listError}
        </p>
      )}

      <RemindersList reminders={reminders} />

      <DoctorPicker />

      <ReadingForm
        key={editing ? `edit-${editing.id}` : 'add'}
        initial={editing}
        onSaved={handleSaved}
        onCancel={() => setEditing(null)}
      />

      <section className="date-picker card">
        <label>
          Reports for date
          <input
            type="date"
            value={selectedDate}
            max={todayIst()}
            onChange={(e) => setSelectedDate(e.target.value)}
          />
        </label>
        <p className="muted">
          Daily covers the selected date, month-to-date runs from the 1st to that date, and
          monthly covers the whole previous month.
        </p>
      </section>

      <SlotChips
        readings={daily ? daily.readings : []}
        date={selectedDate}
        isToday={selectedDate === todayIst()}
      />

      <section className="reports">
        <ReportCard
          title="Daily report"
          rangeLabel={daily ? formatRange(daily.start, daily.end) : ''}
          report={daily}
          loading={reportsLoading}
          showList
        />
        <ReportCard
          title="Month-to-date report"
          rangeLabel={monthToDate ? formatRange(monthToDate.start, monthToDate.end) : ''}
          report={monthToDate}
          loading={reportsLoading}
        />
        <ReportCard
          title="Monthly report (previous month)"
          rangeLabel={monthly ? formatRange(monthly.start, monthly.end) : ''}
          report={monthly}
          loading={reportsLoading}
        />
      </section>

      <section className="card">
        <h2>Trend — this month</h2>
        <ReadingsChart readings={monthToDate ? monthToDate.readings : []} />
      </section>

      <ReadingsList
        readings={readings}
        total={total}
        page={page}
        setPage={setPage}
        onEdit={setEditing}
        onDeleted={handleDeleted}
      />

      <Toast message={toast} />

      <footer className="footer">
        <p className="muted">
          Sweety is a tracker, not medical advice. Target ranges vary — ask your doctor what
          yours should be.
        </p>
      </footer>
    </main>
  );
}

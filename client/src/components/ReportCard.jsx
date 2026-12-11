import { valueTone } from '../readingValue';

// A single report card: highest / lowest / average / count, plus the
// in-range summary and (for the daily report) the list of readings.
// Stat numbers stay neutral: only per-reading values (which have a slot)
// are colour-coded, so the colour always agrees with the in-range %.
function Stat({ label, value, unit }) {
  return (
    <div className="stat">
      <span className="stat-label">{label}</span>
      <span className="stat-value">
        {value ?? '—'}
        {value != null && unit ? <small> {unit}</small> : null}
      </span>
    </div>
  );
}

export default function ReportCard({ title, rangeLabel, report, loading, showList }) {
  if (loading) {
    return (
      <div className="card">
        <h3>{title}</h3>
        <p className="muted">Loading report…</p>
      </div>
    );
  }
  if (!report) return null;

  const empty = report.count === 0;

  return (
    <div className="card">
      <h3>{title}</h3>
      <p className="muted">{rangeLabel}</p>
      {empty ? (
        <p className="empty-state">
          No readings yet for this period. Add your first reading above and it will show up
          here.
        </p>
      ) : (
        <>
          <div className="stats">
            <Stat label="Highest" value={report.highest} unit="mg/dl" />
            <Stat label="Lowest" value={report.lowest} unit="mg/dl" />
            <Stat label="Average" value={report.average} unit="mg/dl" />
            <Stat label="Readings" value={report.count} />
          </div>
          <p className="in-range">
            {report.inRange.inRangePercent}% of readings in target range (
            {report.inRange.inRange} of {report.inRange.count}) · {report.inRange.below70}{' '}
            below 70 · {report.inRange.above180} above 180 mg/dl.
          </p>
          <p className="disclaimer">
            Informational only — target ranges vary from person to person. Ask your doctor
            what your targets should be.
          </p>
          {showList && report.readings && (
            <ul className="report-list">
              {report.readings.map((r) => (
                <li key={r.id}>
                  <span>{r.slot}</span>
                  <strong className={valueTone(r.value, r.slot)}>{r.value} mg/dl</strong>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

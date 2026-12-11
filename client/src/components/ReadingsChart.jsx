import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceArea,
} from 'recharts';

// One dot per reading, in date order. The shaded band is the usual target
// range (70–180 mg/dl) — a visual aid only, not a diagnosis.
export default function ReadingsChart({ readings }) {
  if (!readings || readings.length === 0) {
    return <p className="muted">Add a reading to see your trend chart.</p>;
  }
  // Label only the first reading of each day, so the x-axis stays readable.
  const seenDates = new Set();
  const data = [...readings]
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .map((r) => {
      const firstOfDay = !seenDates.has(r.date);
      seenDates.add(r.date);
      return { label: firstOfDay ? r.date.slice(5) : '', value: r.value };
    });

  return (
    <div className="chart-wrap">
      <ResponsiveContainer width="100%" height={260}>
        <LineChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="label" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
          <YAxis domain={[0, 650]} tick={{ fontSize: 11 }} label={{ value: 'mg/dl', angle: -90, position: 'insideLeft' }} />
          <Tooltip formatter={(v) => [`${v} mg/dl`, 'Glucose']} />
          <ReferenceArea y1={70} y2={180} fill="#22c55e" fillOpacity={0.08} />
          <Line type="monotone" dataKey="value" stroke="#2563eb" strokeWidth={2} dot={{ r: 3 }} />
        </LineChart>
      </ResponsiveContainer>
      <p className="disclaimer">Shaded band: 70–180 mg/dl (usual target range, informational only).</p>
    </div>
  );
}

import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceArea,
} from 'recharts';

// One dot per reading, in date order. The shaded band is the usual target
// range (70–180 mg/dl) — a visual aid only, not a diagnosis. The gradient
// fill under the line is the same teal as the rest of the app.
function ChartTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;
  return (
    <div className="chart-tooltip">
      <strong>{point.value} mg/dl</strong>
      <span>
        {point.full}
      </span>
    </div>
  );
}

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
      return {
        label: firstOfDay ? r.date.slice(5) : '',
        value: r.value,
        full: `${r.date} · ${r.slot}`,
      };
    });

  return (
    <div className="chart-wrap">
      <ResponsiveContainer width="100%" height={260}>
        <AreaChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
          <defs>
            <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0d9488" stopOpacity={0.28} />
              <stop offset="100%" stopColor="#0d9488" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="label" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
          <YAxis domain={[0, 650]} tick={{ fontSize: 11 }} label={{ value: 'mg/dl', angle: -90, position: 'insideLeft' }} />
          <Tooltip content={<ChartTooltip />} />
          <ReferenceArea y1={70} y2={180} fill="#22c55e" fillOpacity={0.08} />
          <Area
            type="monotone"
            dataKey="value"
            stroke="#0d9488"
            strokeWidth={2.5}
            fill="url(#trendFill)"
            dot={{ r: 3, fill: '#0d9488' }}
            activeDot={{ r: 5, fill: '#0f766e' }}
          />
        </AreaChart>
      </ResponsiveContainer>
      <p className="disclaimer">Shaded band: 70–180 mg/dl (usual target range, informational only).</p>
    </div>
  );
}

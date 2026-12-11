import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import ReportCard from './ReportCard';

// ReportCard takes its data as props, so no API mocking is needed here.
const reportWithReadings = {
  count: 4,
  highest: 180,
  lowest: 95,
  average: 132,
  inRange: { inRangePercent: 75, inRange: 3, count: 4, below70: 1, above180: 0 },
};

describe('ReportCard', () => {
  it('shows the empty state when the report has no readings', () => {
    render(
      <ReportCard
        title="Today"
        rangeLabel="11 Dec 2026"
        report={{ count: 0 }}
        loading={false}
      />,
    );
    expect(screen.getByText(/No readings yet for this period\./)).toBeInTheDocument();
  });

  it('shows Highest, Lowest, Average and Readings for a report with readings', () => {
    render(
      <ReportCard
        title="Today"
        rangeLabel="11 Dec 2026"
        report={reportWithReadings}
        loading={false}
      />,
    );
    expect(screen.getByText('Highest')).toBeInTheDocument();
    expect(screen.getByText('Lowest')).toBeInTheDocument();
    expect(screen.getByText('Average')).toBeInTheDocument();
    expect(screen.getByText('Readings')).toBeInTheDocument();
    expect(screen.getByText('180')).toBeInTheDocument();
    expect(screen.getByText('95')).toBeInTheDocument();
    expect(screen.getByText('132')).toBeInTheDocument();
    expect(screen.getByText('4')).toBeInTheDocument();
  });

  it('shows the in-range summary line', () => {
    render(
      <ReportCard
        title="Today"
        rangeLabel="11 Dec 2026"
        report={reportWithReadings}
        loading={false}
      />,
    );
    expect(
      screen.getByText(/75% of readings in target range \(3 of 4\) · 1 below 70 · 0 above 180 mg\/dl\./),
    ).toBeInTheDocument();
  });

  it('shows the loading text while the report is loading', () => {
    render(<ReportCard title="Today" rangeLabel="11 Dec 2026" report={null} loading />);
    expect(screen.getByText('Loading report…')).toBeInTheDocument();
  });
});

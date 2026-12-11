import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import SlotChips from './SlotChips';

const READINGS = [
  { slot: 'Morning (fasting)', value: 118 },
  { slot: 'After lunch', value: 142 },
];

describe('SlotChips', () => {
  it('renders four chips and marks the logged slots', () => {
    render(<SlotChips readings={READINGS} date="2026-12-11" isToday />);
    expect(screen.getByText("Today's slots")).toBeInTheDocument();
    expect(screen.getByText('2 of 4 readings logged today — one per time slot.')).toBeInTheDocument();
    // Logged slots carry a check mark; unlogged ones do not.
    expect(screen.getByText('Fasting ✓')).toBeInTheDocument();
    expect(screen.getByText('Lunch ✓')).toBeInTheDocument();
    expect(screen.getByText('Breakfast')).toBeInTheDocument();
    expect(screen.queryByText('Breakfast ✓')).not.toBeInTheDocument();
  });

  it('labels another date instead of "today"', () => {
    render(<SlotChips readings={[]} date="2026-12-09" isToday={false} />);
    expect(screen.getByText('Slots · 2026-12-09')).toBeInTheDocument();
    expect(screen.getByText('0 of 4 readings logged on 2026-12-09 — one per time slot.')).toBeInTheDocument();
  });
});

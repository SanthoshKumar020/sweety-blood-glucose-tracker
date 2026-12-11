// Colour-coding for a glucose value (mg/dl), using the SAME ADA per-slot
// targets as the in-range summary (fasting 80–130, other slots 70–180;
// below 70 is low). Informational only — the "ask your doctor" disclaimer
// still applies. This matters because a fasting 135 is outside its target
// even though it sits inside the broad 70–180 band the chart shades: the
// colour must agree with the in-range percentage on the same card.
// Without a slot (e.g. an aggregate stat) it falls back to the broad band.
export function valueTone(value, slot) {
  if (value < 70) return 'low';
  const low = slot === 'Morning (fasting)' ? 80 : 70;
  const high = slot === 'Morning (fasting)' ? 130 : 180;
  if (value >= low && value <= high) return 'ok';
  return 'high';
}

// Short labels for the four daily slots, used by the slot chips.
export const SLOT_SHORT = {
  'Morning (fasting)': 'Fasting',
  'After breakfast': 'Breakfast',
  'After lunch': 'Lunch',
  'After dinner': 'Dinner',
};

export const SLOT_ORDER = [
  'Morning (fasting)',
  'After breakfast',
  'After lunch',
  'After dinner',
];

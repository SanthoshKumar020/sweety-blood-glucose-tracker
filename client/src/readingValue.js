// Colour-coding for a glucose value (mg/dl). Informational only — the
// same ADA target range the app already uses (70–180 mg/dl). A colour is
// never a diagnosis; the "ask your doctor" disclaimer still applies.
export function valueTone(value) {
  if (value < 70) return 'low';
  if (value > 180) return 'high';
  return 'ok';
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

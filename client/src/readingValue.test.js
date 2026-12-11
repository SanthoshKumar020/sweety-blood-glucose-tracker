import { describe, it, expect } from 'vitest';
import { valueTone } from './readingValue';

// The colour must agree with the in-range percentage on the same card:
// ADA per-slot targets (fasting 80–130, other slots 70–180), below 70 low.
describe('valueTone', () => {
  it('fasting uses 80–130', () => {
    expect(valueTone(120, 'Morning (fasting)')).toBe('ok');
    expect(valueTone(135, 'Morning (fasting)')).toBe('high');
    expect(valueTone(75, 'Morning (fasting)')).toBe('high');
  });

  it('other slots use 70–180', () => {
    expect(valueTone(171, 'After breakfast')).toBe('ok');
    expect(valueTone(135, 'After lunch')).toBe('ok');
    expect(valueTone(190, 'After dinner')).toBe('high');
  });

  it('below 70 is always low', () => {
    expect(valueTone(65, 'Morning (fasting)')).toBe('low');
    expect(valueTone(65, 'After lunch')).toBe('low');
  });

  it('without a slot it falls back to the broad 70–180 band', () => {
    expect(valueTone(135)).toBe('ok');
    expect(valueTone(190)).toBe('high');
  });
});

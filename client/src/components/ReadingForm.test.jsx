import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ReadingForm from './ReadingForm';
import { api, todayIst } from '../api';

// Mock only the api object. The real SLOTS and todayIst are kept, so the
// form still renders its real slot list and defaults to today's date.
vi.mock('../api', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    api: { addReading: vi.fn(), updateReading: vi.fn() },
  };
});

function fillValue(value) {
  fireEvent.change(screen.getByLabelText(/Glucose value/), { target: { value } });
}

function submit() {
  fireEvent.click(screen.getByRole('button', { name: 'Add reading' }));
}

// The number/date inputs carry native min/max attributes, so a real
// button click is blocked by the browser's own validation before React's
// handler runs. Submitting the form directly reaches the component's
// validation instead — which is what these two tests are checking.
function submitForm() {
  fireEvent.submit(screen.getByRole('button', { name: 'Add reading' }).closest('form'));
}

describe('ReadingForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows an error when the glucose value is empty', () => {
    render(<ReadingForm onSaved={vi.fn()} />);
    submit();
    expect(screen.getByRole('alert')).toHaveTextContent('Please enter a glucose value.');
    expect(api.addReading).not.toHaveBeenCalled();
  });

  it('shows an error when the value is below 40', () => {
    render(<ReadingForm onSaved={vi.fn()} />);
    fillValue('39');
    submitForm();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Value must be between 40 and 600 mg/dl.',
    );
    expect(api.addReading).not.toHaveBeenCalled();
  });

  it('shows an error when the date is in the future', () => {
    render(<ReadingForm onSaved={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2099-12-31' } });
    fillValue('120');
    submitForm();
    expect(screen.getByRole('alert')).toHaveTextContent('Date cannot be in the future.');
    expect(api.addReading).not.toHaveBeenCalled();
  });

  it('shows the server error verbatim when a duplicate reading is rejected', async () => {
    api.addReading.mockRejectedValue(
      new Error('You already have an After lunch reading for this date.'),
    );
    render(<ReadingForm onSaved={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Time slot'), {
      target: { value: 'After lunch' },
    });
    fillValue('150');
    submit();
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(
        'You already have an After lunch reading for this date.',
      ),
    );
  });

  it('calls onSaved with the reading returned by the server', async () => {
    const onSaved = vi.fn();
    const reading = { id: 1, date: todayIst(), slot: 'Morning (fasting)', value: 120 };
    api.addReading.mockResolvedValue({ reading });
    render(<ReadingForm onSaved={onSaved} />);
    fillValue('120');
    submit();
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(reading));
    expect(api.addReading).toHaveBeenCalledWith({
      date: todayIst(),
      slot: 'Morning (fasting)',
      value: 120,
    });
  });
});

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import DoctorPicker from './DoctorPicker';
import { api } from '../api';

// Mock only the three api calls the picker uses.
vi.mock('../api', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    api: {
      getAssignment: vi.fn(),
      listDoctors: vi.fn(),
      setAssignment: vi.fn(),
    },
  };
});

const DOCTORS = [
  { id: 1, name: 'Dr Demo', email: 'doctor@sweety.app' },
  { id: 2, name: 'Dr Other', email: 'other@sweety.app' },
];

beforeEach(() => {
  vi.clearAllMocks();
  api.getAssignment.mockResolvedValue({ doctor: null });
  api.listDoctors.mockResolvedValue({ doctors: DOCTORS });
  api.setAssignment.mockResolvedValue({ doctor: DOCTORS[0] });
});

describe('DoctorPicker', () => {
  it('shows the doctor list and the "no doctor" state', async () => {
    render(<DoctorPicker />);
    expect(await screen.findByText('No doctor picked yet.')).toBeInTheDocument();
    expect(screen.getByLabelText(/Choose a doctor/)).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Dr Demo · doctor@sweety.app' })).toBeInTheDocument();
  });

  it('shows the current doctor when one is picked', async () => {
    api.getAssignment.mockResolvedValue({ doctor: DOCTORS[1] });
    render(<DoctorPicker />);
    expect(await screen.findByText(/Your doctor:/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Choose a doctor/)).toHaveValue('2');
  });

  it('saves the picked doctor and confirms it', async () => {
    render(<DoctorPicker />);
    await screen.findByText('No doctor picked yet.');
    fireEvent.change(screen.getByLabelText(/Choose a doctor/), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.setAssignment).toHaveBeenCalledWith(1));
    expect(await screen.findByText('Your doctor is now Dr Demo.')).toBeInTheDocument();
  });
});

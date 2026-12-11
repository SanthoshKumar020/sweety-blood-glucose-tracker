import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import AuthForm from './AuthForm';
import { api } from '../api';

// Mock only the api object. The real setSession is kept, so a successful
// login still stores the session in localStorage exactly as in the app.
vi.mock('../api', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    api: { login: vi.fn(), register: vi.fn() },
  };
});

function fillLoginForm(email = 'demo@sweety.app', password = 'wrongpass') {
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: email } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: password } });
}

describe('AuthForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('shows the server error when login fails', async () => {
    api.login.mockRejectedValue(new Error('Incorrect email or password.'));
    render(<AuthForm onLoggedIn={vi.fn()} />);
    fillLoginForm();
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }));
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('Incorrect email or password.'),
    );
    expect(api.login).toHaveBeenCalledWith('demo@sweety.app', 'wrongpass');
  });

  it('shows the Name field when switching to register mode', () => {
    render(<AuthForm onLoggedIn={vi.fn()} />);
    expect(screen.queryByLabelText('Name')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Create an account' }));
    expect(screen.getByLabelText('Name')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign up' })).toBeInTheDocument();
  });
});

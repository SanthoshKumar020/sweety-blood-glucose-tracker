import { useState } from 'react';
import { api, setSession } from '../api';

// One form for both sign-up and log-in. Errors from the server are shown
// verbatim (e.g. "Incorrect email or password.") in an aria-live region
// so screen readers announce them.
export default function AuthForm({ onLoggedIn }) {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('patient');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data =
        mode === 'login'
          ? await api.login(email, password)
          : await api.register(name, email, password, role);
      setSession(data);
      onLoggedIn(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="card auth-card">
      <h2>{mode === 'login' ? 'Log in' : 'Create your account'}</h2>
      <p className="muted">
        {mode === 'login'
          ? 'Welcome back. Your readings are private to your account.'
          : 'One account, only your readings. Passwords are stored hashed, never in plain text.'}
      </p>
      <form onSubmit={handleSubmit}>
        {mode === 'register' && (
          <label>
            Name
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="name"
              required
            />
          </label>
        )}
        <label>
          Email
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
          />
        </label>
        <label>
          Password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            required
            minLength={6}
          />
        </label>
        {mode === 'register' && (
          <fieldset className="role-picker">
            <legend>I am a…</legend>
            <label className="role-option">
              <input
                type="radio"
                name="role"
                value="patient"
                checked={role === 'patient'}
                onChange={() => setRole('patient')}
              />
              Patient — I track my own readings
            </label>
            <label className="role-option">
              <input
                type="radio"
                name="role"
                value="doctor"
                checked={role === 'doctor'}
                onChange={() => setRole('doctor')}
              />
              Doctor — I view my patients’ readings (read-only)
            </label>
          </fieldset>
        )}
        {error && (
          <p className="error" role="alert" aria-live="polite">
            {error}
          </p>
        )}
        <button className="btn primary" type="submit" disabled={loading}>
          {loading ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Sign up'}
        </button>
      </form>
      <p className="muted">
        {mode === 'login' ? (
          <>
            New here?{' '}
            <button className="link" type="button" onClick={() => setMode('register')}>
              Create an account
            </button>
          </>
        ) : (
          <>
            Already have an account?{' '}
            <button className="link" type="button" onClick={() => setMode('login')}>
              Log in
            </button>
          </>
        )}
      </p>
      <p className="muted demo-hint">
        Trying the demo? Log in with <strong>demo@sweety.app</strong> /{' '}
        <strong>Demo1234</strong> (created by the seed script). Doctors: use{' '}
        <strong>doctor@sweety.app</strong> / <strong>Demo1234</strong>.
      </p>
    </div>
  );
}

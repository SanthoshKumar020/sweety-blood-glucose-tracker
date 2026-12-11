// Tiny API client: one place for the base URL, the auth token and errors.
const API_URL = import.meta.env.VITE_API_URL || '';

function getToken() {
  return localStorage.getItem('sweety_token');
}

export function setSession({ token, user }) {
  if (token) localStorage.setItem('sweety_token', token);
  if (user) localStorage.setItem('sweety_user', JSON.stringify(user));
}

export function clearSession() {
  localStorage.removeItem('sweety_token');
  localStorage.removeItem('sweety_user');
}

export function getSavedUser() {
  try {
    return JSON.parse(localStorage.getItem('sweety_user') || 'null');
  } catch {
    return null;
  }
}

async function request(path, { method = 'GET', body, auth = true } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (auth && getToken()) headers.Authorization = `Bearer ${getToken()}`;
  const res = await fetch(`${API_URL}/api${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(data.error || 'Something went wrong. Please try again.');
    error.status = res.status;
    throw error;
  }
  return data;
}

export const api = {
  register: (name, email, password, role) =>
    request('/auth/register', { method: 'POST', body: { name, email, password, role }, auth: false }),
  login: (email, password) =>
    request('/auth/login', { method: 'POST', body: { email, password }, auth: false }),
  listReadings: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return request(`/readings${q ? `?${q}` : ''}`);
  },
  addReading: (reading) => request('/readings', { method: 'POST', body: reading }),
  updateReading: (id, reading) => request(`/readings/${id}`, { method: 'PUT', body: reading }),
  deleteReading: (id) => request(`/readings/${id}`, { method: 'DELETE' }),
  dailyReport: (date) => request(`/reports/daily?date=${date}`),
  monthToDateReport: (date) => request(`/reports/month-to-date?date=${date}`),
  monthlyReport: (date) => request(`/reports/monthly?date=${date}`),
  listReminders: () => request('/reminders'),
  getAssignment: () => request('/assignments'),
  listDoctors: () => request('/assignments/doctors'),
  setAssignment: (doctorId) =>
    request('/assignments', { method: 'POST', body: { doctorId } }),
  listPatients: () => request('/doctor/patients'),
  patientReadings: (id, params = {}) => {
    const q = new URLSearchParams(params).toString();
    return request(`/doctor/patients/${id}/readings${q ? `?${q}` : ''}`);
  },
};

export const SLOTS = [
  'Morning (fasting)',
  'After breakfast',
  'After lunch',
  'After dinner',
];

// Today's date in IST, as YYYY-MM-DD — matches the server's rule.
export function todayIst() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

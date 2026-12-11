// Doctor-role tests: who can see what, and the write block for doctors.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { buildApp, closeAllPools, register } = require('./helpers');

after(closeAllPools);

test('doctor: a patient gets 403 on doctor endpoints', async () => {
  const { app } = buildApp();
  const { token } = await register(app, 'Asha', 'asha@example.com');
  const patients = await request(app).get('/api/doctor/patients').set({ Authorization: `Bearer ${token}` });
  assert.equal(patients.status, 403);
  const readings = await request(app).get('/api/doctor/patients/1/readings').set({ Authorization: `Bearer ${token}` });
  assert.equal(readings.status, 403);
});

test('doctor: doctor lists patients and reads a patient’s readings', async () => {
  const { app } = buildApp();
  const patient = await register(app, 'Asha', 'asha@example.com');
  const doctor = await register(app, 'Dr Demo', 'doctor@example.com', 'doctor');
  assert.equal(doctor.user.role, 'doctor');

  await request(app)
    .post('/api/readings')
    .set({ Authorization: `Bearer ${patient.token}` })
    .send({ date: '2026-12-10', slot: 'Morning (fasting)', value: 130 });

  // The doctor sees nobody until the patient picks them.
  const before = await request(app)
    .get('/api/doctor/patients')
    .set({ Authorization: `Bearer ${doctor.token}` });
  assert.equal(before.body.patients.length, 0);
  const notAssigned = await request(app)
    .get(`/api/doctor/patients/${patient.user.id}/readings`)
    .set({ Authorization: `Bearer ${doctor.token}` });
  assert.equal(notAssigned.status, 404);

  // Asha picks Dr Demo as her doctor.
  const picked = await request(app)
    .post('/api/assignments')
    .set({ Authorization: `Bearer ${patient.token}` })
    .send({ doctorId: doctor.user.id });
  assert.equal(picked.status, 200);
  assert.equal(picked.body.doctor.email, 'doctor@example.com');

  const list = await request(app).get('/api/doctor/patients').set({ Authorization: `Bearer ${doctor.token}` });
  assert.equal(list.status, 200);
  assert.equal(list.body.patients.length, 1);
  assert.equal(list.body.patients[0].email, 'asha@example.com');

  const readings = await request(app)
    .get(`/api/doctor/patients/${patient.user.id}/readings`)
    .set({ Authorization: `Bearer ${doctor.token}` });
  assert.equal(readings.status, 200);
  assert.equal(readings.body.total, 1);
  assert.equal(readings.body.readings[0].value, 130);
  assert.equal(readings.body.patient.email, 'asha@example.com');

  // A different doctor, with no assignment, still sees nothing.
  const other = await register(app, 'Dr Other', 'other@example.com', 'doctor');
  const otherList = await request(app)
    .get('/api/doctor/patients')
    .set({ Authorization: `Bearer ${other.token}` });
  assert.equal(otherList.body.patients.length, 0);
  const otherReadings = await request(app)
    .get(`/api/doctor/patients/${patient.user.id}/readings`)
    .set({ Authorization: `Bearer ${other.token}` });
  assert.equal(otherReadings.status, 404);

  const missing = await request(app)
    .get('/api/doctor/patients/9999/readings')
    .set({ Authorization: `Bearer ${doctor.token}` });
  assert.equal(missing.status, 404);
});

test('doctor: a doctor cannot add, edit or delete readings', async () => {
  const { app } = buildApp();
  const patient = await register(app, 'Asha', 'asha@example.com');
  const doctor = await register(app, 'Dr Demo', 'doctor@example.com', 'doctor');
  const auth = { Authorization: `Bearer ${doctor.token}` };

  const add = await request(app).post('/api/readings').set(auth).send({ date: '2026-12-10', slot: 'Morning (fasting)', value: 130 });
  assert.equal(add.status, 403);

  const created = await request(app)
    .post('/api/readings')
    .set({ Authorization: `Bearer ${patient.token}` })
    .send({ date: '2026-12-10', slot: 'Morning (fasting)', value: 130 });
  const id = created.body.reading.id;

  const edit = await request(app)
    .put(`/api/readings/${id}`)
    .set(auth)
    .send({ date: '2026-12-10', slot: 'Morning (fasting)', value: 140 });
  assert.equal(edit.status, 403);

  const del = await request(app).delete(`/api/readings/${id}`).set(auth);
  assert.equal(del.status, 403);

  // The patient's reading is untouched.
  const list = await request(app).get('/api/readings').set({ Authorization: `Bearer ${patient.token}` });
  assert.equal(list.body.total, 1);
  assert.equal(list.body.readings[0].value, 130);
});

test('auth: registering with an unknown role is rejected', async () => {
  const { app } = buildApp();
  const res = await request(app)
    .post('/api/auth/register')
    .send({ name: 'Eve', email: 'eve@example.com', password: 'Password123', role: 'admin' });
  assert.equal(res.status, 400);
});

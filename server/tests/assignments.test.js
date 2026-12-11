// "My doctor" assignment tests: pick, replace, clear, and who may not.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { buildApp, closeAllPools, register } = require('./helpers');

after(closeAllPools);

test('assignments: patient picks a doctor, replaces them, then clears', async () => {
  const { app } = buildApp();
  const patient = await register(app, 'Asha', 'asha@example.com');
  const drA = await register(app, 'Dr A', 'dra@example.com', 'doctor');
  const drB = await register(app, 'Dr B', 'drb@example.com', 'doctor');
  const auth = { Authorization: `Bearer ${patient.token}` };

  // No doctor yet, and the picker lists both doctors.
  const none = await request(app).get('/api/assignments').set(auth);
  assert.equal(none.body.doctor, null);
  const doctors = await request(app).get('/api/assignments/doctors').set(auth);
  assert.equal(doctors.body.doctors.length, 2);

  // Pick Dr A.
  const picked = await request(app)
    .post('/api/assignments')
    .set(auth)
    .send({ doctorId: drA.user.id });
  assert.equal(picked.status, 200);
  assert.equal(picked.body.doctor.email, 'dra@example.com');
  const current = await request(app).get('/api/assignments').set(auth);
  assert.equal(current.body.doctor.email, 'dra@example.com');

  // Replace with Dr B — still exactly one assignment.
  const replaced = await request(app)
    .post('/api/assignments')
    .set(auth)
    .send({ doctorId: drB.user.id });
  assert.equal(replaced.body.doctor.email, 'drb@example.com');
  const after = await request(app).get('/api/assignments').set(auth);
  assert.equal(after.body.doctor.email, 'drb@example.com');

  // Clear it.
  const cleared = await request(app)
    .post('/api/assignments')
    .set(auth)
    .send({ doctorId: null });
  assert.equal(cleared.status, 200);
  assert.equal(cleared.body.doctor, null);
});

test('assignments: unknown doctor or a patient as doctor is 404; doctors get 403', async () => {
  const { app } = buildApp();
  const patient = await register(app, 'Asha', 'asha@example.com');
  const other = await register(app, 'Ben', 'ben@example.com');
  const doctor = await register(app, 'Dr Demo', 'doctor@example.com', 'doctor');
  const auth = { Authorization: `Bearer ${patient.token}` };
  const docAuth = { Authorization: `Bearer ${doctor.token}` };

  const unknown = await request(app)
    .post('/api/assignments')
    .set(auth)
    .send({ doctorId: 9999 });
  assert.equal(unknown.status, 404);

  // Ben is a patient, not a doctor.
  const notDoctor = await request(app)
    .post('/api/assignments')
    .set(auth)
    .send({ doctorId: other.user.id });
  assert.equal(notDoctor.status, 404);

  // Doctors cannot use the assignment endpoints at all.
  assert.equal((await request(app).get('/api/assignments').set(docAuth)).status, 403);
  assert.equal((await request(app).get('/api/assignments/doctors').set(docAuth)).status, 403);
  assert.equal(
    (
      await request(app)
        .post('/api/assignments')
        .set(docAuth)
        .send({ doctorId: doctor.user.id })
    ).status,
    403
  );
});

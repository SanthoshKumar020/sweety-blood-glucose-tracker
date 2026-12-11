const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { asyncHandler } = require('../asyncHandler');

const router = express.Router();

const ROLES = ['patient', 'doctor'];

function signToken(userId) {
  return jwt.sign({ userId }, process.env.JWT_SECRET, { expiresIn: '7d' });
}

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email, role: user.role || 'patient' };
}

router.post('/register', asyncHandler(async (req, res) => {
  const { name, email, password } = req.body || {};
  // Role is chosen at sign-up; 'patient' is the default. Anything else
  // is rejected — a role can never be smuggled in through another field.
  const role = req.body.role || 'patient';
  if (!ROLES.includes(role)) {
    return res.status(400).json({ error: 'Role must be patient or doctor.' });
  }
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Name, email and password are all required.' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }
  // bcrypt, cost 10. Only the hash is stored — never the plain password.
  const passwordHash = await bcrypt.hash(password, 10);
  try {
    const { rows } = await req.db.query(
      'INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id, name, email, role',
      [name.trim(), email.trim().toLowerCase(), passwordHash, role]
    );
    const user = rows[0];
    res.status(201).json({ user: publicUser(user), token: signToken(user.id) });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(400).json({ error: 'An account with this email already exists.' });
    }
    throw err;
  }
}));

router.post('/login', asyncHandler(async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }
  const { rows } = await req.db.query(
    'SELECT id, name, email, password_hash, role FROM users WHERE email = $1',
    [email.trim().toLowerCase()]
  );
  const user = rows[0];
  // Same message whether the email or the password is wrong: don't leak
  // which accounts exist.
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ error: 'Incorrect email or password.' });
  }
  res.json({ user: publicUser(user), token: signToken(user.id) });
}));

module.exports = router;

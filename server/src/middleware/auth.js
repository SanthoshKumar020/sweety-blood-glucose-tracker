const jwt = require('jsonwebtoken');
const { asyncHandler } = require('../asyncHandler');

// Every protected route runs through this. The user id comes from the
// signed token — never from a query parameter or request body — so a user
// cannot ask for another user's data by changing an id.
//
// The role is loaded from the database on each request (one small query)
// and attached as req.userRole, so write routes can block doctors and
// doctor routes can check access. It defaults to 'patient' if the user
// row is missing, e.g. a stale token.
async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: 'Please log in first.' });
  }
  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    return res.status(401).json({ error: 'Your session has expired. Please log in again.' });
  }
  req.userId = payload.userId;
  try {
    const { rows } = await req.db.query('SELECT role FROM users WHERE id = $1', [req.userId]);
    req.userRole = rows[0] ? rows[0].role : 'patient';
  } catch (err) {
    req.userRole = 'patient';
  }
  next();
}

module.exports = { requireAuth: asyncHandler(requireAuth) };

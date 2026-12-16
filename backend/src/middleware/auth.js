const jwt = require('jsonwebtoken');
const { query } = require('../config/db');

async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    const token =
      authHeader && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7)
        : req.query.token;

    if (!token) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'kairoedge_ims_secret');
    const rows = await query(
      'SELECT id, role, name, email, mobile, status, avatar_url FROM users WHERE id = ? AND deleted_at IS NULL',
      [decoded.id]
    );
    if (!rows.length) {
      return res.status(401).json({ error: 'User account not found' });
    }
    const user = rows[0];
    if (['pending', 'disabled', 'rejected'].includes(user.status)) {
      return res.status(403).json({ error: `Account is ${user.status}. Please contact administrator.` });
    }
    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired session token' });
  }
}

function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions for this action' });
    }
    next();
  };
}

module.exports = { authenticate, authorize };

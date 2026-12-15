const { query } = require('../config/db');

async function logAudit({ user, action, entityType, entityId = null, details = null, req = null }) {
  try {
    const ip = req
      ? req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.socket?.remoteAddress || null
      : null;
    await query(
      `INSERT INTO audit_logs (user_id, user_name, user_role, action, entity_type, entity_id, details, ip_address)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        user?.id || null,
        user?.name || 'System',
        user?.role || 'system',
        action,
        entityType,
        entityId != null ? String(entityId) : null,
        typeof details === 'object' ? JSON.stringify(details) : details,
        ip,
      ]
    );
  } catch (err) {
    console.error('Audit log error:', err.message);
  }
}

async function createNotification({ userId, title, message, type = 'info' }) {
  try {
    await query(
      'INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)',
      [userId, title, message, type]
    );
  } catch (err) {
    console.error('Notification error:', err.message);
  }
}

module.exports = { logAudit, createNotification };

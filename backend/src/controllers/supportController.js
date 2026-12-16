const { query } = require('../config/db');
const { logAudit, createNotification } = require('../utils/audit');

async function listSupportQueries(req, res) {
  try {
    const isStaff = ['admin', 'super_admin'].includes(req.user.role);
    const { status } = req.query;

    let sql = `
      SELECT sq.*, u.name AS sender_name, u.email AS sender_email, u.mobile AS sender_mobile, u.role AS sender_role,
             sp.college, sp.internship_type, sp.duration_label, b.name AS batch_name,
             r.name AS replied_by_name
      FROM support_queries sq
      JOIN users u ON u.id = sq.user_id
      LEFT JOIN student_profiles sp ON sp.user_id = u.id
      LEFT JOIN batches b ON b.id = sp.batch_id
      LEFT JOIN users r ON r.id = sq.replied_by
      WHERE sq.deleted_at IS NULL
    `;
    const params = [];

    if (!isStaff) {
      sql += ' AND sq.user_id = ?';
      params.push(req.user.id);
    }
    if (status) {
      sql += ' AND sq.status = ?';
      params.push(status);
    }
    sql += ' ORDER BY FIELD(sq.status, "Open", "In Progress", "Resolved"), sq.created_at DESC';

    const queries = await query(sql, params);
    res.json({ queries });
  } catch (err) {
    console.error('listSupportQueries error:', err);
    res.status(500).json({ error: 'Failed to load support queries' });
  }
}

async function createSupportQuery(req, res) {
  try {
    const { subject, category, priority, message } = req.body;
    if (!subject?.trim() || !message?.trim()) {
      return res.status(400).json({ error: 'Subject and message are required' });
    }

    const validCategories = ['Attendance', 'Tasks', 'Letters', 'Batch', 'Profile', 'Technical', 'Other'];
    const validPriorities = ['Low', 'Medium', 'High'];
    const cat = validCategories.includes(category) ? category : 'Other';
    const prio = validPriorities.includes(priority) ? priority : 'Medium';

    const resIns = await query(
      `INSERT INTO support_queries (user_id, subject, category, priority, message, status)
       VALUES (?, ?, ?, ?, ?, 'Open')`,
      [req.user.id, subject.trim(), cat, prio, message.trim()]
    );

    const admins = await query(
      "SELECT id FROM users WHERE role IN ('admin', 'super_admin') AND status = 'active'"
    );
    for (const adm of admins) {
      await createNotification({
        userId: adm.id,
        title: `New Support Query (${cat})`,
        message: `${req.user.name}: ${subject.trim()}`,
        type: 'support',
      });
    }

    await logAudit({
      user: req.user,
      action: 'SUPPORT_QUERY_CREATED',
      entityType: 'support_query',
      entityId: resIns.insertId,
      details: { subject: subject.trim(), category: cat, priority: prio },
      req,
    });

    res.status(201).json({ id: resIns.insertId, message: 'Support query sent to Admin!' });
  } catch (err) {
    console.error('createSupportQuery error:', err);
    res.status(500).json({ error: 'Failed to submit support query' });
  }
}

async function replySupportQuery(req, res) {
  try {
    const id = Number(req.params.id);
    const { admin_reply, status } = req.body;
    if (!['Open', 'In Progress', 'Resolved'].includes(status || 'Resolved')) {
      return res.status(400).json({ error: 'Invalid ticket status' });
    }

    const existing = await query('SELECT * FROM support_queries WHERE id = ?', [id]);
    if (!existing.length) return res.status(404).json({ error: 'Query not found' });

    const nextStatus = status || 'Resolved';
    await query(
      `UPDATE support_queries
       SET admin_reply = COALESCE(?, admin_reply),
           status = ?,
           replied_by = ?,
           replied_at = NOW()
       WHERE id = ?`,
      [admin_reply?.trim() || null, nextStatus, req.user.id, id]
    );

    await createNotification({
      userId: existing[0].user_id,
      title: `Support Query ${nextStatus}`,
      message: `Admin replied to "${existing[0].subject}": ${admin_reply?.trim() || nextStatus}`,
      type: 'support',
    });

    await logAudit({
      user: req.user,
      action: 'SUPPORT_QUERY_REPLIED',
      entityType: 'support_query',
      entityId: id,
      details: { status: nextStatus },
      req,
    });

    res.json({ message: 'Reply saved and user notified' });
  } catch (err) {
    console.error('replySupportQuery error:', err);
    res.status(500).json({ error: 'Failed to reply to query' });
  }
}

async function listAnnouncementsForUser(req, res) {
  try {
    if (['admin', 'super_admin'].includes(req.user.role)) {
      const rows = await query(`
        SELECT a.*, u.name AS author_name, b.name AS batch_name, d.name AS domain_name
        FROM announcements a
        LEFT JOIN users u ON u.id = a.created_by
        LEFT JOIN batches b ON b.id = a.batch_id
        LEFT JOIN domains d ON d.id = a.domain_id
        WHERE a.deleted_at IS NULL
        ORDER BY a.created_at DESC
      `);
      return res.json({ announcements: rows });
    }

    if (req.user.role === 'teacher') {
      const rows = await query(`
        SELECT a.*, u.name AS author_name, b.name AS batch_name, d.name AS domain_name
        FROM announcements a
        LEFT JOIN users u ON u.id = a.created_by
        LEFT JOIN batches b ON b.id = a.batch_id
        LEFT JOIN domains d ON d.id = a.domain_id
        WHERE a.deleted_at IS NULL AND a.target_role IN ('all', 'teacher')
        ORDER BY a.created_at DESC
      `);
      return res.json({ announcements: rows });
    }

    const profs = await query(
      'SELECT batch_id, domain_id, internship_type FROM student_profiles WHERE user_id = ?',
      [req.user.id]
    );
    const prof = profs[0] || {};
    const rows = await query(
      `SELECT a.*, u.name AS author_name, b.name AS batch_name, d.name AS domain_name
       FROM announcements a
       LEFT JOIN users u ON u.id = a.created_by
       LEFT JOIN batches b ON b.id = a.batch_id
       LEFT JOIN domains d ON d.id = a.domain_id
       WHERE a.deleted_at IS NULL AND a.target_role IN ('all', 'student')
         AND (a.internship_type IS NULL OR a.internship_type = 'all' OR a.internship_type = ?)
         AND (a.batch_id IS NULL OR a.batch_id = ?)
         AND (a.domain_id IS NULL OR a.domain_id = ?)
       ORDER BY a.created_at DESC`,
      [prof.internship_type || '', prof.batch_id || -1, prof.domain_id || -1]
    );
    res.json({ announcements: rows });
  } catch (err) {
    console.error('listAnnouncementsForUser error:', err);
    res.status(500).json({ error: 'Failed to load announcements' });
  }
}

async function softDeleteSupportQuery(req, res) {
  try {
    const id = Number(req.params.id);
    const rows = await query('SELECT * FROM support_queries WHERE id = ? AND deleted_at IS NULL', [id]);
    if (!rows.length) return res.status(404).json({ error: 'Support query not found' });
    const q = rows[0];
    if (!['admin', 'super_admin'].includes(req.user.role) && q.user_id !== req.user.id) {
      return res.status(403).json({ error: 'Not authorized to remove this query' });
    }
    await query('UPDATE support_queries SET deleted_at = NOW() WHERE id = ?', [id]);
    await logAudit({
      user: req.user,
      action: 'SUPPORT_MOVED_TO_RECYCLE_BIN',
      entityType: 'support',
      entityId: id,
      details: { subject: q.subject },
      req,
    });
    res.json({ message: 'Query moved to Recycle Bin' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete query' });
  }
}

module.exports = {
  listSupportQueries,
  createSupportQuery,
  replySupportQuery,
  listAnnouncementsForUser,
  softDeleteSupportQuery,
};

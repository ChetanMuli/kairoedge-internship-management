const { query } = require('../config/db');
const { logAudit } = require('../utils/audit');
const { syncStudentCompletionStatus } = require('../services/letterService');

const ENTITY_TABLES = {
  student: 'users',
  teacher: 'users',
  internship: 'batches',
  domain: 'domains',
  college: 'colleges',
  task: 'tasks',
  announcement: 'announcements',
  letter: 'letters',
  support: 'support_queries',
  team: 'teams',
  project: 'projects',
};

async function listRecycleBin(req, res) {
  try {
    const isTeacher = req.user.role === 'teacher';
    const items = [];

    if (!isTeacher) {
      const students = await query(
        `SELECT u.id, u.name AS title, CONCAT(u.email, ' • ', COALESCE(sp.college, 'No College')) AS subtitle, u.deleted_at
         FROM users u LEFT JOIN student_profiles sp ON sp.user_id = u.id
         WHERE u.role = 'student' AND u.deleted_at IS NOT NULL`
      );
      for (const s of students) items.push({ ...s, entity: 'student', label: 'Student' });

      const teachers = await query(
        `SELECT id, name AS title, CONCAT(email, ' • ', COALESCE(designation, 'Mentor')) AS subtitle, deleted_at
         FROM users WHERE role = 'teacher' AND deleted_at IS NOT NULL`
      );
      for (const t of teachers) items.push({ ...t, entity: 'teacher', label: 'Teacher / Mentor' });

      const domains = await query(
        `SELECT id, name AS title, COALESCE(description, 'Internship Domain') AS subtitle, deleted_at
         FROM domains WHERE deleted_at IS NOT NULL`
      );
      for (const d of domains) items.push({ ...d, entity: 'domain', label: 'Domain' });

      const colleges = await query(
        `SELECT id, name AS title, CONCAT('City / District: ', city) AS subtitle, deleted_at
         FROM colleges WHERE deleted_at IS NOT NULL`
      );
      for (const c of colleges) items.push({ ...c, entity: 'college', label: 'College' });

      const anns = await query(
        `SELECT id, title, LEFT(message, 120) AS subtitle, deleted_at
         FROM announcements WHERE deleted_at IS NOT NULL`
      );
      for (const a of anns) items.push({ ...a, entity: 'announcement', label: 'Announcement' });

      const letters = await query(
        `SELECT l.id, CONCAT(UPPER(l.type), ' Letter — ', l.ref_no) AS title,
                CONCAT(u.name, ' (', u.email, ')') AS subtitle, l.deleted_at
         FROM letters l JOIN users u ON u.id = l.student_id
         WHERE l.deleted_at IS NOT NULL`
      );
      for (const l of letters) items.push({ ...l, entity: 'letter', label: 'Official Letter' });

      const supports = await query(
        `SELECT sq.id, sq.subject AS title, CONCAT(u.name, ' • ', sq.category) AS subtitle, sq.deleted_at
         FROM support_queries sq JOIN users u ON u.id = sq.user_id
         WHERE sq.deleted_at IS NOT NULL`
      );
      for (const q of supports) items.push({ ...q, entity: 'support', label: 'Support Query' });
    }

    // Internships (Batches)
    const batchSql = isTeacher
      ? `SELECT b.id, b.name AS title, CONCAT(COALESCE(d.name, ''), ' • ', b.type, ' (', b.duration_label, ')') AS subtitle, b.deleted_at
         FROM batches b LEFT JOIN domains d ON d.id = b.domain_id
         WHERE b.deleted_at IS NOT NULL AND (b.teacher_id = ? OR EXISTS (SELECT 1 FROM batch_teachers bt WHERE bt.batch_id = b.id AND bt.teacher_id = ?))`
      : `SELECT b.id, b.name AS title, CONCAT(COALESCE(d.name, ''), ' • ', b.type, ' (', b.duration_label, ')') AS subtitle, b.deleted_at
         FROM batches b LEFT JOIN domains d ON d.id = b.domain_id
         WHERE b.deleted_at IS NOT NULL`;
    const batches = await query(batchSql, isTeacher ? [req.user.id, req.user.id] : []);
    for (const b of batches) items.push({ ...b, entity: 'internship', label: 'Internship' });

    // Tasks
    const taskSql = isTeacher
      ? `SELECT t.id, t.title, CONCAT('Deadline: ', DATE_FORMAT(t.deadline, '%Y-%m-%d'), ' • Max ', t.max_marks) AS subtitle, t.deleted_at
         FROM tasks t WHERE t.deleted_at IS NOT NULL AND t.created_by = ?`
      : `SELECT t.id, t.title, CONCAT('Deadline: ', DATE_FORMAT(t.deadline, '%Y-%m-%d'), ' • Max ', t.max_marks) AS subtitle, t.deleted_at
         FROM tasks t WHERE t.deleted_at IS NOT NULL`;
    const tasks = await query(taskSql, isTeacher ? [req.user.id] : []);
    for (const tk of tasks) items.push({ ...tk, entity: 'task', label: 'Task' });

    // Projects
    const projSql = isTeacher
      ? `SELECT p.id, p.title, CONCAT('Status: ', p.status, COALESCE(CONCAT(' • Due: ', p.deadline), '')) AS subtitle, p.deleted_at
         FROM projects p LEFT JOIN batches b ON b.id = p.batch_id
         WHERE p.deleted_at IS NOT NULL AND (p.created_by = ? OR b.teacher_id = ? OR EXISTS (SELECT 1 FROM batch_teachers bt WHERE bt.batch_id = b.id AND bt.teacher_id = ?))`
      : `SELECT p.id, p.title, CONCAT('Status: ', p.status, COALESCE(CONCAT(' • Due: ', p.deadline), '')) AS subtitle, p.deleted_at
         FROM projects p WHERE p.deleted_at IS NOT NULL`;
    const projects = await query(projSql, isTeacher ? [req.user.id, req.user.id, req.user.id] : []);
    for (const pj of projects) items.push({ ...pj, entity: 'project', label: 'Project' });

    // Teams
    const teamSql = isTeacher
      ? `SELECT tm.id, tm.name AS title, CONCAT('Internship: ', COALESCE(b.name, 'General')) AS subtitle, tm.deleted_at
         FROM teams tm LEFT JOIN batches b ON b.id = tm.batch_id
         WHERE tm.deleted_at IS NOT NULL AND (tm.created_by = ? OR b.teacher_id = ? OR EXISTS (SELECT 1 FROM batch_teachers bt WHERE bt.batch_id = b.id AND bt.teacher_id = ?))`
      : `SELECT tm.id, tm.name AS title, CONCAT('Internship: ', COALESCE(b.name, 'General')) AS subtitle, tm.deleted_at
         FROM teams tm LEFT JOIN batches b ON b.id = tm.batch_id WHERE tm.deleted_at IS NOT NULL`;
    const teams = await query(teamSql, isTeacher ? [req.user.id, req.user.id, req.user.id] : []);
    for (const tm of teams) items.push({ ...tm, entity: 'team', label: 'Team' });

    items.sort((a, b) => new Date(b.deleted_at) - new Date(a.deleted_at));
    res.json({ items });
  } catch (err) {
    console.error('listRecycleBin error:', err);
    res.status(500).json({ error: 'Failed to load recycle bin' });
  }
}

async function assertPermission(req, entity, id) {
  if (!ENTITY_TABLES[entity]) {
    const e = new Error('Invalid recycle bin entity');
    e.statusCode = 400;
    throw e;
  }
  if (req.user.role === 'teacher') {
    if (!['task', 'internship', 'project', 'team'].includes(entity)) {
      const e = new Error('Teachers can only restore/purge their own tasks, internships, teams, and projects');
      e.statusCode = 403;
      throw e;
    }
    const table = ENTITY_TABLES[entity];
    const col = entity === 'internship' ? 'teacher_id' : 'created_by';
    const rows = await query(`SELECT id FROM ${table} WHERE id = ? AND ${col} = ?`, [id, req.user.id]);
    if (!rows.length) {
      const e = new Error('Item not found or unauthorized');
      e.statusCode = 403;
      throw e;
    }
  }
}

async function restoreItem(req, res) {
  try {
    const { entity, id } = req.body;
    const itemId = Number(id);
    await assertPermission(req, entity, itemId);
    const table = ENTITY_TABLES[entity];
    await query(`UPDATE ${table} SET deleted_at = NULL WHERE id = ?`, [itemId]);
    if (entity === 'letter') {
      const lRows = await query('SELECT student_id, type FROM letters WHERE id = ?', [itemId]);
      if (lRows[0]?.type === 'completion') {
        await syncStudentCompletionStatus(lRows[0].student_id);
      }
    }

    await logAudit({
      user: req.user,
      action: 'RECYCLE_BIN_RESTORED',
      entityType: entity,
      entityId: itemId,
      req,
    });
    res.json({ message: 'Item restored successfully!' });
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message || 'Restore failed' });
  }
}

async function permanentDeleteItem(req, res) {
  try {
    const { entity, id } = req.body;
    const itemId = Number(id);
    await assertPermission(req, entity, itemId);
    const table = ENTITY_TABLES[entity];

    let deletedLetter = null;
    if (entity === 'letter') {
      const lRows = await query('SELECT student_id, type FROM letters WHERE id = ?', [itemId]);
      deletedLetter = lRows[0] || null;
    }
    if (entity === 'domain') {
      await query('UPDATE student_profiles SET domain_id = NULL WHERE domain_id = ?', [itemId]);
      await query('UPDATE student_profiles SET preferred_domain_id = NULL WHERE preferred_domain_id = ?', [itemId]);
      await query('DELETE FROM batches WHERE domain_id = ?', [itemId]);
    }
    await query(`DELETE FROM ${table} WHERE id = ?`, [itemId]);
    if (deletedLetter?.type === 'completion') {
      await syncStudentCompletionStatus(deletedLetter.student_id);
    }

    await logAudit({
      user: req.user,
      action: 'RECYCLE_BIN_PERMANENT_DELETE',
      entityType: entity,
      entityId: itemId,
      req,
    });
    res.json({ message: 'Permanently deleted!' });
  } catch (err) {
    console.error('permanentDeleteItem error:', err);
    res.status(err.statusCode || 500).json({ error: err.message || 'Permanent delete failed' });
  }
}

async function emptyRecycleBin(req, res) {
  try {
    if (req.user.role === 'teacher') {
      await query('DELETE FROM tasks WHERE deleted_at IS NOT NULL AND created_by = ?', [req.user.id]);
      await query('DELETE FROM projects WHERE deleted_at IS NOT NULL AND created_by = ?', [req.user.id]);
      await query('DELETE FROM batches WHERE deleted_at IS NOT NULL AND teacher_id = ?', [req.user.id]);
    } else {
      const deletedCompletionLetters = await query(
        "SELECT DISTINCT student_id FROM letters WHERE deleted_at IS NOT NULL AND type = 'completion'"
      );
      for (const table of ['support_queries', 'letters', 'announcements', 'projects', 'tasks', 'batches', 'users']) {
        await query(`DELETE FROM ${table} WHERE deleted_at IS NOT NULL`);
      }
      for (const row of deletedCompletionLetters) {
        await syncStudentCompletionStatus(row.student_id);
      }
      const deletedDomains = await query('SELECT id FROM domains WHERE deleted_at IS NOT NULL');
      for (const d of deletedDomains) {
        await query('UPDATE student_profiles SET domain_id = NULL WHERE domain_id = ?', [d.id]);
        await query('UPDATE student_profiles SET preferred_domain_id = NULL WHERE preferred_domain_id = ?', [d.id]);
        await query('DELETE FROM batches WHERE domain_id = ?', [d.id]);
        await query('DELETE FROM domains WHERE id = ?', [d.id]);
      }
    }

    await logAudit({
      user: req.user,
      action: 'RECYCLE_BIN_EMPTIED',
      entityType: 'recycle_bin',
      req,
    });
    res.json({ message: 'Recycle Bin emptied permanently' });
  } catch (err) {
    console.error('emptyRecycleBin error:', err);
    res.status(500).json({ error: 'Failed to empty recycle bin' });
  }
}

module.exports = {
  listRecycleBin,
  restoreItem,
  permanentDeleteItem,
  emptyRecycleBin,
};

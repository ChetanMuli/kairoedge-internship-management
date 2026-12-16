const { query, getPool } = require('../config/db');
const { logAudit, createNotification } = require('../utils/audit');

async function attachMembers(projects) {
  if (!projects.length) return [];
  const ids = projects.map((p) => p.id);
  const placeholders = ids.map(() => '?').join(',');
  const members = await query(
    `SELECT pm.*, u.name, u.email, u.mobile, sp.college, sp.course, d.name AS domain_name
     FROM project_members pm
     JOIN users u ON u.id = pm.student_id
     LEFT JOIN student_profiles sp ON sp.user_id = u.id
     LEFT JOIN domains d ON d.id = sp.domain_id
     WHERE pm.project_id IN (${placeholders}) AND u.deleted_at IS NULL
     ORDER BY pm.is_leader DESC, u.name ASC`,
    ids
  );
  const map = {};
  for (const m of members) {
    if (!map[m.project_id]) map[m.project_id] = [];
    map[m.project_id].push(m);
  }
  return projects.map((p) => ({
    ...p,
    members: map[p.id] || [],
  }));
}

async function listProjects(req, res) {
  try {
    const { batch_id, status } = req.query;
    let sql = `
      SELECT p.*, b.name AS batch_name, d.name AS domain_name, u.name AS creator_name
      FROM projects p
      LEFT JOIN batches b ON b.id = p.batch_id
      LEFT JOIN domains d ON d.id = p.domain_id
      LEFT JOIN users u ON u.id = p.created_by
      WHERE p.deleted_at IS NULL
    `;
    const params = [];

    if (req.user.role === 'student') {
      sql += ' AND EXISTS (SELECT 1 FROM project_members pm WHERE pm.project_id = p.id AND pm.student_id = ?)';
      params.push(req.user.id);
    } else if (req.user.role === 'teacher') {
      sql += ' AND (p.created_by = ? OR b.teacher_id = ?)';
      params.push(req.user.id, req.user.id);
    }
    if (batch_id) {
      sql += ' AND p.batch_id = ?';
      params.push(Number(batch_id));
    }
    if (status) {
      sql += ' AND p.status = ?';
      params.push(status);
    }
    sql += ' ORDER BY p.created_at DESC';

    const rows = await query(sql, params);
    const enriched = await attachMembers(rows);
    res.json({ projects: enriched });
  } catch (err) {
    console.error('listProjects error:', err);
    res.status(500).json({ error: 'Failed to load projects' });
  }
}

async function createProject(req, res) {
  const conn = await getPool().getConnection();
  try {
    const { title, description, batch_id, domain_id, deadline, status, members } = req.body;
    if (!title?.trim()) return res.status(400).json({ error: 'Project title is required' });
    const memberList = Array.isArray(members) ? members : [];
    if (!memberList.length) {
      return res.status(400).json({ error: 'Select at least one student team member' });
    }

    await conn.beginTransaction();
    const [ins] = await conn.query(
      `INSERT INTO projects (title, description, batch_id, domain_id, created_by, deadline, status)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        title.trim(),
        description?.trim() || null,
        batch_id ? Number(batch_id) : null,
        domain_id ? Number(domain_id) : null,
        req.user.id,
        deadline || null,
        status || 'In Progress',
      ]
    );
    const projectId = ins.insertId;

    for (const m of memberList) {
      if (!m.student_id) continue;
      await conn.query(
        `INSERT INTO project_members (project_id, student_id, role_title, is_leader)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE role_title = VALUES(role_title), is_leader = VALUES(is_leader)`,
        [projectId, Number(m.student_id), m.role_title?.trim() || null, m.is_leader ? 1 : 0]
      );
    }
    await conn.commit();

    for (const m of memberList) {
      if (!m.student_id) continue;
      await createNotification({
        userId: Number(m.student_id),
        title: 'Assigned to Project Team',
        message: `${req.user.name} assigned you to "${title.trim()}"${m.is_leader ? ' as Team Leader' : ''}.`,
        type: 'task',
      });
    }

    await logAudit({
      user: req.user,
      action: 'PROJECT_CREATED',
      entityType: 'project',
      entityId: projectId,
      details: { title: title.trim(), memberCount: memberList.length },
      req,
    });

    res.status(201).json({ id: projectId, message: 'Project & team assigned successfully!' });
  } catch (err) {
    await conn.rollback().catch(() => {});
    console.error('createProject error:', err);
    res.status(500).json({ error: 'Failed to create project' });
  } finally {
    conn.release();
  }
}

async function updateProject(req, res) {
  const conn = await getPool().getConnection();
  try {
    const projectId = Number(req.params.id);
    const { title, description, batch_id, domain_id, deadline, status, members } = req.body;

    const [existing] = await conn.query('SELECT * FROM projects WHERE id = ? AND deleted_at IS NULL', [projectId]);
    if (!existing.length) return res.status(404).json({ error: 'Project not found' });
    if (req.user.role === 'teacher' && existing[0].created_by !== req.user.id) {
      const [b] = await conn.query('SELECT teacher_id FROM batches WHERE id = ?', [existing[0].batch_id || -1]);
      if (b[0]?.teacher_id !== req.user.id) {
        return res.status(403).json({ error: 'Not authorized to edit this project' });
      }
    }

    await conn.beginTransaction();
    await conn.query(
      `UPDATE projects
       SET title = COALESCE(?, title),
           description = COALESCE(?, description),
           batch_id = ?,
           domain_id = ?,
           deadline = ?,
           status = COALESCE(?, status)
       WHERE id = ?`,
      [
        title?.trim() || null,
        description ?? existing[0].description,
        batch_id !== undefined ? (batch_id ? Number(batch_id) : null) : existing[0].batch_id,
        domain_id !== undefined ? (domain_id ? Number(domain_id) : null) : existing[0].domain_id,
        deadline !== undefined ? deadline || null : existing[0].deadline,
        status || null,
        projectId,
      ]
    );

    if (Array.isArray(members)) {
      await conn.query('DELETE FROM project_members WHERE project_id = ?', [projectId]);
      for (const m of members) {
        if (!m.student_id) continue;
        await conn.query(
          `INSERT INTO project_members (project_id, student_id, role_title, is_leader)
           VALUES (?, ?, ?, ?)`,
          [projectId, Number(m.student_id), m.role_title?.trim() || null, m.is_leader ? 1 : 0]
        );
      }
    }
    await conn.commit();

    await logAudit({
      user: req.user,
      action: 'PROJECT_UPDATED',
      entityType: 'project',
      entityId: projectId,
      details: { title, status },
      req,
    });
    res.json({ message: 'Project updated successfully!' });
  } catch (err) {
    await conn.rollback().catch(() => {});
    console.error('updateProject error:', err);
    res.status(500).json({ error: 'Failed to update project' });
  } finally {
    conn.release();
  }
}

async function softDeleteProject(req, res) {
  try {
    const projectId = Number(req.params.id);
    const rows = await query('SELECT * FROM projects WHERE id = ? AND deleted_at IS NULL', [projectId]);
    if (!rows.length) return res.status(404).json({ error: 'Project not found' });
    if (req.user.role === 'teacher' && rows[0].created_by !== req.user.id) {
      return res.status(403).json({ error: 'You can only remove your own projects' });
    }
    await query('UPDATE projects SET deleted_at = NOW() WHERE id = ?', [projectId]);
    await logAudit({
      user: req.user,
      action: 'PROJECT_MOVED_TO_RECYCLE_BIN',
      entityType: 'project',
      entityId: projectId,
      details: { title: rows[0].title },
      req,
    });
    res.json({ message: 'Project moved to Recycle Bin' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete project' });
  }
}

module.exports = {
  listProjects,
  createProject,
  updateProject,
  softDeleteProject,
};

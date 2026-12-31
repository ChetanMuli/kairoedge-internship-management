const { query, getPool } = require('../config/db');
const { logAudit, createNotification } = require('../utils/audit');

async function attachTeamMembers(teams) {
  if (!teams.length) return [];
  const ids = teams.map((t) => t.id);
  const placeholders = ids.map(() => '?').join(',');
  const members = await query(
    `SELECT tm.*, u.name, u.email, u.mobile, sp.college, sp.course,
            COALESCE(d.name, pd.name) AS domain_name
     FROM team_members tm
     JOIN users u ON u.id = tm.student_id
     LEFT JOIN student_profiles sp ON sp.user_id = u.id
     LEFT JOIN domains d ON d.id = sp.domain_id
     LEFT JOIN domains pd ON pd.id = sp.preferred_domain_id
     WHERE tm.team_id IN (${placeholders}) AND u.deleted_at IS NULL
     ORDER BY tm.is_leader DESC, u.name ASC`,
    ids
  );
  const map = {};
  for (const m of members) {
    if (!map[m.team_id]) map[m.team_id] = [];
    map[m.team_id].push(m);
  }
  return teams.map((t) => ({
    ...t,
    members: map[t.id] || [],
  }));
}

async function attachProjectMembers(projects) {
  if (!projects.length) return [];
  const teamIds = [...new Set(projects.map((p) => p.team_id).filter(Boolean))];
  const projectIds = projects.map((p) => p.id);

  const teamMap = {};
  if (teamIds.length) {
    const tPh = teamIds.map(() => '?').join(',');
    const tMems = await query(
      `SELECT tm.*, u.name, u.email, u.mobile, sp.college, sp.course,
              COALESCE(d.name, pd.name) AS domain_name
       FROM team_members tm
       JOIN users u ON u.id = tm.student_id
       LEFT JOIN student_profiles sp ON sp.user_id = u.id
       LEFT JOIN domains d ON d.id = sp.domain_id
       LEFT JOIN domains pd ON pd.id = sp.preferred_domain_id
       WHERE tm.team_id IN (${tPh}) AND u.deleted_at IS NULL
       ORDER BY tm.is_leader DESC, u.name ASC`,
      teamIds
    );
    for (const m of tMems) {
      if (!teamMap[m.team_id]) teamMap[m.team_id] = [];
      teamMap[m.team_id].push(m);
    }
  }

  const pPh = projectIds.map(() => '?').join(',');
  const legacyMems = await query(
    `SELECT pm.*, u.name, u.email, u.mobile, sp.college, sp.course,
            COALESCE(d.name, pd.name) AS domain_name
     FROM project_members pm
     JOIN users u ON u.id = pm.student_id
     LEFT JOIN student_profiles sp ON sp.user_id = u.id
     LEFT JOIN domains d ON d.id = sp.domain_id
     LEFT JOIN domains pd ON pd.id = sp.preferred_domain_id
     WHERE pm.project_id IN (${pPh}) AND u.deleted_at IS NULL
     ORDER BY pm.is_leader DESC, u.name ASC`,
    projectIds
  );
  const legacyMap = {};
  for (const m of legacyMems) {
    if (!legacyMap[m.project_id]) legacyMap[m.project_id] = [];
    legacyMap[m.project_id].push(m);
  }

  return projects.map((p) => ({
    ...p,
    members: p.team_id ? teamMap[p.team_id] || [] : legacyMap[p.id] || [],
  }));
}

async function listTeams(req, res) {
  try {
    const { batch_id } = req.query;
    let sql = `
      SELECT t.*, b.name AS batch_name, b.type AS batch_type, u.name AS creator_name
      FROM teams t
      LEFT JOIN batches b ON b.id = t.batch_id
      LEFT JOIN users u ON u.id = t.created_by
      WHERE t.deleted_at IS NULL
    `;
    const params = [];

    if (req.user.role === 'student') {
      sql += ' AND EXISTS (SELECT 1 FROM team_members tm WHERE tm.team_id = t.id AND tm.student_id = ?)';
      params.push(req.user.id);
    } else if (req.user.role === 'teacher') {
      sql += ' AND (t.created_by = ? OR b.teacher_id = ? OR EXISTS (SELECT 1 FROM batch_teachers bt WHERE bt.batch_id = b.id AND bt.teacher_id = ?))';
      params.push(req.user.id, req.user.id, req.user.id);
    }
    if (batch_id) {
      sql += ' AND t.batch_id = ?';
      params.push(Number(batch_id));
    }
    sql += ' ORDER BY t.created_at DESC';

    const rows = await query(sql, params);
    const teams = await attachTeamMembers(rows);
    res.json({ teams });
  } catch (err) {
    console.error('listTeams error:', err);
    res.status(500).json({ error: 'Failed to load teams' });
  }
}

async function createTeam(req, res) {
  const conn = await getPool().getConnection();
  try {
    const { name, batch_id, description, members } = req.body;
    if (!name?.trim()) return res.status(400).json({ error: 'Team name is required' });
    if (!batch_id) return res.status(400).json({ error: 'Select an internship to build the team' });
    const memberList = Array.isArray(members) ? members : [];
    if (!memberList.length) {
      return res.status(400).json({ error: 'Select at least one student for this team' });
    }

    await conn.beginTransaction();
    const [ins] = await conn.query(
      'INSERT INTO teams (name, batch_id, description, created_by) VALUES (?, ?, ?, ?)',
      [name.trim(), Number(batch_id), description?.trim() || null, req.user.id]
    );
    const teamId = ins.insertId;

    for (const m of memberList) {
      if (!m.student_id) continue;
      await conn.query(
        `INSERT INTO team_members (team_id, student_id, role_title, is_leader)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE role_title = VALUES(role_title), is_leader = VALUES(is_leader)`,
        [teamId, Number(m.student_id), m.role_title?.trim() || null, m.is_leader ? 1 : 0]
      );
    }
    await conn.commit();

    for (const m of memberList) {
      if (!m.student_id) continue;
      await createNotification({
        userId: Number(m.student_id),
        title: `Added to Team: ${name.trim()}`,
        message: `${req.user.name} added you to team "${name.trim()}"${m.is_leader ? ' as Team Leader' : ''}.`,
        type: 'task',
      });
    }

    await logAudit({
      user: req.user,
      action: 'TEAM_CREATED',
      entityType: 'team',
      entityId: teamId,
      details: { name: name.trim(), batch_id: Number(batch_id), memberCount: memberList.length },
      req,
    });

    res.status(201).json({ id: teamId, message: 'Team created successfully!' });
  } catch (err) {
    await conn.rollback().catch(() => {});
    console.error('createTeam error:', err);
    res.status(500).json({ error: 'Failed to create team' });
  } finally {
    conn.release();
  }
}

async function updateTeam(req, res) {
  const conn = await getPool().getConnection();
  try {
    const teamId = Number(req.params.id);
    const { name, batch_id, description, members } = req.body;
    const [existing] = await conn.query('SELECT * FROM teams WHERE id = ? AND deleted_at IS NULL', [teamId]);
    if (!existing.length) return res.status(404).json({ error: 'Team not found' });

    if (req.user.role === 'teacher' && existing[0].created_by !== req.user.id) {
      const [b] = await conn.query(
        'SELECT id FROM batches b WHERE id = ? AND (b.teacher_id = ? OR EXISTS (SELECT 1 FROM batch_teachers bt WHERE bt.batch_id = b.id AND bt.teacher_id = ?))',
        [existing[0].batch_id || -1, req.user.id, req.user.id]
      );
      if (!b.length) {
        return res.status(403).json({ error: 'Not authorized to edit this team' });
      }
    }

    await conn.beginTransaction();
    await conn.query(
      `UPDATE teams
       SET name = COALESCE(?, name),
           batch_id = COALESCE(?, batch_id),
           description = ?
       WHERE id = ?`,
      [
        name?.trim() || null,
        batch_id ? Number(batch_id) : null,
        description !== undefined ? description?.trim() || null : existing[0].description,
        teamId,
      ]
    );
    if (Array.isArray(members)) {
      await conn.query('DELETE FROM team_members WHERE team_id = ?', [teamId]);
      for (const m of members) {
        if (!m.student_id) continue;
        await conn.query(
          'INSERT INTO team_members (team_id, student_id, role_title, is_leader) VALUES (?, ?, ?, ?)',
          [teamId, Number(m.student_id), m.role_title?.trim() || null, m.is_leader ? 1 : 0]
        );
      }
    }
    await conn.commit();
    res.json({ message: 'Team updated successfully!' });
  } catch (err) {
    await conn.rollback().catch(() => {});
    console.error('updateTeam error:', err);
    res.status(500).json({ error: 'Failed to update team' });
  } finally {
    conn.release();
  }
}

async function softDeleteTeam(req, res) {
  try {
    const teamId = Number(req.params.id);
    const rows = await query('SELECT * FROM teams WHERE id = ? AND deleted_at IS NULL', [teamId]);
    if (!rows.length) return res.status(404).json({ error: 'Team not found' });
    if (req.user.role === 'teacher' && rows[0].created_by !== req.user.id) {
      const own = await query(
        'SELECT id FROM batches b WHERE id = ? AND (b.teacher_id = ? OR EXISTS (SELECT 1 FROM batch_teachers bt WHERE bt.batch_id = b.id AND bt.teacher_id = ?))',
        [rows[0].batch_id || -1, req.user.id, req.user.id]
      );
      if (!own.length) {
        return res.status(403).json({ error: 'Not authorized to delete this team' });
      }
    }
    await query('UPDATE teams SET deleted_at = NOW() WHERE id = ?', [teamId]);
    await logAudit({
      user: req.user,
      action: 'TEAM_MOVED_TO_RECYCLE_BIN',
      entityType: 'team',
      entityId: teamId,
      details: { name: rows[0].name },
      req,
    });
    res.json({ message: 'Team moved to Recycle Bin' });
  } catch {
    res.status(500).json({ error: 'Failed to delete team' });
  }
}

async function listProjects(req, res) {
  try {
    const { batch_id, status } = req.query;
    let sql = `
      SELECT p.*, b.name AS batch_name, t.name AS team_name, u.name AS creator_name
      FROM projects p
      LEFT JOIN batches b ON b.id = p.batch_id
      LEFT JOIN teams t ON t.id = p.team_id AND t.deleted_at IS NULL
      LEFT JOIN users u ON u.id = p.created_by
      WHERE p.deleted_at IS NULL
    `;
    const params = [];

    if (req.user.role === 'student') {
      sql += ` AND (
        (p.team_id IS NOT NULL AND EXISTS (SELECT 1 FROM team_members tm WHERE tm.team_id = p.team_id AND tm.student_id = ?))
        OR EXISTS (SELECT 1 FROM project_members pm WHERE pm.project_id = p.id AND pm.student_id = ?)
      )`;
      params.push(req.user.id, req.user.id);
    } else if (req.user.role === 'teacher') {
      sql += ' AND (p.created_by = ? OR b.teacher_id = ? OR EXISTS (SELECT 1 FROM batch_teachers bt WHERE bt.batch_id = b.id AND bt.teacher_id = ?))';
      params.push(req.user.id, req.user.id, req.user.id);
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
    const enriched = await attachProjectMembers(rows);
    res.json({ projects: enriched });
  } catch (err) {
    console.error('listProjects error:', err);
    res.status(500).json({ error: 'Failed to load projects' });
  }
}

async function createProject(req, res) {
  const conn = await getPool().getConnection();
  try {
    const { title, description, batch_id, team_id, deadline, status, members } = req.body;
    if (!title?.trim()) return res.status(400).json({ error: 'Project name is required' });
    const memberList = Array.isArray(members) ? members : [];
    if (!team_id && !memberList.length) {
      return res.status(400).json({ error: 'Select a team for this project' });
    }

    await conn.beginTransaction();
    const [ins] = await conn.query(
      `INSERT INTO projects (title, description, batch_id, domain_id, team_id, created_by, deadline, status)
       VALUES (?, ?, ?, NULL, ?, ?, ?, ?)`,
      [
        title.trim(),
        description?.trim() || null,
        batch_id ? Number(batch_id) : null,
        team_id ? Number(team_id) : null,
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

    // Notify team members if assigned via team_id
    if (team_id) {
      const tMembers = await query('SELECT student_id FROM team_members WHERE team_id = ?', [Number(team_id)]);
      for (const m of tMembers) {
        await createNotification({
          userId: Number(m.student_id),
          title: 'New Project Assigned to Your Team',
          message: `${req.user.name} assigned project "${title.trim()}" to your team.`,
          type: 'task',
        });
      }
    }

    await logAudit({
      user: req.user,
      action: 'PROJECT_CREATED',
      entityType: 'project',
      entityId: projectId,
      details: { title: title.trim(), team_id: team_id ? Number(team_id) : null },
      req,
    });

    res.status(201).json({ id: projectId, message: 'Project created and assigned to team!' });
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
    const { title, description, batch_id, team_id, deadline, status, members } = req.body;

    const [existing] = await conn.query('SELECT * FROM projects WHERE id = ? AND deleted_at IS NULL', [projectId]);
    if (!existing.length) return res.status(404).json({ error: 'Project not found' });
    if (req.user.role === 'teacher' && existing[0].created_by !== req.user.id) {
      const [b] = await conn.query(
        'SELECT id FROM batches b WHERE id = ? AND (b.teacher_id = ? OR EXISTS (SELECT 1 FROM batch_teachers bt WHERE bt.batch_id = b.id AND bt.teacher_id = ?))',
        [existing[0].batch_id || -1, req.user.id, req.user.id]
      );
      if (!b.length) {
        return res.status(403).json({ error: 'Not authorized to edit this project' });
      }
    }

    await conn.beginTransaction();
    await conn.query(
      `UPDATE projects
       SET title = COALESCE(?, title),
           description = COALESCE(?, description),
           batch_id = ?,
           team_id = ?,
           deadline = ?,
           status = COALESCE(?, status)
       WHERE id = ?`,
      [
        title?.trim() || null,
        description ?? existing[0].description,
        batch_id !== undefined ? (batch_id ? Number(batch_id) : null) : existing[0].batch_id,
        team_id !== undefined ? (team_id ? Number(team_id) : null) : existing[0].team_id,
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
      const own = await query(
        'SELECT id FROM batches b WHERE id = ? AND (b.teacher_id = ? OR EXISTS (SELECT 1 FROM batch_teachers bt WHERE bt.batch_id = b.id AND bt.teacher_id = ?))',
        [rows[0].batch_id || -1, req.user.id, req.user.id]
      );
      if (!own.length) {
        return res.status(403).json({ error: 'Not authorized to remove this project' });
      }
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
  } catch {
    res.status(500).json({ error: 'Failed to delete project' });
  }
}

module.exports = {
  listTeams,
  createTeam,
  updateTeam,
  softDeleteTeam,
  listProjects,
  createProject,
  updateProject,
  softDeleteProject,
};

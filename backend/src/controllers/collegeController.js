const { query } = require('../config/db');
const { logAudit } = require('../utils/audit');
const { delCache } = require('../utils/cache');

async function listColleges(req, res) {
  try {
    const { city, search } = req.query;
    let sql = `
      SELECT c.*,
             (SELECT COUNT(*)
              FROM student_profiles sp
              JOIN users u ON u.id = sp.user_id
              WHERE sp.college = c.name AND u.deleted_at IS NULL) AS student_count
      FROM colleges c
      WHERE c.deleted_at IS NULL
    `;
    const params = [];
    if (city && city !== 'All') {
      sql += ' AND c.city = ?';
      params.push(city);
    }
    if (search) {
      sql += ' AND (c.name LIKE ? OR c.city LIKE ?)';
      const like = `%${search.trim()}%`;
      params.push(like, like);
    }
    sql += ' ORDER BY c.city ASC, c.name ASC';
    const colleges = await query(sql, params);
    res.json({ colleges });
  } catch (err) {
    console.error('listColleges error:', err);
    res.status(500).json({ error: 'Failed to load colleges' });
  }
}

async function createCollege(req, res) {
  try {
    const { name, city } = req.body;
    if (!name?.trim()) {
      return res.status(400).json({ error: 'College name is required' });
    }
    const cleanCity = city?.trim() || 'Pune';
    const resIns = await query(
      'INSERT INTO colleges (name, city, active) VALUES (?, ?, 1)',
      [name.trim(), cleanCity]
    );
    await logAudit({
      user: req.user,
      action: 'COLLEGE_ADDED',
      entityType: 'college',
      entityId: resIns.insertId,
      details: { name: name.trim(), city: cleanCity },
      req,
    });
    delCache('public_meta');
    res.status(201).json({ id: resIns.insertId, message: 'College added successfully' });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'This college already exists in the directory' });
    }
    res.status(500).json({ error: 'Failed to add college' });
  }
}

async function updateCollege(req, res) {
  try {
    const id = Number(req.params.id);
    const { name, city, active } = req.body;
    const rows = await query('SELECT * FROM colleges WHERE id = ? AND deleted_at IS NULL', [id]);
    if (!rows.length) return res.status(404).json({ error: 'College not found' });

    await query(
      `UPDATE colleges
       SET name = COALESCE(?, name),
           city = COALESCE(?, city),
           active = COALESCE(?, active)
       WHERE id = ?`,
      [
        name?.trim() || null,
        city?.trim() || null,
        active !== undefined ? (active ? 1 : 0) : null,
        id,
      ]
    );
    delCache('public_meta');
    res.json({ message: 'College updated successfully' });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Another college with this name already exists' });
    }
    res.status(500).json({ error: 'Failed to update college' });
  }
}

async function softDeleteCollege(req, res) {
  try {
    const id = Number(req.params.id);
    const rows = await query('SELECT * FROM colleges WHERE id = ? AND deleted_at IS NULL', [id]);
    if (!rows.length) return res.status(404).json({ error: 'College not found' });
    await query('UPDATE colleges SET deleted_at = NOW() WHERE id = ?', [id]);
    await logAudit({
      user: req.user,
      action: 'COLLEGE_MOVED_TO_RECYCLE_BIN',
      entityType: 'college',
      entityId: id,
      details: { name: rows[0].name },
      req,
    });
    delCache('public_meta');
    res.json({ message: 'College moved to Recycle Bin' });
  } catch {
    res.status(500).json({ error: 'Failed to delete college' });
  }
}

module.exports = {
  listColleges,
  createCollege,
  updateCollege,
  softDeleteCollege,
};

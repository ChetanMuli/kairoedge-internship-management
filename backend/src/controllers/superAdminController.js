const bcrypt = require('bcryptjs');
const fs = require('fs');
const path = require('path');
const { query, getPool } = require('../config/db');
const { logAudit } = require('../utils/audit');
const { delCache } = require('../utils/cache');
const {
  DEFAULT_TEACHER_PERMISSIONS,
  parseTeacherPermissions,
  syncTeacherBatches,
  getTeacherBatchesMap,
} = require('../utils/helpers');

async function getCompanySettings(req, res) {
  try {
    const rows = await query('SELECT * FROM company_settings WHERE id = 1');
    const templates = await query('SELECT * FROM letter_templates ORDER BY id ASC');
    res.json({ settings: rows[0] || {}, templates });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load company settings' });
  }
}

async function updateCompanySettings(req, res) {
  try {
    const {
      company_name,
      tagline,
      address,
      email,
      phone,
      website,
      signatory_name,
      signatory_designation,
      signatory2_name,
      signatory2_designation,
      clear_signature,
      clear_signature2,
      min_attendance_percent,
      default_attendance_window_mins,
      ref_format,
      qr_verification_enabled,
    } = req.body;

    const files = req.files || {};
    const logoPath = files.logo?.[0] ? `/uploads/company/${files.logo[0].filename}` : null;
    const letterheadPath = files.letterhead?.[0]
      ? `/uploads/company/${files.letterhead[0].filename}`
      : null;
    const signaturePath = files.signature?.[0]
      ? `/uploads/company/${files.signature[0].filename}`
      : null;
    const signature2Path = files.signature2?.[0]
      ? `/uploads/company/${files.signature2[0].filename}`
      : null;
    const stampPath = files.stamp?.[0] ? `/uploads/company/${files.stamp[0].filename}` : null;

    await query(
      `UPDATE company_settings
       SET company_name = COALESCE(?, company_name),
           tagline = COALESCE(?, tagline),
           address = COALESCE(?, address),
           email = COALESCE(?, email),
           phone = COALESCE(?, phone),
           website = COALESCE(?, website),
           signatory_name = COALESCE(?, signatory_name),
           signatory_designation = COALESCE(?, signatory_designation),
           signatory2_name = COALESCE(?, signatory2_name),
           signatory2_designation = COALESCE(?, signatory2_designation),
           min_attendance_percent = COALESCE(?, min_attendance_percent),
           default_attendance_window_mins = COALESCE(?, default_attendance_window_mins),
           ref_format = COALESCE(?, ref_format),
           qr_verification_enabled = COALESCE(?, qr_verification_enabled),
           logo_path = COALESCE(?, logo_path),
           letterhead_path = COALESCE(?, letterhead_path),
           signature_path = CASE WHEN ? = 1 THEN NULL ELSE COALESCE(?, signature_path) END,
           signature2_path = CASE WHEN ? = 1 THEN NULL ELSE COALESCE(?, signature2_path) END,
           stamp_path = COALESCE(?, stamp_path)
       WHERE id = 1`,
      [
        company_name || null,
        tagline || null,
        address || null,
        email || null,
        phone || null,
        website || null,
        signatory_name || null,
        signatory_designation || null,
        signatory2_name || null,
        signatory2_designation || null,
        min_attendance_percent !== undefined ? Number(min_attendance_percent) : null,
        default_attendance_window_mins !== undefined ? Number(default_attendance_window_mins) : null,
        ref_format || null,
        qr_verification_enabled !== undefined
          ? qr_verification_enabled === 'true' || qr_verification_enabled === true || qr_verification_enabled === '1'
            ? 1
            : 0
          : null,
        logoPath,
        letterheadPath,
        clear_signature === '1' || clear_signature === 'true' ? 1 : 0,
        signaturePath,
        clear_signature2 === '1' || clear_signature2 === 'true' ? 1 : 0,
        signature2Path,
        stampPath,
      ]
    );

    await logAudit({
      user: req.user,
      action: 'UPDATE_COMPANY_SETTINGS',
      entityType: 'company_settings',
      entityId: 1,
      details: { company_name, min_attendance_percent, ref_format },
      req,
    });

    delCache('public_meta');
    const updated = await query('SELECT * FROM company_settings WHERE id = 1');
    res.json({ message: 'Company settings saved', settings: updated[0] });
  } catch (err) {
    console.error('updateCompanySettings error:', err);
    res.status(500).json({ error: 'Failed to update company settings' });
  }
}

async function updateLetterTemplate(req, res) {
  try {
    const type = req.params.type;
    if (!['offer', 'joining', 'completion'].includes(type)) {
      return res.status(400).json({ error: 'Invalid letter template type' });
    }
    const { subject, body_html } = req.body;
    if (!subject || !body_html) {
      return res.status(400).json({ error: 'Subject and body content are required' });
    }

    await query(
      `INSERT INTO letter_templates (type, subject, body_html, updated_by)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE subject = VALUES(subject), body_html = VALUES(body_html), updated_by = VALUES(updated_by)`,
      [type, subject, body_html, req.user.id]
    );

    await logAudit({
      user: req.user,
      action: 'UPDATE_LETTER_TEMPLATE',
      entityType: 'letter_template',
      entityId: type,
      details: { subject },
      req,
    });

    res.json({ message: `${type.toUpperCase()} letter template updated` });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update template' });
  }
}

async function listStaffUsers(req, res) {
  try {
    const users = await query(`
      SELECT id, role, name, email, mobile, status, designation, department, permissions, created_at
      FROM users
      WHERE role IN ('admin', 'teacher', 'super_admin') AND deleted_at IS NULL
      ORDER BY FIELD(role, 'super_admin', 'admin', 'teacher'), name ASC
    `);
    const teacherIds = users.filter((u) => u.role === 'teacher').map((u) => u.id);
    const batchMap = await getTeacherBatchesMap(query, teacherIds);

    res.json({
      users: users.map((u) => {
        const bList = u.role === 'teacher' ? batchMap[u.id] || [] : [];
        return {
          ...u,
          permissions: u.role === 'teacher' ? parseTeacherPermissions(u.permissions) : null,
          assigned_batches: u.role === 'teacher' ? bList : [],
          batch_ids: u.role === 'teacher' ? bList.map((b) => b.id) : [],
          batch_names: u.role === 'teacher' ? bList.map((b) => b.name).join(', ') : '',
          batch_count: bList.length,
        };
      }),
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load staff users' });
  }
}

async function createStaffUser(req, res) {
  try {
    const { role, name, email, mobile, password, designation, department, permissions, batch_ids } = req.body;
    if (!['admin', 'teacher', 'super_admin'].includes(role)) {
      return res.status(400).json({ error: 'Role must be admin, teacher, or super_admin' });
    }
    if (!name || !email || !mobile || !password || password.length < 8) {
      return res.status(400).json({ error: 'All fields and min 8-char password are required' });
    }
    const cleanMobile = String(mobile).replace(/\D/g, '');
    if (!/^\d{10}$/.test(cleanMobile)) {
      return res.status(400).json({ error: 'Mobile must be 10 digits' });
    }
    const hash = await bcrypt.hash(password, 10);
    const permsJson =
      role === 'teacher'
        ? JSON.stringify(permissions ? { ...DEFAULT_TEACHER_PERMISSIONS, ...permissions } : DEFAULT_TEACHER_PERMISSIONS)
        : null;

    const resIns = await query(
      `INSERT INTO users (role, name, email, mobile, password_hash, status, designation, department, permissions)
       VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?)`,
      [
        role,
        name.trim(),
        email.trim().toLowerCase(),
        cleanMobile,
        hash,
        designation || (role === 'teacher' ? 'Technical Mentor' : role === 'admin' ? 'Program Admin' : 'Super Admin'),
        department || 'Engineering & Operations',
        permsJson,
      ]
    );

    if (role === 'teacher' && Array.isArray(batch_ids)) {
      await syncTeacherBatches(query, resIns.insertId, batch_ids);
    }

    await logAudit({
      user: req.user,
      action: 'CREATE_STAFF_USER',
      entityType: 'user',
      entityId: resIns.insertId,
      details: { role, email: email.trim().toLowerCase(), batch_ids: role === 'teacher' ? batch_ids || [] : [] },
      req,
    });
    res.status(201).json({ id: resIns.insertId, message: `${role} account created` });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Email or mobile already exists' });
    }
    res.status(500).json({ error: 'Failed to create staff account' });
  }
}

async function updateStaffUser(req, res) {
  try {
    const id = Number(req.params.id);
    if (id === req.user.id && req.body.status === 'disabled') {
      return res.status(400).json({ error: 'You cannot disable your own active Super Admin account' });
    }
    const { role, status, name, designation, department, permissions, batch_ids } = req.body;
    const permsJson = permissions ? JSON.stringify({ ...DEFAULT_TEACHER_PERMISSIONS, ...permissions }) : null;
    await query(
      `UPDATE users
       SET role = COALESCE(?, role),
           status = COALESCE(?, status),
           name = COALESCE(?, name),
           designation = COALESCE(?, designation),
           department = COALESCE(?, department),
           permissions = COALESCE(?, permissions)
       WHERE id = ? AND role IN ('admin', 'teacher', 'super_admin')`,
      [role || null, status || null, name || null, designation ?? null, department ?? null, permsJson, id]
    );
    if (Array.isArray(batch_ids)) {
      await syncTeacherBatches(query, id, batch_ids);
    }
    await logAudit({
      user: req.user,
      action: 'UPDATE_STAFF_USER',
      entityType: 'user',
      entityId: id,
      details: { role, status, batch_ids },
      req,
    });
    res.json({ message: 'Staff user updated' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update staff user' });
  }
}

async function getAuditLogs(req, res) {
  try {
    const { action, role, search, limit = 100 } = req.query;
    let sql = 'SELECT * FROM audit_logs WHERE 1=1';
    const params = [];

    if (action) {
      sql += ' AND action LIKE ?';
      params.push(`%${action}%`);
    }
    if (role) {
      sql += ' AND user_role = ?';
      params.push(role);
    }
    if (search) {
      sql += ' AND (user_name LIKE ? OR action LIKE ? OR details LIKE ? OR entity_type LIKE ?)';
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }
    sql += ' ORDER BY created_at DESC LIMIT ?';
    params.push(Math.min(Number(limit) || 100, 500));

    const logs = await query(sql, params);
    res.json({ logs });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load audit logs' });
  }
}

const BACKUP_TABLES = [
  'domains',
  'users',
  'batches',
  'student_profiles',
  'tasks',
  'task_submissions',
  'attendance_sessions',
  'attendance_records',
  'demos',
  'letters',
  'announcements',
  'notifications',
  'company_settings',
  'letter_templates',
  'audit_logs',
];

async function createBackup(req, res) {
  try {
    const backupDir = path.join(__dirname, '..', '..', 'backups');
    fs.mkdirSync(backupDir, { recursive: true });

    const dump = {
      version: '1.0',
      createdAt: new Date().toISOString(),
      database: process.env.DB_NAME || 'kairoedge_ims',
      tables: {},
    };

    for (const table of BACKUP_TABLES) {
      const rows = await query(`SELECT * FROM \`${table}\``);
      dump.tables[table] = rows;
    }

    const filename = `kairoedge_ims_backup_${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
    const filePath = path.join(backupDir, filename);
    const jsonStr = JSON.stringify(dump, null, 2);
    fs.writeFileSync(filePath, jsonStr, 'utf8');

    const sizeBytes = Buffer.byteLength(jsonStr, 'utf8');
    const ins = await query(
      `INSERT INTO backups (filename, size_bytes, created_by, backup_type) VALUES (?, ?, ?, 'manual')`,
      [filename, sizeBytes, req.user.id]
    );

    await logAudit({
      user: req.user,
      action: 'DATABASE_BACKUP_CREATED',
      entityType: 'backup',
      entityId: ins.insertId,
      details: { filename, sizeBytes },
      req,
    });

    res.status(201).json({
      id: ins.insertId,
      filename,
      size_bytes: sizeBytes,
      message: 'Database backup created successfully',
    });
  } catch (err) {
    console.error('createBackup error:', err);
    res.status(500).json({ error: 'Failed to create database backup' });
  }
}

async function listBackups(req, res) {
  try {
    const rows = await query(`
      SELECT b.*, u.name AS created_by_name
      FROM backups b
      LEFT JOIN users u ON u.id = b.created_by
      ORDER BY b.created_at DESC
    `);
    res.json({ backups: rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to list backups' });
  }
}

async function downloadBackup(req, res) {
  try {
    const rows = await query('SELECT filename FROM backups WHERE id = ?', [Number(req.params.id)]);
    if (!rows.length) return res.status(404).json({ error: 'Backup record not found' });
    const filePath = path.join(__dirname, '..', '..', 'backups', rows[0].filename);
    if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'Backup file missing on disk' });
    res.download(filePath, rows[0].filename);
  } catch (err) {
    res.status(500).json({ error: 'Failed to download backup' });
  }
}

async function restoreBackup(req, res) {
  const conn = await getPool().getConnection();
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Please upload a valid KairoEdge IMS backup JSON file' });
    }
    const parsed = JSON.parse(req.file.buffer.toString('utf8'));
    if (!parsed.tables || typeof parsed.tables !== 'object') {
      return res.status(400).json({ error: 'Invalid backup file format' });
    }

    await conn.beginTransaction();
    await conn.query('SET FOREIGN_KEY_CHECKS = 0');

    for (const table of [...BACKUP_TABLES].reverse()) {
      if (Array.isArray(parsed.tables[table])) {
        await conn.query(`DELETE FROM \`${table}\``);
      }
    }

    for (const table of BACKUP_TABLES) {
      const rows = parsed.tables[table];
      if (!Array.isArray(rows) || rows.length === 0) continue;
      const cols = Object.keys(rows[0]);
      const colSql = cols.map((c) => `\`${c}\``).join(', ');
      const placeholders = cols.map(() => '?').join(', ');
      const sql = `INSERT INTO \`${table}\` (${colSql}) VALUES (${placeholders})`;
      for (const row of rows) {
        const vals = cols.map((c) => row[c]);
        await conn.query(sql, vals);
      }
    }

    await conn.query('SET FOREIGN_KEY_CHECKS = 1');
    await conn.commit();

    await logAudit({
      user: req.user,
      action: 'DATABASE_RESTORED',
      entityType: 'backup',
      details: { restoredFrom: req.file.originalname },
      req,
    });

    res.json({ message: 'Database restored successfully from backup!' });
  } catch (err) {
    await conn.query('SET FOREIGN_KEY_CHECKS = 1').catch(() => {});
    await conn.rollback().catch(() => {});
    console.error('restoreBackup error:', err);
    res.status(500).json({ error: 'Failed to restore backup: ' + err.message });
  } finally {
    conn.release();
  }
}

module.exports = {
  getCompanySettings,
  updateCompanySettings,
  updateLetterTemplate,
  listStaffUsers,
  createStaffUser,
  updateStaffUser,
  getAuditLogs,
  createBackup,
  listBackups,
  downloadBackup,
  restoreBackup,
};

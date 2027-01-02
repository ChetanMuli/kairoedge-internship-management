const fs = require('fs');
const path = require('path');
const { query } = require('../config/db');
const { logAudit, createNotification } = require('../utils/audit');
const { parseTeacherPermissions } = require('../utils/helpers');

function parseScreenshots(raw) {
  if (!raw) return [];
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function readZipCentralDirectory(filePath) {
  const buf = fs.readFileSync(filePath);
  const entries = [];
  // Find End of Central Directory record (0x06054b50)
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) return entries;
  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  let offset = buf.readUInt32LE(eocdOffset + 16);
  for (let idx = 0; idx < totalEntries && offset + 46 <= buf.length; idx++) {
    if (buf.readUInt32LE(offset) !== 0x02014b50) break;
    const compressedSize = buf.readUInt32LE(offset + 20);
    const uncompressedSize = buf.readUInt32LE(offset + 24);
    const nameLen = buf.readUInt16LE(offset + 28);
    const extraLen = buf.readUInt16LE(offset + 30);
    const commentLen = buf.readUInt16LE(offset + 32);
    const name = buf.slice(offset + 46, offset + 46 + nameLen).toString('utf8');
    if (!name.endsWith('/')) {
      entries.push({ name, compressedSize, uncompressedSize });
    }
    offset += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

async function getTeacherBatchIds(userId) {
  const rows = await query('SELECT id FROM batches WHERE teacher_id = ?', [userId]);
  return rows.map((r) => r.id);
}

async function assertTeacherPerm(user, permKey) {
  if (user.role !== 'teacher') return true;
  const rows = await query('SELECT permissions FROM users WHERE id = ?', [user.id]);
  const perms = parseTeacherPermissions(rows[0]?.permissions);
  if (!perms[permKey]) {
    throw Object.assign(new Error(`You do not have ${permKey} permission`), { statusCode: 403 });
  }
  return true;
}

async function teacherOwnsBatch(teacherId, batchId) {
  const rows = await query(
    `SELECT b.id
     FROM batches b
     WHERE b.id = ?
       AND (b.teacher_id = ? OR EXISTS (SELECT 1 FROM batch_teachers bt WHERE bt.batch_id = b.id AND bt.teacher_id = ?))`,
    [Number(batchId), Number(teacherId), Number(teacherId)]
  );
  return rows.length > 0;
}

async function listOpsContext(req, res) {
  try {
    let batches;
    let students;
    if (req.user.role === 'teacher') {
      batches = await query(
        `SELECT b.*, d.name AS domain_name FROM batches b
         LEFT JOIN domains d ON d.id = b.domain_id
         WHERE (b.teacher_id = ? OR EXISTS (SELECT 1 FROM batch_teachers bt WHERE bt.batch_id = b.id AND bt.teacher_id = ?))
           AND b.deleted_at IS NULL
         ORDER BY b.created_at DESC`,
        [req.user.id, req.user.id]
      );
      students = await query(
        `SELECT u.id, u.name, u.email, sp.batch_id, b.name AS batch_name
         FROM users u
         JOIN student_profiles sp ON sp.user_id = u.id
         JOIN batches b ON b.id = sp.batch_id
         WHERE (b.teacher_id = ? OR EXISTS (SELECT 1 FROM batch_teachers bt WHERE bt.batch_id = b.id AND bt.teacher_id = ?))
           AND u.deleted_at IS NULL AND b.deleted_at IS NULL AND u.status IN ('approved','active','completed')
         ORDER BY u.name ASC`,
        [req.user.id, req.user.id]
      );
    } else {
      batches = await query(
        `SELECT b.*, d.name AS domain_name, u.name AS teacher_name FROM batches b
         LEFT JOIN domains d ON d.id = b.domain_id
         LEFT JOIN users u ON u.id = b.teacher_id
         WHERE b.deleted_at IS NULL
         ORDER BY b.created_at DESC`
      );
      students = await query(
        `SELECT u.id, u.name, u.email, sp.batch_id, b.name AS batch_name
         FROM users u
         JOIN student_profiles sp ON sp.user_id = u.id
         LEFT JOIN batches b ON b.id = sp.batch_id
         WHERE u.role = 'student' AND u.deleted_at IS NULL AND u.status IN ('approved','active','completed')
         ORDER BY u.name ASC`
      );
    }
    const domains = await query('SELECT id, name FROM domains WHERE active = 1 AND deleted_at IS NULL ORDER BY name ASC');
    res.json({ batches, domains, students });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load operations context' });
  }
}

// ==================== TASKS & SUBMISSIONS ====================

async function listTasks(req, res) {
  try {
    let sql = `
      SELECT t.*, DATE_FORMAT(t.deadline, '%Y-%m-%d %H:%i') AS deadline,
             b.name AS batch_name, d.name AS domain_name,
             s.name AS student_name, c.name AS creator_name,
             CASE
               WHEN t.is_assigned = 0 THEN 0
               WHEN t.student_id IS NOT NULL THEN 1
               WHEN t.batch_id IS NOT NULL THEN (SELECT COUNT(*) FROM student_profiles sp JOIN users su ON su.id = sp.user_id WHERE sp.batch_id = t.batch_id AND su.deleted_at IS NULL AND su.status IN ('approved','active','completed'))
               WHEN t.domain_id IS NOT NULL THEN (SELECT COUNT(*) FROM student_profiles sp JOIN users su ON su.id = sp.user_id WHERE sp.domain_id = t.domain_id AND su.deleted_at IS NULL AND su.status IN ('approved','active','completed'))
               ELSE 0
             END AS assigned_count,
             (SELECT COUNT(*) FROM task_submissions ts WHERE ts.task_id = t.id) AS submission_count,
             (SELECT COUNT(*) FROM task_submissions ts WHERE ts.task_id = t.id AND ts.status = 'Reviewed') AS reviewed_count
      FROM tasks t
      LEFT JOIN batches b ON b.id = t.batch_id
      LEFT JOIN domains d ON d.id = t.domain_id
      LEFT JOIN users s ON s.id = t.student_id
      LEFT JOIN users c ON c.id = t.created_by
      WHERE t.deleted_at IS NULL
    `;
    const params = [];
    if (req.user.role === 'teacher') {
      sql += ' AND (t.created_by = ? OR b.teacher_id = ? OR EXISTS (SELECT 1 FROM batch_teachers bt WHERE bt.batch_id = b.id AND bt.teacher_id = ?))';
      params.push(req.user.id, req.user.id, req.user.id);
    }
    sql += ' ORDER BY t.created_at DESC';
    const tasks = await query(sql, params);
    res.json({ tasks });
  } catch (err) {
    console.error('listTasks error:', err);
    res.status(500).json({ error: 'Failed to load tasks' });
  }
}

async function notifyTaskTargets({ student_id, batch_id, domain_id, title, deadline, actorName }) {
  let targets = [];
  if (student_id) {
    targets = [{ user_id: Number(student_id) }];
  } else if (batch_id) {
    targets = await query(
      "SELECT sp.user_id FROM student_profiles sp JOIN users u ON u.id = sp.user_id WHERE sp.batch_id = ? AND u.deleted_at IS NULL AND u.status IN ('approved','active','completed')",
      [Number(batch_id)]
    );
  } else if (domain_id) {
    targets = await query(
      "SELECT sp.user_id FROM student_profiles sp JOIN users u ON u.id = sp.user_id WHERE sp.domain_id = ? AND u.deleted_at IS NULL AND u.status IN ('approved','active','completed')",
      [Number(domain_id)]
    );
  }
  for (const st of targets) {
    await createNotification({
      userId: st.user_id,
      title: 'New Task Assigned',
      message: `${actorName} assigned "${title}".${deadline ? ` Deadline: ${deadline}` : ''}`,
      type: 'task',
    });
  }
  return targets.length;
}

async function createTask(req, res) {
  try {
    await assertTeacherPerm(req.user, 'can_manage_tasks');
    const { title, description, batch_id, domain_id, student_id, deadline, max_marks, assign_now } = req.body;
    const isAssignNow = assign_now !== false && assign_now !== 'false' && assign_now !== '0' && assign_now !== 0;

    if (!title?.trim()) {
      return res.status(400).json({ error: 'Task title is required' });
    }
    if (isAssignNow && !deadline) {
      return res.status(400).json({ error: 'Deadline is required when assigning a task immediately' });
    }
    if (isAssignNow && !batch_id && !domain_id && !student_id) {
      return res.status(400).json({ error: 'Select a batch, domain, or student to assign the task' });
    }

    if (req.user.role === 'teacher' && batch_id) {
      if (!(await teacherOwnsBatch(req.user.id, batch_id))) {
        return res.status(403).json({ error: 'You can only assign tasks to your assigned batches' });
      }
    }

    const file = req.file;
    const attachmentPath = file ? `/uploads/tasks/${file.filename}` : null;
    const attachmentName = file ? file.originalname : null;
    const formattedDeadline = deadline ? String(deadline).replace('T', ' ').slice(0, 19) : null;

    const result = await query(
      `INSERT INTO tasks (batch_id, domain_id, student_id, created_by, title, description, attachment_path, attachment_name, deadline, max_marks, is_assigned, assigned_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        batch_id ? Number(batch_id) : null,
        domain_id ? Number(domain_id) : null,
        student_id ? Number(student_id) : null,
        req.user.id,
        title.trim(),
        description || null,
        attachmentPath,
        attachmentName,
        formattedDeadline,
        Number(max_marks || 100),
        isAssignNow ? 1 : 0,
        isAssignNow ? new Date() : null,
      ]
    );

    if (isAssignNow) {
      await notifyTaskTargets({
        student_id,
        batch_id,
        domain_id,
        title: title.trim(),
        deadline: formattedDeadline,
        actorName: req.user.name,
      });
    }

    await logAudit({
      user: req.user,
      action: isAssignNow ? 'TASK_CREATED' : 'TASK_DRAFT_SAVED',
      entityType: 'task',
      entityId: result.insertId,
      details: { title: title.trim(), batch_id, domain_id, student_id, is_assigned: isAssignNow ? 1 : 0 },
      req,
    });

    res.status(201).json({
      id: result.insertId,
      is_assigned: isAssignNow ? 1 : 0,
      message: isAssignNow
        ? 'Task assigned to students successfully'
        : 'Task PDF saved as Draft (students cannot see it until you click Assign)',
    });
  } catch (err) {
    console.error('createTask error:', err);
    res.status(err.statusCode || 500).json({ error: err.message || 'Failed to save task' });
  }
}

async function assignTask(req, res) {
  try {
    await assertTeacherPerm(req.user, 'can_manage_tasks');
    const taskId = Number(req.params.taskId);
    const rows = await query('SELECT * FROM tasks WHERE id = ? AND deleted_at IS NULL', [taskId]);
    if (!rows.length) return res.status(404).json({ error: 'Task not found' });
    const existing = rows[0];

    const wantAssigned =
      req.body.is_assigned === undefined
        ? true
        : Boolean(req.body.is_assigned && req.body.is_assigned !== '0' && req.body.is_assigned !== 'false');

    if (!wantAssigned) {
      await query('UPDATE tasks SET is_assigned = 0, assigned_at = NULL WHERE id = ?', [taskId]);
      await logAudit({
        user: req.user,
        action: 'TASK_UNASSIGNED',
        entityType: 'task',
        entityId: taskId,
        details: { title: existing.title },
        req,
      });
      return res.json({ message: 'Task moved to Draft (hidden from students)', is_assigned: 0 });
    }

    let nextBatchId = existing.batch_id;
    let nextDomainId = existing.domain_id;
    let nextStudentId = existing.student_id;

    if (req.body.targetType === 'batch') {
      nextBatchId = req.body.batch_id ? Number(req.body.batch_id) : null;
      nextDomainId = null;
      nextStudentId = null;
    } else if (req.body.targetType === 'domain') {
      nextBatchId = null;
      nextDomainId = req.body.domain_id ? Number(req.body.domain_id) : null;
      nextStudentId = null;
    } else if (req.body.targetType === 'student') {
      nextBatchId = null;
      nextDomainId = null;
      nextStudentId = req.body.student_id ? Number(req.body.student_id) : null;
    } else {
      if (req.body.batch_id !== undefined) nextBatchId = req.body.batch_id ? Number(req.body.batch_id) : null;
      if (req.body.domain_id !== undefined) nextDomainId = req.body.domain_id ? Number(req.body.domain_id) : null;
      if (req.body.student_id !== undefined) nextStudentId = req.body.student_id ? Number(req.body.student_id) : null;
    }

    if (!nextBatchId && !nextDomainId && !nextStudentId) {
      return res.status(400).json({ error: 'Please select an internship batch, domain, or student to assign this task' });
    }
    if (req.user.role === 'teacher' && nextBatchId) {
      if (!(await teacherOwnsBatch(req.user.id, nextBatchId))) {
        return res.status(403).json({ error: 'You can only assign tasks to your assigned internships' });
      }
    }

    const formattedDeadline = req.body.deadline
      ? String(req.body.deadline).replace('T', ' ').slice(0, 19)
      : existing.deadline;
    if (!formattedDeadline) {
      return res.status(400).json({ error: 'Please set a deadline before assigning the task to students' });
    }

    await query(
      `UPDATE tasks
       SET batch_id = ?, domain_id = ?, student_id = ?, deadline = ?, is_assigned = 1, assigned_at = NOW()
       WHERE id = ?`,
      [nextBatchId, nextDomainId, nextStudentId, formattedDeadline, taskId]
    );

    const notified = await notifyTaskTargets({
      student_id: nextStudentId,
      batch_id: nextBatchId,
      domain_id: nextDomainId,
      title: existing.title,
      deadline: String(formattedDeadline).slice(0, 16),
      actorName: req.user.name,
    });

    await logAudit({
      user: req.user,
      action: 'TASK_ASSIGNED',
      entityType: 'task',
      entityId: taskId,
      details: { title: existing.title, batch_id: nextBatchId, domain_id: nextDomainId, student_id: nextStudentId, notified },
      req,
    });

    res.json({ message: `Task assigned to ${notified} student(s)!`, is_assigned: 1 });
  } catch (err) {
    console.error('assignTask error:', err);
    res.status(err.statusCode || 500).json({ error: err.message || 'Failed to assign task' });
  }
}

async function deleteTask(req, res) {
  try {
    const taskId = Number(req.params.taskId);
    const rows = await query('SELECT * FROM tasks WHERE id = ? AND deleted_at IS NULL', [taskId]);
    if (!rows.length) return res.status(404).json({ error: 'Task not found' });
    if (req.user.role === 'teacher' && rows[0].created_by !== req.user.id) {
      return res.status(403).json({ error: 'You can only delete your own tasks' });
    }
    await query('UPDATE tasks SET deleted_at = NOW() WHERE id = ?', [taskId]);
    await logAudit({
      user: req.user,
      action: 'TASK_MOVED_TO_RECYCLE_BIN',
      entityType: 'task',
      entityId: taskId,
      details: { title: rows[0].title },
      req,
    });
    res.json({ message: 'Task moved to Recycle Bin' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete task' });
  }
}

async function getTaskSubmissions(req, res) {
  try {
    const taskId = Number(req.params.taskId);
    const taskRows = await query('SELECT * FROM tasks WHERE id = ?', [taskId]);
    if (!taskRows.length) return res.status(404).json({ error: 'Task not found' });
    const task = taskRows[0];

    let whereTarget = '1=0';
    const params = [taskId];
    if (task.student_id) {
      whereTarget = 'u.id = ?';
      params.push(task.student_id);
    } else if (task.batch_id) {
      whereTarget = 'sp.batch_id = ?';
      params.push(task.batch_id);
    } else if (task.domain_id) {
      whereTarget = 'sp.domain_id = ?';
      params.push(task.domain_id);
    }

    const submissions = await query(
      `SELECT u.id AS student_id, u.name AS student_name, u.email AS student_email,
              ts.id AS submission_id, ts.submission_link, ts.file_path, ts.file_name, ts.screenshots_json,
              ts.notes, ts.status, ts.marks, ts.remark, ts.submitted_at, ts.reviewed_at
       FROM users u
       JOIN student_profiles sp ON sp.user_id = u.id
       LEFT JOIN task_submissions ts ON ts.task_id = ? AND ts.student_id = u.id
       WHERE u.role = 'student' AND u.status IN ('approved','active','completed') AND (${whereTarget})
       ORDER BY ts.submitted_at DESC, u.name ASC`,
      params
    );

    res.json({
      task,
      submissions: submissions.map((s) => ({
        ...s,
        screenshots: parseScreenshots(s.screenshots_json),
      })),
    });
  } catch (err) {
    console.error('getTaskSubmissions error:', err);
    res.status(500).json({ error: 'Failed to load submissions' });
  }
}

async function listPendingVerifications(req, res) {
  try {
    let sql = `
      SELECT ts.*, t.title AS task_title, t.max_marks, t.deadline,
             u.name AS student_name, u.email AS student_email,
             b.name AS batch_name, d.name AS domain_name
      FROM task_submissions ts
      JOIN tasks t ON t.id = ts.task_id
      JOIN users u ON u.id = ts.student_id
      LEFT JOIN student_profiles sp ON sp.user_id = u.id
      LEFT JOIN batches b ON b.id = COALESCE(t.batch_id, sp.batch_id)
      LEFT JOIN domains d ON d.id = COALESCE(t.domain_id, sp.domain_id)
      WHERE t.deleted_at IS NULL
    `;
    const params = [];
    if (req.user.role === 'teacher') {
      sql += ' AND (t.created_by = ? OR b.teacher_id = ? OR EXISTS (SELECT 1 FROM batch_teachers bt WHERE bt.batch_id = b.id AND bt.teacher_id = ?))';
      params.push(req.user.id, req.user.id, req.user.id);
    }
    sql += " ORDER BY FIELD(ts.status, 'Submitted', 'Reviewed'), ts.submitted_at DESC";
    const submissions = await query(sql, params);
    res.json({
      submissions: submissions.map((s) => ({
        ...s,
        screenshots: parseScreenshots(s.screenshots_json),
      })),
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load submissions queue' });
  }
}

async function inspectZipSubmission(req, res) {
  try {
    const submissionId = Number(req.params.submissionId);
    const rows = await query('SELECT file_path, file_name FROM task_submissions WHERE id = ?', [
      submissionId,
    ]);
    if (!rows.length || !rows[0].file_path) {
      return res.status(404).json({ error: 'Submission file not found' });
    }
    const rel = rows[0].file_path.replace(/^\/+/, '');
    const full = path.join(__dirname, '..', '..', rel);
    if (!fs.existsSync(full)) {
      return res.status(404).json({ error: 'File missing on disk' });
    }
    if (!full.toLowerCase().endsWith('.zip')) {
      return res.status(400).json({ error: 'Not a ZIP archive' });
    }
    const entries = readZipCentralDirectory(full);
    res.json({ fileName: rows[0].file_name, entries });
  } catch (err) {
    res.status(500).json({ error: 'Could not read ZIP archive contents' });
  }
}

async function reviewSubmission(req, res) {
  try {
    await assertTeacherPerm(req.user, 'can_manage_tasks');
    const submissionId = Number(req.params.submissionId);
    const { marks, remark } = req.body;

    const subs = await query(
      `SELECT ts.*, t.title AS task_title, t.max_marks, t.created_by, COALESCE(t.batch_id, sp.batch_id) AS eff_batch_id, b.teacher_id
       FROM task_submissions ts
       JOIN tasks t ON t.id = ts.task_id
       LEFT JOIN student_profiles sp ON sp.user_id = ts.student_id
       LEFT JOIN batches b ON b.id = COALESCE(t.batch_id, sp.batch_id)
       WHERE ts.id = ?`,
      [submissionId]
    );
    if (!subs.length) return res.status(404).json({ error: 'Submission not found' });
    const sub = subs[0];

    if (req.user.role === 'teacher' && sub.created_by !== req.user.id && !(sub.eff_batch_id && (await teacherOwnsBatch(req.user.id, sub.eff_batch_id)))) {
      return res.status(403).json({ error: 'Not authorized to verify this submission' });
    }

    const hasMarks = marks !== undefined && marks !== null && marks !== '';
    const numMarks = hasMarks ? Number(marks) : null;
    if (hasMarks && (Number.isNaN(numMarks) || numMarks < 0 || numMarks > sub.max_marks)) {
      return res.status(400).json({ error: `Marks must be between 0 and ${sub.max_marks}` });
    }

    await query(
      `UPDATE task_submissions
       SET marks = ?, remark = ?, status = 'Reviewed', reviewed_by = ?, reviewed_at = NOW()
       WHERE id = ?`,
      [numMarks, remark || 'Verified & Completed', req.user.id, submissionId]
    );

    await createNotification({
      userId: sub.student_id,
      title: 'Task Verified',
      message: `Your submission for "${sub.task_title}" was verified by ${req.user.name}.`,
      type: 'task',
    });

    await logAudit({
      user: req.user,
      action: 'SUBMISSION_VERIFIED',
      entityType: 'task_submission',
      entityId: submissionId,
      details: { marks: numMarks, student_id: sub.student_id },
      req,
    });

    res.json({ message: 'Submission verified and marks saved!' });
  } catch (err) {
    console.error('reviewSubmission error:', err);
    res.status(err.statusCode || 500).json({ error: err.message || 'Failed to verify submission' });
  }
}

// ==================== LIVE 10-MIN ATTENDANCE & TOGGLE ====================

async function listAttendanceSessions(req, res) {
  try {
    let sql = `
      SELECT s.*, b.name AS batch_name, d.name AS domain_name, u.name AS conductor_name,
             (s.is_active = 1 AND NOW() BETWEEN s.open_from AND s.open_to) AS is_currently_live,
             (SELECT COUNT(*) FROM student_profiles sp JOIN users su ON su.id = sp.user_id WHERE sp.batch_id = s.batch_id AND su.deleted_at IS NULL AND su.status IN ('approved','active','completed')) AS total_students,
             (SELECT COUNT(*) FROM attendance_records ar WHERE ar.session_id = s.id AND ar.status = 'Present') AS present_count,
             (SELECT COUNT(*) FROM attendance_records ar WHERE ar.session_id = s.id AND ar.status = 'Present' AND ar.mode = 'Online') AS online_count,
             (SELECT COUNT(*) FROM attendance_records ar WHERE ar.session_id = s.id AND ar.status = 'Present' AND COALESCE(ar.mode, 'Offline') != 'Online') AS offline_count
      FROM attendance_sessions s
      JOIN batches b ON b.id = s.batch_id
      LEFT JOIN domains d ON d.id = b.domain_id
      LEFT JOIN users u ON u.id = s.teacher_id
      WHERE b.deleted_at IS NULL
    `;
    const params = [];
    if (req.user.role === 'teacher') {
      sql += ' AND (b.teacher_id = ? OR EXISTS (SELECT 1 FROM batch_teachers bt WHERE bt.batch_id = b.id AND bt.teacher_id = ?) OR s.teacher_id = ?)';
      params.push(req.user.id, req.user.id, req.user.id);
    }
    sql += ' ORDER BY s.created_at DESC';
    const sessions = await query(sql, params);
    res.json({ sessions });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load attendance sessions' });
  }
}

async function startLiveAttendance(req, res) {
  try {
    await assertTeacherPerm(req.user, 'can_manage_attendance');
    const { batch_id, topic, duration_mins = 10, slot_label = 'Slot 1' } = req.body;
    if (!batch_id || !topic?.trim()) {
      return res.status(400).json({ error: 'Please select a batch and fill in what was taught today before starting attendance' });
    }

    const cleanSlot = String(slot_label || 'Slot 1').trim().slice(0, 40) || 'Slot 1';
    const batchRows = await query('SELECT id, name, teacher_id FROM batches WHERE id = ?', [Number(batch_id)]);
    if (!batchRows.length) return res.status(404).json({ error: 'Batch not found' });
    if (req.user.role === 'teacher' && !(await teacherOwnsBatch(req.user.id, batch_id))) {
      return res.status(403).json({ error: 'Batch is not assigned to you' });
    }

    const mins = Math.max(1, Math.min(180, Number(duration_mins) || 10));
    const cleanTopic = topic.trim();

    // Ensure at most ONE attendance session per (batch, CURDATE(), slot_label):
    // Supports Slot 1 & Slot 2 separately on the same day while re-opening the same slot cleanly if toggled OFF->ON.
    const todaySlotRows = await query(
      'SELECT id, topic FROM attendance_sessions WHERE batch_id = ? AND session_date = CURDATE() AND slot_label = ? ORDER BY id DESC LIMIT 1',
      [Number(batch_id), cleanSlot]
    );

    let sessionId;
    let reusedToday = false;
    if (todaySlotRows.length) {
      sessionId = todaySlotRows[0].id;
      reusedToday = true;
      await query(
        'UPDATE attendance_sessions SET is_active = 0 WHERE batch_id = ? AND is_active = 1 AND id != ?',
        [Number(batch_id), sessionId]
      );
      await query(
        `UPDATE attendance_sessions
         SET is_active = 1, open_from = NOW(), open_to = DATE_ADD(NOW(), INTERVAL ? MINUTE), topic = ?, teacher_id = ?
         WHERE id = ?`,
        [mins, cleanTopic || todaySlotRows[0].topic, req.user.id, sessionId]
      );
    } else {
      await query(
        'UPDATE attendance_sessions SET is_active = 0 WHERE batch_id = ? AND is_active = 1',
        [Number(batch_id)]
      );
      const resIns = await query(
        `INSERT INTO attendance_sessions (batch_id, teacher_id, session_date, open_from, open_to, topic, slot_label, is_active)
         VALUES (?, ?, CURDATE(), NOW(), DATE_ADD(NOW(), INTERVAL ? MINUTE), ?, ?, 1)`,
        [Number(batch_id), req.user.id, mins, cleanTopic, cleanSlot]
      );
      sessionId = resIns.insertId;
    }

    // Smart 1-Day = 1-Presenty notification: notify ONLY students who have NOT marked Present in ANY slot today
    const students = await query(
      `SELECT sp.user_id
       FROM student_profiles sp
       JOIN users u ON u.id = sp.user_id
       WHERE sp.batch_id = ? AND u.deleted_at IS NULL AND u.status IN ('approved','active','completed')
         AND NOT EXISTS (
           SELECT 1 FROM attendance_records ar
           JOIN attendance_sessions s2 ON s2.id = ar.session_id
           WHERE ar.student_id = sp.user_id
             AND s2.batch_id = ?
             AND s2.session_date = CURDATE()
             AND ar.status = 'Present'
         )`,
      [Number(batch_id), Number(batch_id)]
    );
    for (const st of students) {
      await createNotification({
        userId: st.user_id,
        title: reusedToday ? `${cleanSlot} Attendance Re-Opened` : `${cleanSlot} Attendance Open (${mins}m)`,
        message: `${req.user.name} opened ${cleanSlot} attendance for ${batchRows[0].name}: "${cleanTopic}". Choose Online or Offline within ${mins} minutes!`,
        type: 'attendance',
      });
    }

    await logAudit({
      user: req.user,
      action: reusedToday ? 'ATTENDANCE_REOPENED_TODAY' : 'ATTENDANCE_STARTED_LIVE',
      entityType: 'attendance_session',
      entityId: sessionId,
      details: { batch_id, slot_label: cleanSlot, topic: cleanTopic, mins, reusedToday },
      req,
    });

    res.status(reusedToday ? 200 : 201).json({
      id: sessionId,
      slot_label: cleanSlot,
      reusedToday,
      message: reusedToday
        ? `${cleanSlot} window re-opened for ${mins} minutes! Only students not yet Present today will receive the popup.`
        : `${cleanSlot} live attendance started for ${mins} minutes! Pending students will receive the Online/Offline popup.`,
    });
  } catch (err) {
    console.error('startLiveAttendance error:', err);
    res.status(err.statusCode || 500).json({ error: err.message || 'Failed to start attendance' });
  }
}

async function toggleAttendanceSession(req, res) {
  try {
    await assertTeacherPerm(req.user, 'can_manage_attendance');
    const sessionId = Number(req.params.sessionId);
    const { is_active, duration_mins = 10 } = req.body;

    const rows = await query(
      `SELECT s.*, b.teacher_id AS batch_teacher_id FROM attendance_sessions s
       JOIN batches b ON b.id = s.batch_id WHERE s.id = ?`,
      [sessionId]
    );
    if (!rows.length) return res.status(404).json({ error: 'Session not found' });
    if (req.user.role === 'teacher' && rows[0].teacher_id !== req.user.id && !(await teacherOwnsBatch(req.user.id, rows[0].batch_id))) {
      return res.status(403).json({ error: 'Not authorized' });
    }

    const nextActive = is_active ? 1 : 0;
    if (nextActive === 1) {
      const mins = Math.max(1, Math.min(180, Number(duration_mins) || 10));
      await query(
        'UPDATE attendance_sessions SET is_active = 0 WHERE batch_id = ? AND is_active = 1 AND id != ?',
        [rows[0].batch_id, sessionId]
      );
      await query(
        `UPDATE attendance_sessions
         SET is_active = 1, open_from = NOW(), open_to = DATE_ADD(NOW(), INTERVAL ? MINUTE)
         WHERE id = ?`,
        [mins, sessionId]
      );
      const pendingStudents = await query(
        `SELECT sp.user_id
         FROM student_profiles sp
         JOIN users u ON u.id = sp.user_id
         WHERE sp.batch_id = ? AND u.deleted_at IS NULL AND u.status IN ('approved','active','completed')
           AND NOT EXISTS (
             SELECT 1 FROM attendance_records ar
             JOIN attendance_sessions s2 ON s2.id = ar.session_id
             WHERE ar.student_id = sp.user_id
               AND s2.batch_id = ?
               AND s2.session_date = ?
               AND ar.status = 'Present'
           )`,
        [rows[0].batch_id, rows[0].batch_id, rows[0].session_date]
      );
      for (const st of pendingStudents) {
        await createNotification({
          userId: st.user_id,
          title: `${rows[0].slot_label || 'Live'} Attendance Re-Opened`,
          message: `${req.user.name} re-opened ${rows[0].slot_label || ''} attendance for "${rows[0].topic}". Mark Online or Offline within ${mins} minutes!`,
          type: 'attendance',
        });
      }
    } else {
      await query('UPDATE attendance_sessions SET is_active = 0, open_to = NOW() WHERE id = ?', [sessionId]);
    }

    await logAudit({
      user: req.user,
      action: nextActive ? 'ATTENDANCE_TOGGLED_ON' : 'ATTENDANCE_TOGGLED_OFF',
      entityType: 'attendance_session',
      entityId: sessionId,
      req,
    });

    res.json({
      message: nextActive ? 'Attendance turned ON for 10 minutes' : 'Attendance turned OFF',
      is_active: nextActive,
    });
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message || 'Failed to toggle attendance' });
  }
}

async function getSessionRoster(req, res) {
  try {
    const sessionId = Number(req.params.sessionId);
    const sessions = await query(
      `SELECT s.*, b.name AS batch_name, b.teacher_id AS batch_teacher_id
       FROM attendance_sessions s
       JOIN batches b ON b.id = s.batch_id
       WHERE s.id = ?`,
      [sessionId]
    );
    if (!sessions.length) return res.status(404).json({ error: 'Session not found' });
    const sess = sessions[0];
    if (req.user.role === 'teacher' && sess.teacher_id !== req.user.id && !(await teacherOwnsBatch(req.user.id, sess.batch_id))) {
      return res.status(403).json({ error: 'Not authorized' });
    }

    const roster = await query(
      `SELECT u.id AS student_id, u.name, u.email, u.mobile,
              (
                SELECT COALESCE(NULLIF(TRIM(s2.slot_label), ''), 'Slot 1')
                FROM attendance_records ar2
                JOIN attendance_sessions s2 ON s2.id = ar2.session_id
                WHERE ar2.student_id = u.id AND s2.batch_id = s.batch_id AND s2.session_date = s.session_date AND s2.id != s.id AND ar2.status = 'Present'
                LIMIT 1
              ) AS other_slot_label,
              COALESCE(
                ar.status,
                IF(EXISTS (
                  SELECT 1 FROM attendance_records ar2
                  JOIN attendance_sessions s2 ON s2.id = ar2.session_id
                  WHERE ar2.student_id = u.id AND s2.batch_id = s.batch_id AND s2.session_date = s.session_date AND s2.id != s.id AND ar2.status = 'Present'
                ),
                  'OtherSlot',
                  IF(s.is_active = 1 AND NOW() BETWEEN s.open_from AND s.open_to,
                    'Waiting',
                    IF(s.session_date >= CURDATE() AND (SELECT COUNT(DISTINCT COALESCE(NULLIF(TRIM(s2.slot_label), ''), 'Slot 1')) FROM attendance_sessions s2 WHERE s2.batch_id = s.batch_id AND s2.session_date = s.session_date) < 2,
                      'Pending',
                      'Absent'
                    )
                  )
                )
              ) AS status,
              ar.mode AS attendance_mode, ar.reason AS absence_reason, ar.marked_at
       FROM users u
       JOIN attendance_sessions s ON s.id = ?
       JOIN student_profiles sp ON sp.user_id = u.id
       LEFT JOIN attendance_records ar ON ar.session_id = s.id AND ar.student_id = u.id
       WHERE sp.batch_id = ? AND u.deleted_at IS NULL AND u.status IN ('approved','active','completed')
       ORDER BY u.name ASC`,
      [sessionId, sess.batch_id]
    );

    res.json({ session: sess, roster });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load session roster' });
  }
}

async function overrideAttendance(req, res) {
  try {
    await assertTeacherPerm(req.user, 'can_manage_attendance');
    const sessionId = Number(req.params.sessionId);
    const { student_id, status, mode, reason } = req.body;
    const cleanMode = mode === 'Online' ? 'Online' : 'Offline';
    const cleanReason = status === 'Present' ? null : reason !== undefined ? String(reason || '').trim().slice(0, 500) || null : undefined;
    if (!['Present', 'Absent', 'Leave'].includes(status)) {
      return res.status(400).json({ error: 'Status must be Present, Absent, or Leave' });
    }

    const sessions = await query(
      `SELECT s.id, s.batch_id, s.teacher_id, b.teacher_id AS batch_teacher_id
       FROM attendance_sessions s
       JOIN batches b ON b.id = s.batch_id
       WHERE s.id = ?`,
      [sessionId]
    );
    if (!sessions.length) return res.status(404).json({ error: 'Session not found' });
    if (req.user.role === 'teacher' && sessions[0].teacher_id !== req.user.id && !(await teacherOwnsBatch(req.user.id, sessions[0].batch_id))) {
      return res.status(403).json({ error: 'Not authorized' });
    }

    if (cleanReason === undefined) {
      await query(
        `INSERT INTO attendance_records (session_id, student_id, status, mode, marked_by, marked_at)
         VALUES (?, ?, ?, ?, ?, NOW())
         ON DUPLICATE KEY UPDATE status = VALUES(status), mode = VALUES(mode), marked_by = VALUES(marked_by), marked_at = NOW()`,
        [sessionId, Number(student_id), status, cleanMode, req.user.id]
      );
    } else {
      await query(
        `INSERT INTO attendance_records (session_id, student_id, status, mode, reason, marked_by, marked_at)
         VALUES (?, ?, ?, ?, ?, ?, NOW())
         ON DUPLICATE KEY UPDATE status = VALUES(status), mode = VALUES(mode), reason = VALUES(reason), marked_by = VALUES(marked_by), marked_at = NOW()`,
        [sessionId, Number(student_id), status, cleanMode, cleanReason, req.user.id]
      );
    }

    await logAudit({
      user: req.user,
      action: 'ATTENDANCE_OVERRIDDEN',
      entityType: 'attendance_session',
      entityId: sessionId,
      details: { student_id, status },
      req,
    });

    res.json({ message: `Attendance updated to ${status}` });
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message || 'Failed to update attendance' });
  }
}

async function getBatchLiveState(req, res) {
  try {
    const batchId = Number(req.params.batchId);
    const requestedSessionId = req.query.session_id ? Number(req.query.session_id) : null;
    const requestedDate = req.query.date ? String(req.query.date).slice(0, 10) : null;
    const requestedScope = req.query.scope ? String(req.query.scope).toLowerCase() : null;

    const batches = await query(
      `SELECT b.*, d.name AS domain_name, u.name AS teacher_name
       FROM batches b
       LEFT JOIN domains d ON d.id = b.domain_id
       LEFT JOIN users u ON u.id = b.teacher_id
       WHERE b.id = ? AND b.deleted_at IS NULL`,
      [batchId]
    );
    if (!batches.length) return res.status(404).json({ error: 'Internship not found' });
    const batch = batches[0];

    if (req.user.role === 'teacher' && !(await teacherOwnsBatch(req.user.id, batchId))) {
      return res.status(403).json({ error: 'Not authorized for this internship' });
    }

    const recentSessions = await query(
      `SELECT s.*, DATE_FORMAT(s.session_date, '%Y-%m-%d') AS session_date_str,
              (s.is_active = 1 AND NOW() BETWEEN s.open_from AND s.open_to) AS is_currently_live,
              (SELECT COUNT(*) FROM attendance_records ar WHERE ar.session_id = s.id AND ar.status = 'Present') AS present_count,
              (SELECT COUNT(*) FROM attendance_records ar WHERE ar.session_id = s.id AND ar.status = 'Present' AND ar.mode = 'Online') AS online_count,
              (SELECT COUNT(*) FROM attendance_records ar WHERE ar.session_id = s.id AND ar.status = 'Present' AND COALESCE(ar.mode, 'Offline') != 'Online') AS offline_count,
              (SELECT COUNT(*) FROM attendance_records ar WHERE ar.session_id = s.id AND ar.reason IS NOT NULL AND TRIM(ar.reason) != '') AS reason_count
       FROM attendance_sessions s
       WHERE s.batch_id = ?
       ORDER BY s.session_date DESC, s.created_at DESC
       LIMIT 120`,
      [batchId]
    );

    const todayRows = await query(
      "SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS today_str, DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 1 DAY), '%Y-%m-%d') AS yesterday_str"
    );
    const todayStr = todayRows[0]?.today_str || new Date().toISOString().slice(0, 10);
    const yesterdayStr = todayRows[0]?.yesterday_str || todayStr;

    const activeSession = recentSessions.find((s) => Boolean(s.is_currently_live)) || null;
    const latestSession = activeSession || recentSessions[0] || null;

    let trackSession = latestSession;
    let trackDate = trackSession?.session_date_str || todayStr;
    if (requestedSessionId) {
      trackSession = recentSessions.find((s) => s.id === requestedSessionId) || latestSession;
      trackDate = trackSession?.session_date_str || requestedDate || todayStr;
    } else if (requestedDate) {
      trackDate = requestedDate;
      trackSession =
        recentSessions.find((s) => s.session_date_str === requestedDate && Boolean(s.is_currently_live)) ||
        recentSessions.find((s) => s.session_date_str === requestedDate) ||
        null;
    }

    // If user clicked a specific Slot chip (session_id sent & scope !== 'day'), scope roster to that slot
    const viewScope = requestedScope === 'day' ? 'day' : requestedSessionId ? 'slot' : 'day';
    const daySessions = recentSessions.filter((s) => s.session_date_str === trackDate);
    const daySessionIds = daySessions.map((s) => s.id);
    const isTrackLive = Boolean(trackSession?.is_currently_live);
    const isPastDate = trackDate < todayStr;
    const hasSecondSlotOnDay =
      daySessions.some((s) => String(s.slot_label || '').toLowerCase().includes('2')) ||
      daySessions.length >= 2;

    const baseStudents = await query(
      `SELECT u.id AS student_id, u.name, u.email, u.mobile, sp.college
       FROM users u
       JOIN student_profiles sp ON sp.user_id = u.id
       WHERE sp.batch_id = ? AND u.role = 'student' AND u.deleted_at IS NULL AND u.status IN ('approved','active','completed')
       ORDER BY u.name ASC`,
      [batchId]
    );

    const dayRecordMap = new Map();
    const otherSlotPresentMap = new Map();
    if (daySessionIds.length) {
      const ph = daySessionIds.map(() => '?').join(',');
      const recRows = await query(
        `SELECT ar.student_id, ar.session_id, ar.status AS record_status, ar.mode AS attendance_mode,
                ar.reason AS absence_reason, ar.marked_at, s.slot_label
         FROM attendance_records ar
         JOIN attendance_sessions s ON s.id = ar.session_id
         WHERE ar.session_id IN (${ph})`,
        daySessionIds
      );
      for (const r of recRows) {
        if (viewScope === 'slot' && trackSession) {
          if (r.session_id === trackSession.id) {
            dayRecordMap.set(r.student_id, r);
          } else if (r.record_status === 'Present') {
            otherSlotPresentMap.set(r.student_id, r.slot_label || 'Other Slot');
          }
          continue;
        }
        const prev = dayRecordMap.get(r.student_id);
        if (!prev) {
          dayRecordMap.set(r.student_id, r);
          continue;
        }
        // Present takes priority across slots; if both exist, prefer trackSession; keep any reason
        const rIsPresent = r.record_status === 'Present';
        const prevIsPresent = prev.record_status === 'Present';
        const mergedReason = r.absence_reason || prev.absence_reason || null;
        if (rIsPresent && (!prevIsPresent || r.session_id === trackSession?.id)) {
          dayRecordMap.set(r.student_id, { ...r, absence_reason: mergedReason });
        } else if (!prevIsPresent && r.record_status === 'Leave') {
          dayRecordMap.set(r.student_id, { ...r, absence_reason: mergedReason });
        } else if (mergedReason && !prev.absence_reason) {
          dayRecordMap.set(r.student_id, { ...prev, absence_reason: mergedReason });
        }
      }
    }

    const enrichedStudents = baseStudents.map((st) => {
      const rec = dayRecordMap.get(st.student_id);
      const otherSlotLabel = viewScope === 'slot' ? otherSlotPresentMap.get(st.student_id) || null : null;
      const fallbackStatus = otherSlotLabel
        ? 'OtherSlot'
        : isTrackLive
        ? 'Waiting'
        : trackSession
        ? !isPastDate && !hasSecondSlotOnDay
          ? 'Pending'
          : 'Absent'
        : 'Not Marked';
      return {
        ...st,
        record_status: rec?.record_status || null,
        attendance_mode: rec?.attendance_mode || null,
        attended_slot: rec?.record_status === 'Present' ? rec.slot_label || 'Slot 1' : null,
        other_slot_label: otherSlotLabel,
        absence_reason: rec?.absence_reason || null,
        marked_at: rec?.marked_at || null,
        attendance_status: rec?.record_status || fallbackStatus,
      };
    });

    const counts = {
      total: enrichedStudents.length,
      present: enrichedStudents.filter((st) => st.attendance_status === 'Present').length,
      slot1Present: enrichedStudents.filter((st) => st.attendance_status === 'Present' && st.attended_slot === 'Slot 1').length,
      slot2Present: enrichedStudents.filter((st) => st.attendance_status === 'Present' && st.attended_slot === 'Slot 2').length,
      otherSlotCount: enrichedStudents.filter((st) => st.attendance_status === 'OtherSlot').length,
      online: enrichedStudents.filter((st) => st.attendance_status === 'Present' && st.attendance_mode === 'Online').length,
      offline: enrichedStudents.filter((st) => st.attendance_status === 'Present' && st.attendance_mode !== 'Online').length,
      leave: enrichedStudents.filter((st) => st.attendance_status === 'Leave').length,
      absent: enrichedStudents.filter((st) => st.attendance_status === 'Absent').length,
      pending: enrichedStudents.filter(
        (st) => st.attendance_status !== 'Present' && st.attendance_status !== 'Leave' && st.attendance_status !== 'OtherSlot'
      ).length,
      withReason: enrichedStudents.filter((st) => Boolean(st.absence_reason && st.absence_reason.trim())).length,
    };

    res.json({
      batch,
      activeSession,
      latestSession,
      trackSession,
      trackDate,
      viewScope,
      todayStr,
      yesterdayStr,
      daySessions,
      recentSessions,
      counts,
      students: enrichedStudents,
    });
  } catch (err) {
    console.error('getBatchLiveState error:', err);
    res.status(500).json({ error: 'Failed to load internship attendance state' });
  }
}

module.exports = {
  listOpsContext,
  listTasks,
  createTask,
  assignTask,
  deleteTask,
  getTaskSubmissions,
  listPendingVerifications,
  inspectZipSubmission,
  reviewSubmission,
  listAttendanceSessions,
  startLiveAttendance,
  toggleAttendanceSession,
  getSessionRoster,
  overrideAttendance,
  getBatchLiveState,
};

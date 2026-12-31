const { query } = require('../config/db');
const { logAudit, createNotification } = require('../utils/audit');
const { buildUserPayload } = require('./authController');

async function getStudentDashboard(req, res) {
  try {
    const studentId = req.user.id;
    const user = await buildUserPayload(studentId);
    const prof = user?.profile || {};

    // Attendance summary
    let attendanceSummary = { totalSessions: 0, presentCount: 0, leaveCount: 0, absentCount: 0, percentage: 0 };
    let openSessions = [];

    if (prof.batch_id) {
      const sessions = await query(
        `SELECT s.*, DATE_FORMAT(s.session_date, '%Y-%m-%d') AS session_date_str,
                u.name AS teacher_name, ar.status AS my_status, ar.mode AS attendance_mode, ar.marked_at,
                TIMESTAMPDIFF(SECOND, NOW(), s.open_to) AS seconds_remaining
         FROM attendance_sessions s
         LEFT JOIN users u ON u.id = s.teacher_id
         LEFT JOIN attendance_records ar ON ar.session_id = s.id AND ar.student_id = ?
         WHERE s.batch_id = ?
         ORDER BY s.session_date DESC, s.open_from DESC`,
        [studentId, prof.batch_id]
      );

      const now = new Date();
      const byDate = new Map();
      for (const s of sessions) {
        const dKey = s.session_date_str || String(s.session_date).slice(0, 10);
        if (!byDate.has(dKey)) byDate.set(dKey, []);
        byDate.get(dKey).push(s);
      }

      let present = 0;
      let leave = 0;
      let absent = 0;

      for (const dayList of byDate.values()) {
        const presentRec = dayList.find((x) => x.my_status === 'Present');
        const leaveRec = dayList.find((x) => x.my_status === 'Leave');
        const openRec = dayList.find((x) => {
          const from = new Date(x.open_from.replace(' ', 'T'));
          const to = new Date(x.open_to.replace(' ', 'T'));
          return Boolean(x.is_active) && now >= from && now <= to;
        });

        if (openRec) {
          openSessions.push({
            ...openRec,
            already_marked: Boolean(presentRec),
            attendance_mode: presentRec?.attendance_mode || openRec.attendance_mode,
            attended_slot: presentRec?.slot_label || openRec.slot_label,
            seconds_remaining: Math.max(0, Number(openRec.seconds_remaining || 0)),
          });
        }

        if (presentRec) present += 1;
        else if (leaveRec) leave += 1;
        else if (!openRec) absent += 1;
      }

      const countedTotal = present + leave + absent;
      const pct = countedTotal > 0 ? Math.round((present / countedTotal) * 100) : 0;
      attendanceSummary = {
        totalSessions: countedTotal,
        presentCount: present,
        leaveCount: leave,
        absentCount: absent,
        percentage: pct,
      };
    }

    // Tasks summary
    const tasks = await getStudentTasksQuery(studentId, prof.batch_id, prof.domain_id);
    const pendingTasks = tasks.filter((t) => t.computed_status === 'Pending').length;
    const submittedTasks = tasks.filter((t) => t.computed_status === 'Submitted').length;
    const reviewedTasks = tasks.filter((t) => t.computed_status === 'Reviewed').length;

    // Letters (only explicitly assigned to student)
    const letters = await query(
      'SELECT id, type, ref_no, generated_at, download_count FROM letters WHERE student_id = ? AND assigned_to_student = 1 AND deleted_at IS NULL ORDER BY generated_at DESC',
      [studentId]
    );

    // Demos
    const demos = await query(
      `SELECT d.*, u.name AS mentor_name
       FROM demos d
       LEFT JOIN users u ON u.id = d.teacher_id
       WHERE d.student_id = ?
       ORDER BY d.scheduled_at DESC`,
      [studentId]
    );

    // Announcements relevant to student
    const announcements = await query(
      `SELECT a.*, u.name AS author_name
       FROM announcements a
       LEFT JOIN users u ON u.id = a.created_by
       WHERE a.deleted_at IS NULL AND a.target_role IN ('all', 'student')
         AND (a.internship_type IS NULL OR a.internship_type = 'all' OR a.internship_type = ?)
         AND (a.batch_id IS NULL OR a.batch_id = ?)
         AND (a.domain_id IS NULL OR a.domain_id = ?)
       ORDER BY a.created_at DESC LIMIT 8`,
      [prof.internship_type || '', prof.batch_id || -1, prof.domain_id || -1]
    );

    res.json({
      user,
      attendanceSummary,
      openSessions,
      taskStats: {
        total: tasks.length,
        pending: pendingTasks,
        submitted: submittedTasks,
        reviewed: reviewedTasks,
      },
      recentTasks: tasks.slice(0, 5),
      letters,
      demos,
      announcements,
    });
  } catch (err) {
    console.error('getStudentDashboard error:', err);
    res.status(500).json({ error: 'Failed to load student dashboard' });
  }
}

async function getStudentTasksQuery(studentId, batchId, domainId) {
  const rows = await query(
    `SELECT t.*,
            b.name AS batch_name,
            d.name AS domain_name,
            u.name AS mentor_name,
            ts.id AS submission_id,
            ts.submission_link,
            ts.file_path AS submission_file_path,
            ts.file_name AS submission_file_name,
            ts.screenshots_json,
            ts.notes AS submission_notes,
            ts.status AS submission_status,
            ts.marks,
            ts.remark,
            ts.submitted_at,
            ts.reviewed_at
     FROM tasks t
     LEFT JOIN batches b ON b.id = t.batch_id
     LEFT JOIN domains d ON d.id = t.domain_id
     LEFT JOIN users u ON u.id = t.created_by
     LEFT JOIN task_submissions ts ON ts.task_id = t.id AND ts.student_id = ?
     WHERE t.deleted_at IS NULL AND (t.student_id = ? OR t.batch_id = ? OR (t.batch_id IS NULL AND t.student_id IS NULL AND t.domain_id = ?))
     ORDER BY t.deadline ASC`,
    [studentId, studentId, batchId || -1, domainId || -1]
  );

  return rows.map((r) => {
    let screenshots = [];
    if (r.screenshots_json) {
      try {
        screenshots = JSON.parse(r.screenshots_json);
      } catch {
        screenshots = [];
      }
    }
    return {
      ...r,
      screenshots,
      computed_status: r.submission_status || 'Pending',
    };
  });
}

async function getStudentTasks(req, res) {
  try {
    const profRows = await query('SELECT batch_id, domain_id FROM student_profiles WHERE user_id = ?', [
      req.user.id,
    ]);
    const prof = profRows[0] || {};
    const tasks = await getStudentTasksQuery(req.user.id, prof.batch_id, prof.domain_id);
    res.json({ tasks });
  } catch (err) {
    console.error('getStudentTasks error:', err);
    res.status(500).json({ error: 'Failed to fetch tasks' });
  }
}

async function submitTask(req, res) {
  try {
    const taskId = Number(req.params.taskId);
    const { submission_link, notes } = req.body;
    const files = req.files || {};
    const mainFile = files.file?.[0] || req.file || null;
    const shotFiles = files.screenshots || [];

    if (!submission_link && !mainFile && shotFiles.length === 0) {
      return res.status(400).json({ error: 'Please upload screenshots, a PDF/ZIP/Doc file, or provide a project link' });
    }

    const profRows = await query('SELECT batch_id, domain_id FROM student_profiles WHERE user_id = ?', [
      req.user.id,
    ]);
    const prof = profRows[0] || {};
    const tasks = await query(
      `SELECT * FROM tasks WHERE id = ? AND (student_id = ? OR batch_id = ? OR (batch_id IS NULL AND student_id IS NULL AND domain_id = ?))`,
      [taskId, req.user.id, prof.batch_id || -1, prof.domain_id || -1]
    );
    if (!tasks.length) {
      return res.status(404).json({ error: 'Task not found for your batch/domain' });
    }
    const task = tasks[0];

    const filePath = mainFile ? `/uploads/submissions/${mainFile.filename}` : null;
    const fileName = mainFile ? mainFile.originalname : null;
    const screenshots = shotFiles.map((f) => ({
      path: `/uploads/submissions/${f.filename}`,
      name: f.originalname,
    }));
    const screenshotsJson = screenshots.length ? JSON.stringify(screenshots) : null;

    const existing = await query(
      'SELECT id, status FROM task_submissions WHERE task_id = ? AND student_id = ?',
      [taskId, req.user.id]
    );

    if (existing.length) {
      await query(
        `UPDATE task_submissions
         SET submission_link = COALESCE(?, submission_link),
             file_path = COALESCE(?, file_path),
             file_name = COALESCE(?, file_name),
             screenshots_json = COALESCE(?, screenshots_json),
             notes = ?,
             status = 'Submitted',
             submitted_at = NOW()
         WHERE id = ?`,
        [submission_link || null, filePath, fileName, screenshotsJson, notes || null, existing[0].id]
      );
    } else {
      await query(
        `INSERT INTO task_submissions (task_id, student_id, submission_link, file_path, file_name, screenshots_json, notes, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'Submitted')`,
        [taskId, req.user.id, submission_link || null, filePath, fileName, screenshotsJson, notes || null]
      );
    }

    await createNotification({
      userId: task.created_by,
      title: 'New Task Submission',
      message: `${req.user.name} submitted work for "${task.title}".`,
      type: 'task',
    });

    await logAudit({
      user: req.user,
      action: 'TASK_SUBMITTED',
      entityType: 'task',
      entityId: taskId,
      details: { title: task.title },
      req,
    });

    res.json({ message: 'Work submitted successfully!' });
  } catch (err) {
    console.error('submitTask error:', err);
    res.status(500).json({ error: 'Failed to submit task' });
  }
}

async function getStudentAttendance(req, res) {
  try {
    const profRows = await query('SELECT batch_id FROM student_profiles WHERE user_id = ?', [req.user.id]);
    const batchId = profRows[0]?.batch_id;
    if (!batchId) {
      return res.json({ sessions: [], openSessions: [], summary: { totalSessions: 0, presentCount: 0, leaveCount: 0, absentCount: 0, percentage: 0 } });
    }

    const sessions = await query(
      `SELECT s.*, DATE_FORMAT(s.session_date, '%Y-%m-%d') AS session_date_str,
              u.name AS teacher_name, ar.status AS record_status, ar.mode AS attendance_mode, ar.reason AS absence_reason, ar.marked_at,
              TIMESTAMPDIFF(SECOND, NOW(), s.open_to) AS seconds_remaining
       FROM attendance_sessions s
       LEFT JOIN users u ON u.id = s.teacher_id
       LEFT JOIN attendance_records ar ON ar.session_id = s.id AND ar.student_id = ?
       WHERE s.batch_id = ?
       ORDER BY s.session_date DESC, s.open_from DESC`,
      [req.user.id, batchId]
    );

    const now = new Date();
    const byDate = new Map();
    for (const s of sessions) {
      const dKey = s.session_date_str || String(s.session_date).slice(0, 10);
      if (!byDate.has(dKey)) byDate.set(dKey, []);
      byDate.get(dKey).push(s);
    }

    let present = 0;
    let leave = 0;
    let absent = 0;
    const openSessions = [];
    const consolidatedDays = [];

    for (const dayList of byDate.values()) {
      const presentRec = dayList.find((x) => x.record_status === 'Present');
      const leaveRec = dayList.find((x) => x.record_status === 'Leave');
      const openRec = dayList.find((x) => {
        const from = new Date(x.open_from.replace(' ', 'T'));
        const to = new Date(x.open_to.replace(' ', 'T'));
        return Boolean(x.is_active) && now >= from && now <= to;
      });
      const reasonRec = dayList.find((x) => x.absence_reason && String(x.absence_reason).trim());

      if (openRec) {
        openSessions.push({
          ...openRec,
          already_marked: Boolean(presentRec),
          attendance_mode: presentRec?.attendance_mode || openRec.attendance_mode,
          attended_slot: presentRec?.slot_label || openRec.slot_label,
          seconds_remaining: Math.max(0, Number(openRec.seconds_remaining || 0)),
        });
      }

      const rep = presentRec || openRec || leaveRec || dayList[0];
      let effectiveStatus;
      if (presentRec) {
        effectiveStatus = 'Present';
        present += 1;
      } else if (leaveRec) {
        effectiveStatus = 'Leave';
        leave += 1;
      } else if (openRec) {
        effectiveStatus = 'Open';
      } else {
        effectiveStatus = 'Absent';
        absent += 1;
      }

      consolidatedDays.push({
        ...rep,
        session_date: rep.session_date_str || rep.session_date,
        is_open: Boolean(openRec),
        effective_status: effectiveStatus,
        absence_reason: reasonRec?.absence_reason || rep.absence_reason || null,
        slots_summary: dayList.map((d) => d.slot_label || 'Slot 1').join(' / '),
      });
    }

    const total = present + leave + absent;
    const percentage = total > 0 ? Math.round((present / total) * 100) : 0;

    res.json({
      sessions: consolidatedDays,
      openSessions,
      summary: {
        totalSessions: total,
        presentCount: present,
        leaveCount: leave,
        absentCount: absent,
        percentage,
      },
    });
  } catch (err) {
    console.error('getStudentAttendance error:', err);
    res.status(500).json({ error: 'Failed to load attendance' });
  }
}

async function markStudentAttendance(req, res) {
  try {
    const sessionId = Number(req.params.sessionId);
    const mode = req.body?.mode === 'Online' ? 'Online' : 'Offline';
    const profRows = await query('SELECT batch_id FROM student_profiles WHERE user_id = ?', [req.user.id]);
    const batchId = profRows[0]?.batch_id;

    const sessions = await query('SELECT * FROM attendance_sessions WHERE id = ? AND batch_id = ?', [
      sessionId,
      batchId || -1,
    ]);
    if (!sessions.length) {
      return res.status(404).json({ error: 'Attendance session not found for your batch' });
    }
    const sess = sessions[0];
    const now = new Date();
    const from = new Date(sess.open_from.replace(' ', 'T'));
    const to = new Date(sess.open_to.replace(' ', 'T'));

    if (!sess.is_active || now < from || now > to) {
      return res.status(400).json({ error: 'Attendance window is currently closed for this session' });
    }

    // 1-Day = 1-Presenty Rule across slots: prevent duplicate marking if student already marked Present in another slot today
    const alreadySameDay = await query(
      `SELECT s2.id, s2.slot_label
       FROM attendance_records ar2
       JOIN attendance_sessions s2 ON s2.id = ar2.session_id
       WHERE ar2.student_id = ?
         AND s2.batch_id = ?
         AND s2.session_date = ?
         AND ar2.status = 'Present'
       LIMIT 1`,
      [req.user.id, batchId, sess.session_date]
    );
    if (alreadySameDay.length) {
      return res.status(400).json({
        error: `You have already marked Present today (${alreadySameDay[0].slot_label || 'Earlier Slot'}). Only 1 check-in per day is needed.`,
      });
    }

    await query(
      `INSERT INTO attendance_records (session_id, student_id, status, mode, reason, marked_by, marked_at)
       VALUES (?, ?, 'Present', ?, NULL, ?, NOW())
       ON DUPLICATE KEY UPDATE status = 'Present', mode = VALUES(mode), reason = NULL, marked_by = VALUES(marked_by), marked_at = NOW()`,
      [sessionId, req.user.id, mode, req.user.id]
    );

    await logAudit({
      user: req.user,
      action: 'ATTENDANCE_MARKED_SELF',
      entityType: 'attendance_session',
      entityId: sessionId,
      details: { date: sess.session_date, slot_label: sess.slot_label, mode },
      req,
    });

    res.json({ message: `${sess.slot_label || 'Attendance'} marked Present (${mode})!`, mode, slot_label: sess.slot_label });
  } catch (err) {
    console.error('markStudentAttendance error:', err);
    res.status(500).json({ error: 'Failed to mark attendance' });
  }
}

async function getStudentLetters(req, res) {
  try {
    const letters = await query(
      `SELECT l.*, u.name AS generated_by_name
       FROM letters l
       LEFT JOIN users u ON u.id = l.generated_by
       WHERE l.student_id = ? AND l.assigned_to_student = 1 AND l.deleted_at IS NULL
       ORDER BY l.generated_at DESC`,
      [req.user.id]
    );
    res.json({ letters });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load letters' });
  }
}

async function getStudentDemos(req, res) {
  try {
    const demos = await query(
      `SELECT d.*, u.name AS mentor_name, b.name AS batch_name
       FROM demos d
       LEFT JOIN users u ON u.id = d.teacher_id
       LEFT JOIN batches b ON b.id = d.batch_id
       WHERE d.student_id = ?
       ORDER BY d.scheduled_at DESC`,
      [req.user.id]
    );
    res.json({ demos });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load demos' });
  }
}

async function getLiveOpenAttendance(req, res) {
  try {
    const profRows = await query('SELECT batch_id FROM student_profiles WHERE user_id = ?', [req.user.id]);
    const batchId = profRows[0]?.batch_id;
    if (!batchId) return res.json({ activeSession: null });

    const rows = await query(
      `SELECT s.*, u.name AS teacher_name, b.name AS batch_name,
              ar.status AS my_status,
              TIMESTAMPDIFF(SECOND, NOW(), s.open_to) AS seconds_remaining
       FROM attendance_sessions s
       JOIN batches b ON b.id = s.batch_id
       LEFT JOIN users u ON u.id = s.teacher_id
       LEFT JOIN attendance_records ar ON ar.session_id = s.id AND ar.student_id = ?
       WHERE s.batch_id = ? AND s.is_active = 1 AND NOW() BETWEEN s.open_from AND s.open_to
         AND NOT EXISTS (
           SELECT 1 FROM attendance_records ar2
           JOIN attendance_sessions s2 ON s2.id = ar2.session_id
           WHERE ar2.student_id = ?
             AND s2.batch_id = s.batch_id
             AND s2.session_date = s.session_date
             AND ar2.status = 'Present'
         )
       ORDER BY s.created_at DESC LIMIT 1`,
      [req.user.id, batchId, req.user.id]
    );
    if (!rows.length || rows[0].my_status === 'Present') {
      return res.json({ activeSession: null });
    }
    res.json({
      activeSession: {
        ...rows[0],
        seconds_remaining: Math.max(0, Number(rows[0].seconds_remaining || 0)),
      },
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to check live attendance' });
  }
}

async function submitAbsenceReason(req, res) {
  try {
    const sessionId = Number(req.params.sessionId);
    const reasonText = String(req.body?.reason || '').trim().slice(0, 500);
    if (!reasonText) {
      return res.status(400).json({ error: 'Please enter a valid absence reason' });
    }

    const profRows = await query('SELECT batch_id FROM student_profiles WHERE user_id = ?', [req.user.id]);
    const batchId = profRows[0]?.batch_id;

    const sessions = await query('SELECT * FROM attendance_sessions WHERE id = ? AND batch_id = ?', [
      sessionId,
      batchId || -1,
    ]);
    if (!sessions.length) {
      return res.status(404).json({ error: 'Attendance session not found for your batch' });
    }

    const presentSameDay = await query(
      `SELECT s2.id
       FROM attendance_records ar2
       JOIN attendance_sessions s2 ON s2.id = ar2.session_id
       WHERE ar2.student_id = ? AND s2.batch_id = ? AND s2.session_date = ? AND ar2.status = 'Present'
       LIMIT 1`,
      [req.user.id, batchId, sessions[0].session_date]
    );
    if (presentSameDay.length) {
      return res.status(400).json({ error: 'You are already marked Present on this date' });
    }

    const existing = await query(
      'SELECT id, status FROM attendance_records WHERE session_id = ? AND student_id = ?',
      [sessionId, req.user.id]
    );
    if (existing.length && existing[0].status === 'Present') {
      return res.status(400).json({ error: 'You are already marked Present for this session' });
    }

    const targetStatus = existing[0]?.status === 'Leave' ? 'Leave' : 'Absent';
    await query(
      `INSERT INTO attendance_records (session_id, student_id, status, mode, reason, marked_by, marked_at)
       VALUES (?, ?, ?, 'Offline', ?, ?, NOW())
       ON DUPLICATE KEY UPDATE reason = VALUES(reason), marked_by = VALUES(marked_by)`,
      [sessionId, req.user.id, targetStatus, reasonText, req.user.id]
    );

    await logAudit({
      user: req.user,
      action: 'ATTENDANCE_REASON_SUBMITTED',
      entityType: 'attendance_session',
      entityId: sessionId,
      details: { date: sessions[0].session_date, reason: reasonText },
      req,
    });

    res.json({ message: 'Absence reason saved and shared with Mentor / Admin', reason: reasonText });
  } catch (err) {
    console.error('submitAbsenceReason error:', err);
    res.status(500).json({ error: 'Failed to submit absence reason' });
  }
}

module.exports = {
  getStudentDashboard,
  getStudentTasks,
  submitTask,
  getStudentAttendance,
  getLiveOpenAttendance,
  markStudentAttendance,
  submitAbsenceReason,
  getStudentLetters,
  getStudentDemos,
};

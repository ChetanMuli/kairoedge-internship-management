const { query } = require('../config/db');
const { logAudit, createNotification } = require('../utils/audit');
const { delCache } = require('../utils/cache');
const { fetchStudentWithFeeData } = require('./feeController');
const {
  computeEndDate,
  durationLabelToMonths,
  parseTeacherPermissions,
  syncExpiredBatches,
  syncUserBirthday,
} = require('../utils/helpers');

async function getTeacherPerms(userId) {
  const rows = await query('SELECT permissions FROM users WHERE id = ?', [userId]);
  return parseTeacherPermissions(rows[0]?.permissions);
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

async function getTeacherDashboard(req, res) {
  try {
    const teacherId = req.user.id;
    const batches = await query(
      `SELECT b.*, d.name AS domain_name,
              (SELECT COUNT(*) FROM student_profiles sp JOIN users su ON su.id = sp.user_id WHERE sp.batch_id = b.id AND su.deleted_at IS NULL) AS student_count
       FROM batches b
       LEFT JOIN domains d ON d.id = b.domain_id
       WHERE (b.teacher_id = ? OR EXISTS (SELECT 1 FROM batch_teachers bt WHERE bt.batch_id = b.id AND bt.teacher_id = ?))
         AND b.deleted_at IS NULL
       ORDER BY b.created_at DESC`,
      [teacherId, teacherId]
    );

    const batchIds = batches.map((b) => b.id);
    let totalStudents = 0;
    let pendingReviews = 0;
    let openSessionsCount = 0;
    let upcomingDemosCount = 0;

    if (batchIds.length) {
      totalStudents = batches.reduce((acc, b) => acc + Number(b.student_count || 0), 0);
      const placeholders = batchIds.map(() => '?').join(',');
      const [[{ cnt: revCnt }]] = [
        await query(
          `SELECT COUNT(*) AS cnt
           FROM task_submissions ts
           JOIN tasks t ON t.id = ts.task_id
           JOIN users su ON su.id = ts.student_id AND su.deleted_at IS NULL
           WHERE (t.created_by = ? OR t.batch_id IN (${placeholders})) AND ts.status = 'Submitted'`,
          [teacherId, ...batchIds]
        ),
      ];
      pendingReviews = revCnt;

      const [[{ cnt: openCnt }]] = [
        await query(
          `SELECT COUNT(*) AS cnt
           FROM attendance_sessions
           WHERE batch_id IN (${placeholders}) AND open_from <= NOW() AND open_to >= NOW()`,
          batchIds
        ),
      ];
      openSessionsCount = openCnt;

      const [[{ cnt: demoCnt }]] = [
        await query(
          `SELECT COUNT(*) AS cnt
           FROM demos
           WHERE teacher_id = ? AND status = 'Scheduled'`,
          [teacherId]
        ),
      ];
      upcomingDemosCount = demoCnt;
    }

    const recentSubmissions = await query(
      `SELECT ts.*, t.title AS task_title, t.max_marks, u.name AS student_name, b.name AS batch_name
       FROM task_submissions ts
       JOIN tasks t ON t.id = ts.task_id
       JOIN users u ON u.id = ts.student_id
       LEFT JOIN batches b ON b.id = t.batch_id
       WHERE u.deleted_at IS NULL
         AND (t.created_by = ? OR b.teacher_id = ? OR EXISTS (SELECT 1 FROM batch_teachers bt WHERE bt.batch_id = b.id AND bt.teacher_id = ?))
       ORDER BY ts.submitted_at DESC LIMIT 8`,
      [teacherId, teacherId, teacherId]
    );

    const announcements = await query(
      `SELECT a.*, u.name AS author_name
       FROM announcements a
       LEFT JOIN users u ON u.id = a.created_by
       WHERE a.target_role IN ('all', 'teacher')
       ORDER BY a.created_at DESC LIMIT 5`
    );

    const permissions = await getTeacherPerms(teacherId);
    res.json({
      permissions,
      stats: {
        batchCount: batches.length,
        totalStudents,
        pendingReviews,
        openSessionsCount,
        upcomingDemosCount,
      },
      batches,
      recentSubmissions,
      announcements,
    });
  } catch (err) {
    console.error('getTeacherDashboard error:', err);
    res.status(500).json({ error: 'Failed to load teacher dashboard' });
  }
}

async function getTeacherBatchesAndStudents(req, res) {
  try {
    await syncExpiredBatches(query);
    const teacherId = req.user.id;
    const { domain_id, batch_id, search } = req.query;

    const batchesRaw = await query(
      `SELECT b.*, d.name AS domain_name,
              (SELECT COUNT(*) FROM student_profiles sp JOIN users su ON su.id = sp.user_id WHERE sp.batch_id = b.id AND su.deleted_at IS NULL) AS student_count,
              (SELECT id FROM attendance_sessions s WHERE s.batch_id = b.id AND s.is_active = 1 AND NOW() BETWEEN s.open_from AND s.open_to ORDER BY s.created_at DESC LIMIT 1) AS live_session_id
       FROM batches b
       LEFT JOIN domains d ON d.id = b.domain_id
       WHERE (b.teacher_id = ? OR EXISTS (SELECT 1 FROM batch_teachers bt WHERE bt.batch_id = b.id AND bt.teacher_id = ?))
         AND b.deleted_at IS NULL
       ORDER BY b.created_at DESC`,
      [teacherId, teacherId]
    );
    const bIds = batchesRaw.map((b) => b.id);
    const bdMap = {};
    if (bIds.length) {
      const ph = bIds.map(() => '?').join(',');
      const bdRows = await query(
        `SELECT bd.batch_id, d.id, d.name FROM batch_domains bd JOIN domains d ON d.id = bd.domain_id WHERE bd.batch_id IN (${ph}) AND d.active = 1 AND d.deleted_at IS NULL ORDER BY d.name ASC`,
        bIds
      );
      for (const r of bdRows) {
        if (!bdMap[r.batch_id]) bdMap[r.batch_id] = [];
        bdMap[r.batch_id].push({ id: r.id, name: r.name });
      }
    }
    const batches = batchesRaw.map((b) => {
      const doms = bdMap[b.id]?.length ? bdMap[b.id] : b.domain_id && b.domain_name ? [{ id: b.domain_id, name: b.domain_name }] : [];
      return { ...b, domains: doms, domain_ids: doms.map((x) => x.id), domain_names: doms.map((x) => x.name).join(', ') };
    });

    const domains = await query('SELECT id, name FROM domains WHERE active = 1 AND deleted_at IS NULL ORDER BY name ASC');

    let sql = `
      SELECT u.id, u.name, u.email, u.mobile, u.status, u.avatar_url,
             sp.college, sp.course, sp.year, sp.internship_type, sp.duration_months, sp.duration_label,
             sp.start_date, sp.end_date, sp.batch_id, sp.domain_id,
             sp.aadhaar_path, sp.passport_photo_path, sp.college_id_path,
             b.name AS batch_name, d.name AS domain_name,
             (SELECT COUNT(DISTINCT s.session_date) FROM attendance_records ar
              JOIN attendance_sessions s ON s.id = ar.session_id
              WHERE ar.student_id = u.id AND ar.status = 'Present') AS present_count,
             (SELECT COUNT(DISTINCT s.session_date) FROM attendance_sessions s WHERE s.batch_id = sp.batch_id AND (s.open_to <= NOW() OR EXISTS (SELECT 1 FROM attendance_records ar2 WHERE ar2.session_id = s.id AND ar2.student_id = u.id))) AS total_sessions
      FROM users u
      JOIN student_profiles sp ON sp.user_id = u.id
      JOIN batches b ON b.id = sp.batch_id
      LEFT JOIN domains d ON d.id = sp.domain_id
      WHERE (b.teacher_id = ? OR EXISTS (SELECT 1 FROM batch_teachers bt WHERE bt.batch_id = b.id AND bt.teacher_id = ?))
        AND b.deleted_at IS NULL AND u.deleted_at IS NULL
    `;
    const params = [teacherId, teacherId];

    if (batch_id) {
      sql += ' AND sp.batch_id = ?';
      params.push(Number(batch_id));
    }
    if (domain_id) {
      sql += ' AND (sp.domain_id = ? OR sp.preferred_domain_id = ? OR b.domain_id = ?)';
      params.push(Number(domain_id), Number(domain_id), Number(domain_id));
    }
    if (search && search.trim()) {
      sql += ' AND (u.name LIKE ? OR u.email LIKE ? OR u.mobile LIKE ? OR sp.college LIKE ?)';
      const like = `%${search.trim()}%`;
      params.push(like, like, like, like);
    }
    sql += ' ORDER BY u.name ASC';

    const students = await query(sql, params);
    const permissions = await getTeacherPerms(teacherId);
    res.json({ batches, students, domains, permissions });
  } catch (err) {
    console.error('getTeacherBatchesAndStudents error:', err);
    res.status(500).json({ error: 'Failed to load batches and students' });
  }
}

async function createTeacherBatch(req, res) {
  try {
    const perms = await getTeacherPerms(req.user.id);
    if (!perms.can_create_batch) {
      return res.status(403).json({ error: 'You do not have permission to create internships. Contact Admin.' });
    }
    const { name, domain_id, domain_ids, type, duration_label, duration_months, start_date, end_date, registration_open, original_fee, default_fee, description, status } = req.body;
    const pickedDomainIds = Array.isArray(domain_ids) && domain_ids.length
      ? domain_ids.map(Number).filter(Boolean)
      : domain_id
      ? [Number(domain_id)]
      : [];
    const primaryDomainId = pickedDomainIds[0];
    if (!name || !primaryDomainId || !type || !start_date) {
      return res.status(400).json({ error: 'Internship name, at least 1 domain, type, and start date are required' });
    }
    const label = duration_label || (duration_months ? `${duration_months} Months` : '6 Months');
    const months = durationLabelToMonths(label);
    const computedEnd = end_date || computeEndDate(start_date, label);
    const regOpen = registration_open === false || registration_open === 0 || registration_open === '0' ? 0 : 1;
    const parsedFee = Math.max(0, Number(default_fee || 0) || 0);
    const parsedOrig = Math.max(parsedFee, Number(original_fee || parsedFee) || 0);

    const resIns = await query(
      `INSERT INTO batches (name, domain_id, type, duration_months, duration_label, start_date, end_date, teacher_id, registration_open, original_fee, default_fee, description, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        name.trim(),
        primaryDomainId,
        type,
        months,
        label,
        start_date,
        computedEnd,
        req.user.id,
        regOpen,
        parsedOrig,
        parsedFee,
        description || null,
        status || 'active',
      ]
    );
    for (const dId of Array.from(new Set(pickedDomainIds))) {
      await query('INSERT IGNORE INTO batch_domains (batch_id, domain_id) VALUES (?, ?)', [resIns.insertId, dId]);
    }
    await query('INSERT IGNORE INTO batch_teachers (batch_id, teacher_id) VALUES (?, ?)', [resIns.insertId, req.user.id]);
    await logAudit({
      user: req.user,
      action: 'TEACHER_CREATED_BATCH',
      entityType: 'batch',
      entityId: resIns.insertId,
      details: { name: name.trim(), type, domain_ids: pickedDomainIds, duration_label: label },
      req,
    });
    delCache('public_meta');
    res.status(201).json({ id: resIns.insertId, message: 'Internship created successfully!' });
  } catch (err) {
    console.error('createTeacherBatch error:', err);
    res.status(500).json({ error: 'Failed to create internship' });
  }
}

async function getTeacherBatchWorkspace(req, res) {
  try {
    await syncExpiredBatches(query);
    const batchId = Number(req.params.id);
    const bRows = await query(
      `SELECT b.*, d.name AS domain_name, u.name AS teacher_name, u.email AS teacher_email
       FROM batches b
       LEFT JOIN domains d ON d.id = b.domain_id
       LEFT JOIN users u ON u.id = b.teacher_id
       WHERE b.id = ? AND (b.teacher_id = ? OR EXISTS (SELECT 1 FROM batch_teachers bt WHERE bt.batch_id = b.id AND bt.teacher_id = ?))`,
      [batchId, req.user.id, req.user.id]
    );
    if (!bRows.length) return res.status(404).json({ error: 'Batch not found or not assigned to you' });

    const students = await query(
      `SELECT u.id, u.name, u.email, u.mobile, u.status, u.avatar_url,
              sp.college, sp.course, sp.year, sp.internship_type, sp.duration_label,
              sp.passport_photo_path,
              (SELECT COUNT(DISTINCT s.session_date) FROM attendance_records ar JOIN attendance_sessions s ON s.id = ar.session_id WHERE ar.student_id = u.id AND ar.status = 'Present') AS present_count,
              (SELECT COUNT(DISTINCT s.session_date) FROM attendance_sessions s WHERE s.batch_id = sp.batch_id AND (s.open_to <= NOW() OR EXISTS (SELECT 1 FROM attendance_records ar2 WHERE ar2.session_id = s.id AND ar2.student_id = u.id))) AS total_sessions
       FROM users u
       JOIN student_profiles sp ON sp.user_id = u.id
       WHERE sp.batch_id = ? AND u.role = 'student'
       ORDER BY u.name ASC`,
      [batchId]
    );

    const sessions = await query(
      `SELECT s.*, u.name AS conductor_name,
              (s.is_active = 1 AND NOW() BETWEEN s.open_from AND s.open_to) AS is_currently_live,
              (SELECT COUNT(*) FROM attendance_records ar WHERE ar.session_id = s.id AND ar.status = 'Present') AS present_count,
              (SELECT COUNT(*) FROM student_profiles sp WHERE sp.batch_id = s.batch_id) AS total_students
       FROM attendance_sessions s
       LEFT JOIN users u ON u.id = s.teacher_id
       WHERE s.batch_id = ?
       ORDER BY s.session_date DESC, s.created_at DESC`,
      [batchId]
    );

    res.json({
      batch: bRows[0],
      students: students.map((s) => ({
        ...s,
        attendance_percent:
          s.total_sessions > 0 ? Math.min(100, Math.round((s.present_count / s.total_sessions) * 100)) : 0,
      })),
      sessions,
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load batch workspace' });
  }
}

async function updateTeacherBatch(req, res) {
  try {
    const perms = await getTeacherPerms(req.user.id);
    if (!perms.can_create_batch) {
      return res.status(403).json({ error: 'You do not have permission to edit batches' });
    }
    const batchId = Number(req.params.id);
    const { name, start_date, end_date, status, registration_open, default_fee, domain_id, domain_ids } = req.body;
    const pickedDomainIds = Array.isArray(domain_ids) && domain_ids.length
      ? Array.from(new Set(domain_ids.map(Number).filter(Boolean)))
      : domain_id
      ? [Number(domain_id)]
      : null;
    const parsedFee =
      default_fee !== undefined && default_fee !== '' && default_fee !== null
        ? Math.max(0, Number(default_fee) || 0)
        : null;
    await query(
      `UPDATE batches
       SET name = COALESCE(?, name),
           domain_id = COALESCE(?, domain_id),
           start_date = COALESCE(?, start_date),
           end_date = COALESCE(?, end_date),
           status = COALESCE(?, status),
           registration_open = COALESCE(?, registration_open),
           default_fee = COALESCE(?, default_fee)
       WHERE id = ? AND (teacher_id = ? OR EXISTS (SELECT 1 FROM batch_teachers bt WHERE bt.batch_id = batches.id AND bt.teacher_id = ?))`,
      [
        name?.trim() || null,
        pickedDomainIds ? pickedDomainIds[0] : null,
        start_date || null,
        end_date || null,
        status || null,
        registration_open !== undefined ? (registration_open ? 1 : 0) : null,
        parsedFee,
        batchId,
        req.user.id,
        req.user.id,
      ]
    );
    if (pickedDomainIds) {
      await query('DELETE FROM batch_domains WHERE batch_id = ?', [batchId]);
      for (const dId of pickedDomainIds) {
        await query('INSERT IGNORE INTO batch_domains (batch_id, domain_id) VALUES (?, ?)', [batchId, dId]);
      }
    }
    if (start_date || end_date) {
      await query(
        `UPDATE student_profiles
         SET start_date = COALESCE(?, start_date),
             end_date = COALESCE(?, end_date)
         WHERE batch_id = ?`,
        [start_date || null, end_date || null, batchId]
      );
    }
    delCache('public_meta');
    res.json({ message: 'Batch updated successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update batch' });
  }
}

async function getTeacherStudentDetail(req, res) {
  try {
    const studentId = Number(req.params.id);
    const rows = await query(
      `SELECT u.id, u.name, u.email, u.mobile, u.status, u.avatar_url, DATE_FORMAT(u.dob, '%Y-%m-%d') AS dob, u.created_at,
              sp.*, d.name AS domain_name, pd.name AS preferred_domain_name,
              b.name AS batch_name, b.teacher_id,
              t.name AS mentor_name, t.email AS mentor_email
       FROM users u
       JOIN student_profiles sp ON sp.user_id = u.id
       JOIN batches b ON b.id = sp.batch_id
       LEFT JOIN domains d ON d.id = sp.domain_id
       LEFT JOIN domains pd ON pd.id = sp.preferred_domain_id
       LEFT JOIN users t ON t.id = b.teacher_id
       WHERE u.id = ? AND (b.teacher_id = ? OR EXISTS (SELECT 1 FROM batch_teachers bt WHERE bt.batch_id = b.id AND bt.teacher_id = ?))`,
      [studentId, req.user.id, req.user.id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Student not found in your batches' });
    const student = rows[0];

    const attendanceRows = await query(
      `SELECT DATE_FORMAT(s.session_date, '%Y-%m-%d') AS session_date,
              s.topic,
              COALESCE(NULLIF(TRIM(s.slot_label), ''), 'Slot 1') AS slot_label,
              ar.mode AS attendance_mode,
              ar.reason AS absence_reason,
              (
                SELECT COALESCE(NULLIF(TRIM(s2.slot_label), ''), 'Slot 1')
                FROM attendance_records ar2
                JOIN attendance_sessions s2 ON s2.id = ar2.session_id
                WHERE ar2.student_id = ? AND s2.batch_id = s.batch_id AND s2.session_date = s.session_date AND s2.id != s.id AND ar2.status = 'Present'
                LIMIT 1
              ) AS other_slot_label,
              CASE
                WHEN ar.status IS NOT NULL THEN ar.status
                WHEN EXISTS (
                  SELECT 1 FROM attendance_records ar2
                  JOIN attendance_sessions s2 ON s2.id = ar2.session_id
                  WHERE ar2.student_id = ? AND s2.batch_id = s.batch_id AND s2.session_date = s.session_date AND ar2.status = 'Present'
                ) THEN 'OtherSlot'
                WHEN s.is_active = 1 AND NOW() BETWEEN s.open_from AND s.open_to THEN 'Open'
                WHEN s.session_date >= CURDATE() AND (
                  SELECT COUNT(DISTINCT COALESCE(NULLIF(TRIM(s3.slot_label), ''), 'Slot 1'))
                  FROM attendance_sessions s3 WHERE s3.batch_id = s.batch_id AND s3.session_date = s.session_date
                ) < 2 THEN 'Pending'
                ELSE 'Absent'
              END AS status
       FROM attendance_sessions s
       LEFT JOIN attendance_records ar ON ar.session_id = s.id AND ar.student_id = ?
       WHERE s.batch_id = ?
       ORDER BY s.session_date DESC, s.id DESC LIMIT 30`,
      [studentId, studentId, studentId, student.batch_id]
    );
    const submissions = await query(
      `SELECT t.title, t.max_marks, ts.status, ts.marks, ts.remark, ts.submitted_at, ts.submission_link, ts.file_path, ts.file_name
       FROM task_submissions ts
       JOIN tasks t ON t.id = ts.task_id
       WHERE ts.student_id = ?
       ORDER BY ts.submitted_at DESC`,
      [studentId]
    );
    const demos = await query('SELECT * FROM demos WHERE student_id = ? ORDER BY scheduled_at DESC', [studentId]);
    const letters = await query('SELECT * FROM letters WHERE student_id = ? AND deleted_at IS NULL ORDER BY generated_at DESC', [studentId]);
    const activeDomains = await query('SELECT id, name FROM domains WHERE active = 1 AND deleted_at IS NULL ORDER BY name ASC');
    const batches = await query(
      `SELECT id, name, type, duration_label, duration_months, start_date, end_date, domain_id
       FROM batches
       WHERE (teacher_id = ? OR EXISTS (SELECT 1 FROM batch_teachers bt WHERE bt.batch_id = batches.id AND bt.teacher_id = ?))
         AND deleted_at IS NULL
       ORDER BY start_date DESC, name ASC`,
      [req.user.id, req.user.id]
    );
    const perms = await getTeacherPerms(req.user.id);
    const canViewFees = Boolean(perms.can_manage_fees);
    const feeData = canViewFees ? await fetchStudentWithFeeData(studentId) : null;

    res.json({
      student,
      attendanceRows,
      submissions,
      demos,
      letters,
      activeDomains,
      batches,
      canAssignLetters: Boolean(perms.can_assign_letters),
      canViewFees,
      feeSummary: feeData?.student || null,
      feePayments: feeData?.payments || [],
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load student details' });
  }
}

async function updateTeacherStudent(req, res) {
  try {
    const studentId = Number(req.params.id);
    const owned = await query(
      `SELECT u.id FROM users u
       JOIN student_profiles sp ON sp.user_id = u.id
       JOIN batches b ON b.id = sp.batch_id
       WHERE u.id = ? AND (b.teacher_id = ? OR EXISTS (SELECT 1 FROM batch_teachers bt WHERE bt.batch_id = b.id AND bt.teacher_id = ?)) AND u.deleted_at IS NULL`,
      [studentId, req.user.id, req.user.id]
    );
    if (!owned.length) {
      return res.status(403).json({ error: 'You can only edit students enrolled in your assigned internships' });
    }

    const {
      name,
      email,
      mobile,
      status,
      college,
      course,
      year,
      internship_type,
      duration_label,
      duration_months,
      domain_id,
      batch_id,
      start_date,
      end_date,
      dob,
    } = req.body;

    if (status && !['pending', 'approved', 'active', 'completed', 'rejected', 'disabled'].includes(status)) {
      return res.status(400).json({ error: 'Invalid student status' });
    }

    const cleanEmail = email ? email.trim().toLowerCase() : null;
    if (cleanEmail) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return res.status(400).json({ error: 'Invalid email address' });
      }
      const dupEmail = await query('SELECT id FROM users WHERE email = ? AND id <> ?', [cleanEmail, studentId]);
      if (dupEmail.length) {
        return res.status(409).json({ error: 'Another user already uses this email address' });
      }
    }

    const cleanMobile = mobile ? String(mobile).replace(/\D/g, '') : null;
    if (cleanMobile) {
      const dupMob = await query('SELECT id FROM users WHERE mobile = ? AND id <> ?', [cleanMobile, studentId]);
      if (dupMob.length) {
        return res.status(409).json({ error: 'Another user already uses this mobile number' });
      }
    }

    const files = req.files || {};
    const aadhaarPath = files.aadhaar?.[0] ? `/uploads/student_docs/${files.aadhaar[0].filename}` : null;
    const aadhaarName = files.aadhaar?.[0]?.originalname || null;
    const passportPath = files.passport_photo?.[0]
      ? `/uploads/student_docs/${files.passport_photo[0].filename}`
      : null;
    const passportName = files.passport_photo?.[0]?.originalname || null;
    const collegeIdPath = files.college_id?.[0]
      ? `/uploads/student_docs/${files.college_id[0].filename}`
      : null;
    const collegeIdName = files.college_id?.[0]?.originalname || null;

    const hasDobField = dob !== undefined;
    const cleanDob =
      dob === undefined || dob === null || String(dob).trim() === ''
        ? null
        : /^\d{4}-\d{2}-\d{2}$/.test(String(dob).trim())
        ? String(dob).trim()
        : null;

    await query(
      `UPDATE users
       SET name = COALESCE(?, name),
           email = COALESCE(?, email),
           mobile = COALESCE(?, mobile),
           status = COALESCE(?, status),
           dob = ${hasDobField ? '?' : 'dob'},
           avatar_url = COALESCE(?, avatar_url)
       WHERE id = ? AND role = 'student'`,
      [name ? name.trim() : null, cleanEmail, cleanMobile, status || null, ...(hasDobField ? [cleanDob] : []), passportPath, studentId]
    );

    const hasBatchField = batch_id !== undefined && batch_id !== '' && batch_id !== null;
    let batchRow = null;
    if (hasBatchField) {
      const bRows = await query(
        `SELECT b.* FROM batches b
         WHERE b.id = ? AND (b.teacher_id = ? OR EXISTS (SELECT 1 FROM batch_teachers bt WHERE bt.batch_id = b.id AND bt.teacher_id = ?)) AND b.deleted_at IS NULL`,
        [Number(batch_id), req.user.id, req.user.id]
      );
      if (!bRows.length) {
        return res.status(403).json({ error: 'Target internship does not belong to you' });
      }
      batchRow = bRows[0];
    }

    const effStartDate = start_date || batchRow?.start_date || null;
    const effDurationLabel = duration_label || (duration_months ? `${duration_months} Months` : null) || batchRow?.duration_label || null;
    const effDurationMonths = effDurationLabel ? durationLabelToMonths(effDurationLabel) : null;
    const computedEnd =
      end_date ||
      (effStartDate && effDurationLabel ? computeEndDate(effStartDate, effDurationLabel) : batchRow?.end_date || null);
    const effType = internship_type || batchRow?.type || null;

    await query(
      `UPDATE student_profiles
       SET college = COALESCE(?, college),
           course = COALESCE(?, course),
           year = COALESCE(?, year),
           internship_type = COALESCE(?, internship_type),
           duration_months = COALESCE(?, duration_months),
           duration_label = COALESCE(?, duration_label),
           domain_id = COALESCE(?, domain_id),
           batch_id = COALESCE(?, batch_id),
           start_date = COALESCE(?, start_date),
           end_date = COALESCE(?, end_date),
           aadhaar_path = COALESCE(?, aadhaar_path),
           aadhaar_name = COALESCE(?, aadhaar_name),
           passport_photo_path = COALESCE(?, passport_photo_path),
           passport_photo_name = COALESCE(?, passport_photo_name),
           college_id_path = COALESCE(?, college_id_path),
           college_id_name = COALESCE(?, college_id_name)
       WHERE user_id = ?`,
      [
        college ? college.trim() : null,
        course || null,
        year || null,
        effType,
        effDurationMonths,
        effDurationLabel,
        domain_id ? Number(domain_id) : null,
        hasBatchField ? Number(batch_id) : null,
        effStartDate,
        computedEnd,
        aadhaarPath,
        aadhaarName,
        passportPath,
        passportName,
        collegeIdPath,
        collegeIdName,
        studentId,
      ]
    );

    if (hasDobField) {
      await syncUserBirthday(query, {
        studentId,
        dob: cleanDob,
        whatsappMobile: cleanMobile,
        updatedBy: req.user.id,
      });
    }

    await logAudit({
      user: req.user,
      action: 'TEACHER_UPDATE_STUDENT',
      entityType: 'user',
      entityId: studentId,
      details: { batch_id, domain_id, status },
      req,
    });

    res.json({ message: 'Student information updated successfully' });
  } catch (err) {
    console.error('updateTeacherStudent error:', err);
    res.status(500).json({ error: 'Failed to update student information' });
  }
}

async function getTeacherTasks(req, res) {
  try {
    const tasks = await query(
      `SELECT t.*, b.name AS batch_name, d.name AS domain_name,
              (SELECT COUNT(*) FROM task_submissions ts WHERE ts.task_id = t.id) AS submission_count,
              (SELECT COUNT(*) FROM task_submissions ts WHERE ts.task_id = t.id AND ts.status = 'Reviewed') AS reviewed_count
       FROM tasks t
       LEFT JOIN batches b ON b.id = t.batch_id
       LEFT JOIN domains d ON d.id = t.domain_id
       WHERE t.created_by = ?
       ORDER BY t.created_at DESC`,
      [req.user.id]
    );
    res.json({ tasks });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load tasks' });
  }
}

async function createTask(req, res) {
  try {
    const { title, description, batch_id, domain_id, deadline, max_marks } = req.body;
    if (!title || !deadline) {
      return res.status(400).json({ error: 'Task title and deadline are required' });
    }
    if (!batch_id && !domain_id) {
      return res.status(400).json({ error: 'Assign task to a batch or domain' });
    }

    if (batch_id) {
      const own = await query(
        `SELECT b.id, b.domain_id FROM batches b
         WHERE b.id = ? AND (b.teacher_id = ? OR EXISTS (SELECT 1 FROM batch_teachers bt WHERE bt.batch_id = b.id AND bt.teacher_id = ?))`,
        [Number(batch_id), req.user.id, req.user.id]
      );
      if (!own.length && req.user.role === 'teacher') {
        return res.status(403).json({ error: 'You can only assign tasks to your own batches' });
      }
    }

    const file = req.file;
    const attachmentPath = file ? `/uploads/tasks/${file.filename}` : null;
    const attachmentName = file ? file.originalname : null;

    const formattedDeadline = deadline.replace('T', ' ').slice(0, 19);

    const result = await query(
      `INSERT INTO tasks (batch_id, domain_id, created_by, title, description, attachment_path, attachment_name, deadline, max_marks)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        batch_id ? Number(batch_id) : null,
        domain_id ? Number(domain_id) : null,
        req.user.id,
        title.trim(),
        description || null,
        attachmentPath,
        attachmentName,
        formattedDeadline,
        Number(max_marks || 100),
      ]
    );

    // Notify students in batch/domain
    const targetStudents = batch_id
      ? await query('SELECT user_id FROM student_profiles WHERE batch_id = ?', [Number(batch_id)])
      : await query('SELECT user_id FROM student_profiles WHERE domain_id = ?', [Number(domain_id)]);

    for (const st of targetStudents) {
      await createNotification({
        userId: st.user_id,
        title: 'New Task Assigned',
        message: `${req.user.name} assigned "${title.trim()}". Deadline: ${formattedDeadline}`,
        type: 'task',
      });
    }

    await logAudit({
      user: req.user,
      action: 'TASK_CREATED',
      entityType: 'task',
      entityId: result.insertId,
      details: { title: title.trim(), batch_id, domain_id },
      req,
    });

    res.status(201).json({ id: result.insertId, message: 'Task created and assigned successfully' });
  } catch (err) {
    console.error('createTask error:', err);
    res.status(500).json({ error: 'Failed to create task' });
  }
}

async function deleteTask(req, res) {
  try {
    const taskId = Number(req.params.taskId);
    const rows = await query('SELECT id, title FROM tasks WHERE id = ? AND created_by = ? AND deleted_at IS NULL', [
      taskId,
      req.user.id,
    ]);
    if (!rows.length) return res.status(404).json({ error: 'Task not found' });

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
    const taskRows = await query('SELECT * FROM tasks WHERE id = ? AND created_by = ?', [
      taskId,
      req.user.id,
    ]);
    if (!taskRows.length) return res.status(404).json({ error: 'Task not found' });
    const task = taskRows[0];

    const submissions = await query(
      `SELECT u.id AS student_id, u.name AS student_name, u.email AS student_email,
              ts.id AS submission_id, ts.submission_link, ts.file_path, ts.file_name,
              ts.notes, ts.status, ts.marks, ts.remark, ts.submitted_at, ts.reviewed_at
       FROM users u
       JOIN student_profiles sp ON sp.user_id = u.id
       LEFT JOIN task_submissions ts ON ts.student_id = u.id AND ts.task_id = ?
       WHERE (? IS NOT NULL AND sp.batch_id = ?) OR (? IS NULL AND sp.domain_id = ?)
       ORDER BY ts.submitted_at DESC, u.name ASC`,
      [taskId, task.batch_id, task.batch_id, task.batch_id, task.domain_id]
    );

    res.json({ task, submissions });
  } catch (err) {
    console.error('getTaskSubmissions error:', err);
    res.status(500).json({ error: 'Failed to load submissions' });
  }
}

async function reviewSubmission(req, res) {
  try {
    const submissionId = Number(req.params.submissionId);
    const { marks, remark } = req.body;

    const subs = await query(
      `SELECT ts.*, t.title AS task_title, t.max_marks, t.created_by
       FROM task_submissions ts
       JOIN tasks t ON t.id = ts.task_id
       WHERE ts.id = ?`,
      [submissionId]
    );
    if (!subs.length) return res.status(404).json({ error: 'Submission not found' });
    const sub = subs[0];

    if (sub.created_by !== req.user.id && req.user.role === 'teacher') {
      return res.status(403).json({ error: 'Not authorized to review this submission' });
    }

    const numMarks = Number(marks);
    if (Number.isNaN(numMarks) || numMarks < 0 || numMarks > sub.max_marks) {
      return res.status(400).json({ error: `Marks must be between 0 and ${sub.max_marks}` });
    }

    await query(
      `UPDATE task_submissions
       SET marks = ?, remark = ?, status = 'Reviewed', reviewed_by = ?, reviewed_at = NOW()
       WHERE id = ?`,
      [numMarks, remark || null, req.user.id, submissionId]
    );

    await createNotification({
      userId: sub.student_id,
      title: 'Task Reviewed',
      message: `Your submission for "${sub.task_title}" received ${numMarks}/${sub.max_marks} marks.`,
      type: 'task',
    });

    await logAudit({
      user: req.user,
      action: 'SUBMISSION_REVIEWED',
      entityType: 'task_submission',
      entityId: submissionId,
      details: { marks: numMarks, student_id: sub.student_id },
      req,
    });

    res.json({ message: 'Submission reviewed successfully' });
  } catch (err) {
    console.error('reviewSubmission error:', err);
    res.status(500).json({ error: 'Failed to review submission' });
  }
}

async function getAttendanceSessions(req, res) {
  try {
    const sessions = await query(
      `SELECT s.*, b.name AS batch_name, d.name AS domain_name,
              (SELECT COUNT(*) FROM student_profiles sp WHERE sp.batch_id = s.batch_id) AS total_students,
              (SELECT COUNT(*) FROM attendance_records ar WHERE ar.session_id = s.id AND ar.status = 'Present') AS present_count,
              (SELECT COUNT(*) FROM attendance_records ar WHERE ar.session_id = s.id AND ar.status = 'Leave') AS leave_count
       FROM attendance_sessions s
       JOIN batches b ON b.id = s.batch_id
       LEFT JOIN domains d ON d.id = b.domain_id
       WHERE (b.teacher_id = ? OR EXISTS (SELECT 1 FROM batch_teachers bt WHERE bt.batch_id = b.id AND bt.teacher_id = ?))
       ORDER BY s.session_date DESC, s.open_from DESC`,
      [req.user.id, req.user.id]
    );
    res.json({ sessions });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load attendance sessions' });
  }
}

async function createAttendanceSession(req, res) {
  try {
    const { batch_id, session_date, open_from, open_to, topic } = req.body;
    if (!batch_id || !session_date || !open_from || !open_to) {
      return res.status(400).json({ error: 'Batch, date, open_from, and open_to are required' });
    }
    const batchRows = await query(
      `SELECT b.id, b.name FROM batches b
       WHERE b.id = ? AND (b.teacher_id = ? OR EXISTS (SELECT 1 FROM batch_teachers bt WHERE bt.batch_id = b.id AND bt.teacher_id = ?))`,
      [Number(batch_id), req.user.id, req.user.id]
    );
    if (!batchRows.length) {
      return res.status(403).json({ error: 'Batch not assigned to you' });
    }

    const fromDt = `${session_date} ${open_from.length === 5 ? `${open_from}:00` : open_from}`;
    const toDt = `${session_date} ${open_to.length === 5 ? `${open_to}:00` : open_to}`;

    const result = await query(
      `INSERT INTO attendance_sessions (batch_id, teacher_id, session_date, open_from, open_to, topic)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [Number(batch_id), req.user.id, session_date, fromDt, toDt, topic || 'Daily Internship Session']
    );

    const students = await query('SELECT user_id FROM student_profiles WHERE batch_id = ?', [
      Number(batch_id),
    ]);
    for (const st of students) {
      await createNotification({
        userId: st.user_id,
        title: 'Attendance Session Open',
        message: `${req.user.name} opened attendance for ${batchRows[0].name} (${open_from} - ${open_to}).`,
        type: 'attendance',
      });
    }

    await logAudit({
      user: req.user,
      action: 'ATTENDANCE_SESSION_OPENED',
      entityType: 'attendance_session',
      entityId: result.insertId,
      details: { batch_id, session_date, open_from, open_to },
      req,
    });

    res.status(201).json({ id: result.insertId, message: 'Attendance window opened successfully' });
  } catch (err) {
    console.error('createAttendanceSession error:', err);
    res.status(500).json({ error: 'Failed to open attendance session' });
  }
}

async function getSessionRoster(req, res) {
  try {
    const sessionId = Number(req.params.sessionId);
    const sessions = await query(
      `SELECT s.*, b.name AS batch_name, b.teacher_id
       FROM attendance_sessions s
       JOIN batches b ON b.id = s.batch_id
       WHERE s.id = ?`,
      [sessionId]
    );
    if (!sessions.length) return res.status(404).json({ error: 'Session not found' });
    const sess = sessions[0];
    if (req.user.role === 'teacher' && !(await teacherOwnsBatch(req.user.id, sess.batch_id))) {
      return res.status(403).json({ error: 'Not authorized' });
    }

    const roster = await query(
      `SELECT u.id AS student_id, u.name, u.email, u.mobile,
              COALESCE(
                ar.status,
                IF(s.is_active = 1 AND NOW() BETWEEN s.open_from AND s.open_to,
                  'Waiting',
                  IF(s.session_date >= CURDATE() AND (SELECT COUNT(DISTINCT COALESCE(NULLIF(TRIM(s2.slot_label), ''), 'Slot 1')) FROM attendance_sessions s2 WHERE s2.batch_id = s.batch_id AND s2.session_date = s.session_date) < 2,
                    'Pending',
                    'Absent'
                  )
                )
              ) AS status, ar.marked_at
       FROM users u
       JOIN attendance_sessions s ON s.id = ?
       JOIN student_profiles sp ON sp.user_id = u.id
       LEFT JOIN attendance_records ar ON ar.session_id = s.id AND ar.student_id = u.id
       WHERE sp.batch_id = ? AND u.status IN ('approved','active','completed')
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
    const sessionId = Number(req.params.sessionId);
    const { student_id, status } = req.body;
    if (!['Present', 'Absent', 'Leave'].includes(status)) {
      return res.status(400).json({ error: 'Status must be Present, Absent, or Leave' });
    }

    const sessions = await query(
      `SELECT s.id, s.batch_id, b.teacher_id
       FROM attendance_sessions s
       JOIN batches b ON b.id = s.batch_id
       WHERE s.id = ?`,
      [sessionId]
    );
    if (!sessions.length) return res.status(404).json({ error: 'Session not found' });
    if (req.user.role === 'teacher' && !(await teacherOwnsBatch(req.user.id, sessions[0].batch_id))) {
      return res.status(403).json({ error: 'Not authorized' });
    }

    await query(
      `INSERT INTO attendance_records (session_id, student_id, status, marked_by, marked_at)
       VALUES (?, ?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE status = VALUES(status), marked_by = VALUES(marked_by), marked_at = NOW()`,
      [sessionId, Number(student_id), status, req.user.id]
    );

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
    res.status(500).json({ error: 'Failed to update attendance' });
  }
}

async function getTeacherDemos(req, res) {
  try {
    const demos = await query(
      `SELECT d.*, u.name AS student_name, u.email AS student_email, b.name AS batch_name
       FROM demos d
       JOIN users u ON u.id = d.student_id
       LEFT JOIN batches b ON b.id = d.batch_id
       WHERE d.teacher_id = ?
       ORDER BY d.scheduled_at DESC`,
      [req.user.id]
    );
    res.json({ demos });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load demos' });
  }
}

async function createDemo(req, res) {
  try {
    const { student_id, batch_id, title, scheduled_at, meeting_link, max_marks } = req.body;
    if (!student_id || !title || !scheduled_at) {
      return res.status(400).json({ error: 'Student, demo title, and schedule date/time are required' });
    }

    const dt = scheduled_at.replace('T', ' ').slice(0, 19);
    const resIns = await query(
      `INSERT INTO demos (student_id, batch_id, teacher_id, title, scheduled_at, meeting_link, max_marks, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'Scheduled')`,
      [
        Number(student_id),
        batch_id ? Number(batch_id) : null,
        req.user.id,
        title.trim(),
        dt,
        meeting_link || null,
        Number(max_marks || 100),
      ]
    );

    await createNotification({
      userId: Number(student_id),
      title: 'Demo Scheduled',
      message: `${req.user.name} scheduled "${title.trim()}" on ${dt}.`,
      type: 'demo',
    });

    await logAudit({
      user: req.user,
      action: 'DEMO_SCHEDULED',
      entityType: 'demo',
      entityId: resIns.insertId,
      details: { student_id, title: title.trim() },
      req,
    });

    res.status(201).json({ id: resIns.insertId, message: 'Demo scheduled successfully' });
  } catch (err) {
    console.error('createDemo error:', err);
    res.status(500).json({ error: 'Failed to schedule demo' });
  }
}

async function evaluateDemo(req, res) {
  try {
    const demoId = Number(req.params.demoId);
    const { marks, feedback } = req.body;

    const demos = await query('SELECT * FROM demos WHERE id = ? AND teacher_id = ?', [
      demoId,
      req.user.id,
    ]);
    if (!demos.length) return res.status(404).json({ error: 'Demo not found' });
    const demo = demos[0];

    const numMarks = Number(marks);
    if (Number.isNaN(numMarks) || numMarks < 0 || numMarks > demo.max_marks) {
      return res.status(400).json({ error: `Marks must be between 0 and ${demo.max_marks}` });
    }

    await query(
      `UPDATE demos SET marks = ?, feedback = ?, status = 'Evaluated' WHERE id = ?`,
      [numMarks, feedback || null, demoId]
    );

    await createNotification({
      userId: demo.student_id,
      title: 'Demo Evaluated',
      message: `Your demo "${demo.title}" has been evaluated: ${numMarks}/${demo.max_marks}.`,
      type: 'demo',
    });

    await logAudit({
      user: req.user,
      action: 'DEMO_EVALUATED',
      entityType: 'demo',
      entityId: demoId,
      details: { marks: numMarks, student_id: demo.student_id },
      req,
    });

    res.json({ message: 'Demo marks and feedback saved' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to save demo evaluation' });
  }
}

async function softDeleteTeacherBatch(req, res) {
  try {
    const perms = await getTeacherPerms(req.user.id);
    if (!perms.can_create_batch) {
      return res.status(403).json({ error: 'You do not have permission to delete internships' });
    }
    const batchId = Number(req.params.id);
    const rows = await query(
      `SELECT id, name FROM batches b
       WHERE b.id = ? AND (b.teacher_id = ? OR EXISTS (SELECT 1 FROM batch_teachers bt WHERE bt.batch_id = b.id AND bt.teacher_id = ?)) AND b.deleted_at IS NULL`,
      [batchId, req.user.id, req.user.id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Internship not found' });
    await query('UPDATE batches SET deleted_at = NOW() WHERE id = ?', [batchId]);
    await logAudit({
      user: req.user,
      action: 'INTERNSHIP_MOVED_TO_RECYCLE_BIN',
      entityType: 'internship',
      entityId: batchId,
      details: { name: rows[0].name },
      req,
    });
    delCache('public_meta');
    res.json({ message: 'Internship moved to Recycle Bin' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete internship' });
  }
}

module.exports = {
  getTeacherDashboard,
  getTeacherBatchesAndStudents,
  getTeacherBatchWorkspace,
  createTeacherBatch,
  updateTeacherBatch,
  softDeleteTeacherBatch,
  getTeacherStudentDetail,
  updateTeacherStudent,
  getTeacherTasks,
  createTask,
  deleteTask,
  getTaskSubmissions,
  reviewSubmission,
  getAttendanceSessions,
  createAttendanceSession,
  getSessionRoster,
  overrideAttendance,
  getTeacherDemos,
  createDemo,
  evaluateDemo,
};

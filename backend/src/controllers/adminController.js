const bcrypt = require('bcryptjs');
const { query, getPool } = require('../config/db');
const { logAudit, createNotification } = require('../utils/audit');
const { delCache } = require('../utils/cache');
const { fetchStudentWithFeeData } = require('./feeController');
const {
  computeEndDate,
  durationLabelToMonths,
  DEFAULT_TEACHER_PERMISSIONS,
  parseTeacherPermissions,
  syncExpiredBatches,
  syncTeacherBatches,
  getTeacherBatchesMap,
  syncUserBirthday,
} = require('../utils/helpers');

async function getAdminDashboard(req, res) {
  try {
    await syncExpiredBatches(query);
    const [[counts]] = [
      await query(`
        SELECT
          COUNT(*) AS totalStudents,
          SUM(u.status = 'active') AS activeStudents,
          SUM(u.status = 'approved') AS approvedStudents,
          SUM(u.status = 'completed') AS completedStudents,
          SUM(u.status = 'pending') AS pendingApprovals,
          SUM(sp.batch_id IS NOT NULL) AS batchAssignedStudents
        FROM users u
        LEFT JOIN student_profiles sp ON sp.user_id = u.id
        WHERE u.role = 'student' AND u.deleted_at IS NULL
      `),
    ];

    const [[attToday]] = [
      await query(`
        SELECT
          COUNT(DISTINCT su.id) AS expectedCount,
          COUNT(DISTINCT CASE WHEN ar.status = 'Present' THEN ar.student_id END) AS presentCount
        FROM attendance_sessions s
        JOIN batches b ON b.id = s.batch_id AND b.deleted_at IS NULL
        JOIN student_profiles sp ON sp.batch_id = s.batch_id
        JOIN users su ON su.id = sp.user_id AND su.role = 'student' AND su.deleted_at IS NULL
        LEFT JOIN attendance_records ar ON ar.session_id = s.id AND ar.student_id = su.id
        WHERE s.session_date = CURDATE()
      `),
    ];
    const todayAttendancePct =
      attToday.expectedCount > 0
        ? Math.round((attToday.presentCount / attToday.expectedCount) * 100)
        : 0;

    const domainStats = await query(`
      SELECT d.id, d.name, COUNT(DISTINCT su.id) AS student_count
      FROM domains d
      LEFT JOIN student_profiles sp ON COALESCE(sp.domain_id, sp.preferred_domain_id) = d.id
      LEFT JOIN users su ON su.id = sp.user_id AND su.role = 'student' AND su.deleted_at IS NULL
      WHERE d.active = 1 AND d.deleted_at IS NULL
      GROUP BY d.id, d.name
      ORDER BY student_count DESC, d.name ASC
      LIMIT 12
    `);

    const attendanceTrend = await query(`
      SELECT s.session_date AS date,
             COUNT(DISTINCT CASE WHEN ar.status = 'Present' THEN ar.student_id END) AS present,
             COUNT(DISTINCT su.id) AS total
      FROM attendance_sessions s
      JOIN batches b ON b.id = s.batch_id AND b.deleted_at IS NULL
      JOIN student_profiles sp ON sp.batch_id = s.batch_id
      JOIN users su ON su.id = sp.user_id AND su.role = 'student' AND su.deleted_at IS NULL
      LEFT JOIN attendance_records ar ON ar.session_id = s.id AND ar.student_id = su.id
      GROUP BY s.session_date
      ORDER BY s.session_date DESC
      LIMIT 7
    `);

    const topBatches = await query(`
      SELECT b.id, b.name, b.type, b.duration_months, b.duration_label, b.status, b.registration_open,
             d.name AS domain_name, u.name AS teacher_name,
             COUNT(DISTINCT su.id) AS student_count
      FROM batches b
      LEFT JOIN domains d ON d.id = b.domain_id
      LEFT JOIN users u ON u.id = b.teacher_id
      LEFT JOIN student_profiles sp ON sp.batch_id = b.id
      LEFT JOIN users su ON su.id = sp.user_id AND su.role = 'student' AND su.deleted_at IS NULL
      WHERE b.deleted_at IS NULL
      GROUP BY b.id
      ORDER BY student_count DESC, b.created_at DESC
      LIMIT 5
    `);

    const pendingList = await query(`
      SELECT u.id, u.name, u.email, u.mobile, u.created_at,
             sp.college, sp.course, sp.year, sp.internship_type, sp.duration_months, sp.duration_label,
             sp.requested_batch_id, rb.name AS requested_batch_name,
             d.name AS preferred_domain_name
      FROM users u
      JOIN student_profiles sp ON sp.user_id = u.id
      LEFT JOIN domains d ON d.id = sp.preferred_domain_id
      LEFT JOIN batches rb ON rb.id = sp.requested_batch_id
      WHERE u.role = 'student' AND u.status = 'pending' AND u.deleted_at IS NULL
      ORDER BY u.created_at DESC
      LIMIT 6
    `);

    const [[letterCount]] = [await query('SELECT COUNT(*) AS totalLetters FROM letters WHERE deleted_at IS NULL')];
    const [[batchCount]] = [await query("SELECT COUNT(*) AS activeBatches FROM batches WHERE status = 'active' AND deleted_at IS NULL")];
    const [[openQueriesCount]] = [
      await query("SELECT COUNT(*) AS openQueries FROM support_queries WHERE status != 'Resolved' AND deleted_at IS NULL"),
    ];

    res.json({
      cards: {
        totalStudents: Number(counts.totalStudents || 0),
        activeStudents: Number(counts.activeStudents || 0),
        approvedStudents: Number(counts.approvedStudents || 0),
        completedStudents: Number(counts.completedStudents || 0),
        pendingApprovals: Number(counts.pendingApprovals || 0),
        batchAssignedStudents: Number(counts.batchAssignedStudents || 0),
        todayAttendancePct,
        totalLetters: Number(letterCount.totalLetters || 0),
        activeBatches: Number(batchCount.activeBatches || 0),
        openQueries: Number(openQueriesCount.openQueries || 0),
      },
      domainStats,
      attendanceTrend: attendanceTrend.reverse(),
      topBatches,
      pendingList,
    });
  } catch (err) {
    console.error('getAdminDashboard error:', err);
    res.status(500).json({ error: 'Failed to load admin dashboard' });
  }
}

async function listStudents(req, res) {
  try {
    const { search, domain_id, college, duration_label, duration_months, internship_type, status, batch_id } = req.query;

    let sql = `
      SELECT u.id, u.name, u.email, u.mobile, u.status, u.avatar_url, u.created_at,
             sp.college, sp.course, sp.year, sp.internship_type, sp.duration_months, sp.duration_label,
             sp.preferred_domain_id, sp.domain_id, sp.batch_id, sp.requested_batch_id,
             sp.start_date, sp.end_date, sp.rejection_reason,
             sp.aadhaar_path, sp.aadhaar_name,
             sp.passport_photo_path, sp.passport_photo_name,
             sp.college_id_path, sp.college_id_name,
             d.name AS domain_name, pd.name AS preferred_domain_name,
             b.name AS batch_name, rb.name AS requested_batch_name, t.name AS mentor_name,
             (SELECT COUNT(DISTINCT s.session_date) FROM attendance_records ar JOIN attendance_sessions s ON s.id = ar.session_id WHERE ar.student_id = u.id AND ar.status = 'Present') AS present_count,
             (SELECT COUNT(DISTINCT s.session_date) FROM attendance_sessions s WHERE s.batch_id = sp.batch_id AND (s.open_to <= NOW() OR EXISTS (SELECT 1 FROM attendance_records ar2 WHERE ar2.session_id = s.id AND ar2.student_id = u.id))) AS total_sessions
      FROM users u
      JOIN student_profiles sp ON sp.user_id = u.id
      LEFT JOIN domains d ON d.id = sp.domain_id
      LEFT JOIN domains pd ON pd.id = sp.preferred_domain_id
      LEFT JOIN batches b ON b.id = sp.batch_id
      LEFT JOIN batches rb ON rb.id = sp.requested_batch_id
      LEFT JOIN users t ON t.id = b.teacher_id
      WHERE u.role = 'student' AND u.deleted_at IS NULL
    `;
    const params = [];

    if (search && search.trim()) {
      sql += ' AND (u.name LIKE ? OR u.email LIKE ? OR u.mobile LIKE ? OR sp.college LIKE ? OR d.name LIKE ? OR b.name LIKE ?)';
      const like = `%${search.trim()}%`;
      params.push(like, like, like, like, like, like);
    }
    if (domain_id) {
      sql += ' AND (sp.domain_id = ? OR sp.preferred_domain_id = ?)';
      params.push(Number(domain_id), Number(domain_id));
    }
    if (college) {
      sql += ' AND sp.college LIKE ?';
      params.push(`%${college}%`);
    }
    if (duration_label) {
      sql += ' AND sp.duration_label = ?';
      params.push(duration_label);
    } else if (duration_months) {
      sql += ' AND sp.duration_months = ?';
      params.push(Number(duration_months));
    }
    if (internship_type) {
      sql += ' AND sp.internship_type = ?';
      params.push(internship_type);
    }
    if (status) {
      sql += ' AND u.status = ?';
      params.push(status);
    }
    if (batch_id) {
      sql += ' AND sp.batch_id = ?';
      params.push(Number(batch_id));
    }

    sql += ' ORDER BY u.created_at DESC';
    const students = await query(sql, params);

    const allLetters = await query(
      'SELECT id, student_id, type, ref_no, assigned_to_student FROM letters WHERE deleted_at IS NULL'
    );
    const letterMap = {};
    for (const l of allLetters) {
      if (!letterMap[l.student_id]) letterMap[l.student_id] = {};
      letterMap[l.student_id][l.type] = l;
    }

    const enriched = students.map((s) => ({
      ...s,
      attendance_percent:
        s.total_sessions > 0 ? Math.min(100, Math.round((s.present_count / s.total_sessions) * 100)) : 0,
      letters: letterMap[s.id] || {},
    }));

    res.json({ students: enriched });
  } catch (err) {
    console.error('listStudents error:', err);
    res.status(500).json({ error: 'Failed to load students' });
  }
}

async function getStudentDetail(req, res) {
  try {
    const studentId = Number(req.params.id);
    const rows = await query(
      `SELECT u.id, u.name, u.email, u.mobile, u.status, u.avatar_url, DATE_FORMAT(u.dob, '%Y-%m-%d') AS dob, u.created_at,
              sp.*, d.name AS domain_name, pd.name AS preferred_domain_name,
              b.name AS batch_name, rb.name AS requested_batch_name,
              t.name AS mentor_name, t.email AS mentor_email, t.mobile AS mentor_mobile
       FROM users u
       JOIN student_profiles sp ON sp.user_id = u.id
       LEFT JOIN domains d ON d.id = sp.domain_id
       LEFT JOIN domains pd ON pd.id = sp.preferred_domain_id
       LEFT JOIN batches b ON b.id = sp.batch_id
       LEFT JOIN batches rb ON rb.id = sp.requested_batch_id
       LEFT JOIN users t ON t.id = b.teacher_id
       WHERE u.id = ? AND u.role = 'student'`,
      [studentId]
    );
    if (!rows.length) return res.status(404).json({ error: 'Student not found' });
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
      [studentId, studentId, studentId, student.batch_id || -1]
    );

    const submissions = await query(
      `SELECT t.title, t.max_marks, ts.status, ts.marks, ts.remark, ts.submitted_at, ts.submission_link, ts.file_path, ts.file_name
       FROM task_submissions ts
       JOIN tasks t ON t.id = ts.task_id
       WHERE ts.student_id = ?
       ORDER BY ts.submitted_at DESC`,
      [studentId]
    );

    const demos = await query(
      `SELECT d.*, u.name AS mentor_name
       FROM demos d
       LEFT JOIN users u ON u.id = d.teacher_id
       WHERE d.student_id = ?
       ORDER BY d.scheduled_at DESC`,
      [studentId]
    );

    const letters = await query(
      `SELECT l.*, u.name AS generated_by_name
       FROM letters l
       LEFT JOIN users u ON u.id = l.generated_by
       WHERE l.student_id = ? AND l.deleted_at IS NULL
       ORDER BY l.generated_at DESC`,
      [studentId]
    );

    const activeDomains = await query(
      'SELECT id, name FROM domains WHERE active = 1 AND deleted_at IS NULL ORDER BY name ASC'
    );
    const batches = await query(
      'SELECT id, name, type, duration_label, duration_months, start_date, end_date, domain_id FROM batches WHERE deleted_at IS NULL ORDER BY start_date DESC, name ASC'
    );
    const feeData = await fetchStudentWithFeeData(studentId);

    res.json({
      student,
      attendanceRows,
      submissions,
      demos,
      letters,
      activeDomains,
      batches,
      canAssignLetters: true,
      canViewFees: true,
      feeSummary: feeData?.student || null,
      feePayments: feeData?.payments || [],
    });
  } catch (err) {
    console.error('getStudentDetail error:', err);
    res.status(500).json({ error: 'Failed to load student details' });
  }
}

async function approveStudent(req, res) {
  const conn = await getPool().getConnection();
  try {
    const studentId = Number(req.params.id);
    const { domain_id, batch_id, start_date, status, auto_assign_offer } = req.body;

    const [users] = await conn.query("SELECT * FROM users WHERE id = ? AND role = 'student'", [studentId]);
    if (!users.length) return res.status(404).json({ error: 'Student not found' });

    const [profs] = await conn.query('SELECT * FROM student_profiles WHERE user_id = ?', [studentId]);
    const prof = profs[0];

    const chosenBatchId = batch_id || prof.requested_batch_id || null;
    let assignedDomainId = domain_id ? Number(domain_id) : prof.preferred_domain_id;
    let startDate = start_date || null;
    let endDate = null;
    let durationLabel = prof.duration_label || `${prof.duration_months} Months`;
    let durationMonths = prof.duration_months;

    if (chosenBatchId) {
      const [batches] = await conn.query('SELECT * FROM batches WHERE id = ?', [Number(chosenBatchId)]);
      if (!batches.length) return res.status(404).json({ error: 'Selected batch not found' });
      const b = batches[0];
      const [bdRows] = await conn.query('SELECT domain_id FROM batch_domains WHERE batch_id = ?', [b.id]);
      const allowedDoms = new Set(bdRows.length ? bdRows.map((r) => Number(r.domain_id)) : [Number(b.domain_id)]);
      if (domain_id) {
        assignedDomainId = Number(domain_id);
      } else if (prof.preferred_domain_id && allowedDoms.has(Number(prof.preferred_domain_id))) {
        assignedDomainId = Number(prof.preferred_domain_id);
      } else {
        assignedDomainId = b.domain_id;
      }
      startDate = startDate || b.start_date;
      endDate = b.end_date;
      durationLabel = b.duration_label || `${b.duration_months} Months`;
      durationMonths = b.duration_months;
    } else if (startDate) {
      endDate = computeEndDate(startDate, durationLabel);
    }

    const nextStatus = status && ['approved', 'active'].includes(status) ? status : 'approved';

    await conn.beginTransaction();
    await conn.query('UPDATE users SET status = ? WHERE id = ?', [nextStatus, studentId]);
    await conn.query(
      `UPDATE student_profiles
       SET domain_id = ?, batch_id = ?, start_date = ?, end_date = ?,
           duration_label = ?, duration_months = ?, rejection_reason = NULL
       WHERE user_id = ?`,
      [assignedDomainId, chosenBatchId ? Number(chosenBatchId) : null, startDate, endDate, durationLabel, durationMonths, studentId]
    );
    await conn.commit();

    await createNotification({
      userId: studentId,
      title: 'Application Approved!',
      message: `Welcome to KairoEdge IMS! Your internship status is now ${nextStatus.toUpperCase()}.`,
      type: 'approval',
    });

    await logAudit({
      user: req.user,
      action: 'APPROVE_STUDENT',
      entityType: 'user',
      entityId: studentId,
      details: { batch_id: chosenBatchId, domain_id: assignedDomainId, status: nextStatus },
      req,
    });

    if (auto_assign_offer) {
      const { ensureLetterRecord } = require('../services/letterService');
      await ensureLetterRecord({
        studentId,
        type: 'offer',
        generatedBy: req.user.id,
        assignToStudent: true,
        incrementDownload: false,
      }).catch(() => {});
    }

    res.json({ message: 'Student approved and batch allocated successfully' });
  } catch (err) {
    await conn.rollback().catch(() => {});
    console.error('approveStudent error:', err);
    res.status(500).json({ error: 'Failed to approve student' });
  } finally {
    conn.release();
  }
}

async function rejectStudent(req, res) {
  try {
    const studentId = Number(req.params.id);
    const { reason } = req.body;
    await query("UPDATE users SET status = 'rejected' WHERE id = ? AND role = 'student'", [studentId]);
    await query('UPDATE student_profiles SET rejection_reason = ? WHERE user_id = ?', [
      reason || 'Application did not meet current batch criteria',
      studentId,
    ]);
    await logAudit({
      user: req.user,
      action: 'REJECT_STUDENT',
      entityType: 'user',
      entityId: studentId,
      details: { reason },
      req,
    });
    res.json({ message: 'Student application rejected' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to reject student' });
  }
}

async function updateStudent(req, res) {
  try {
    const studentId = Number(req.params.id);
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
      new_password,
      dob,
    } = req.body;

    if (status && !['pending', 'approved', 'active', 'completed', 'rejected', 'disabled'].includes(status)) {
      return res.status(400).json({ error: 'Invalid student status' });
    }

    let nextPasswordHash = null;
    if (new_password !== undefined && String(new_password).trim() !== '') {
      const cleanNewPwd = String(new_password).trim();
      if (cleanNewPwd.length < 6) {
        return res.status(400).json({ error: 'New password must be at least 6 characters' });
      }
      nextPasswordHash = await bcrypt.hash(cleanNewPwd, 10);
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
           avatar_url = COALESCE(?, avatar_url),
           password_hash = COALESCE(?, password_hash)
       WHERE id = ? AND role = 'student'`,
      [
        name ? name.trim() : null,
        cleanEmail,
        cleanMobile,
        status || null,
        ...(hasDobField ? [cleanDob] : []),
        passportPath,
        nextPasswordHash,
        studentId,
      ]
    );

    const hasBatchField = batch_id !== undefined;
    const numericBatchId = batch_id === '' || batch_id === null || batch_id === undefined ? null : Number(batch_id);
    let batchRow = null;
    if (numericBatchId) {
      const bRows = await query('SELECT * FROM batches WHERE id = ? AND deleted_at IS NULL', [numericBatchId]);
      if (bRows.length) batchRow = bRows[0];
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
           batch_id = ${hasBatchField ? '?' : 'batch_id'},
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
        ...(hasBatchField ? [numericBatchId] : []),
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
      action: 'UPDATE_STUDENT',
      entityType: 'user',
      entityId: studentId,
      details: { status, batch_id, domain_id },
      req,
    });

    res.json({ message: 'Student record updated' });
  } catch (err) {
    console.error('updateStudent error:', err);
    res.status(500).json({ error: 'Failed to update student' });
  }
}

async function listDomains(req, res) {
  try {
    const activeOnly = req.query.active_only === '1' || req.query.active_only === 'true';
    const domains = await query(`
      SELECT d.*,
             (SELECT COUNT(DISTINCT su.id) FROM student_profiles sp JOIN users su ON su.id = sp.user_id WHERE COALESCE(sp.domain_id, sp.preferred_domain_id) = d.id AND su.role = 'student' AND su.deleted_at IS NULL) AS student_count,
             (SELECT COUNT(*) FROM batches b WHERE b.domain_id = d.id AND b.deleted_at IS NULL) AS batch_count
      FROM domains d
      WHERE d.deleted_at IS NULL ${activeOnly ? 'AND d.active = 1' : ''}
      ORDER BY d.name ASC
    `);
    res.json({ domains });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch domains' });
  }
}

async function createDomain(req, res) {
  try {
    const { name, description } = req.body;
    if (!name || !name.trim()) return res.status(400).json({ error: 'Domain name is required' });
    const result = await query('INSERT INTO domains (name, description, active) VALUES (?, ?, 1)', [
      name.trim(),
      description || null,
    ]);
    await logAudit({
      user: req.user,
      action: 'CREATE_DOMAIN',
      entityType: 'domain',
      entityId: result.insertId,
      details: { name: name.trim() },
      req,
    });
    delCache('public_meta');
    res.status(201).json({ id: result.insertId, message: 'Domain created' });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Domain already exists' });
    }
    res.status(500).json({ error: 'Failed to create domain' });
  }
}

async function updateDomain(req, res) {
  try {
    const domainId = Number(req.params.id);
    const { name, description, active } = req.body;
    await query(
      `UPDATE domains
       SET name = COALESCE(?, name),
           description = COALESCE(?, description),
           active = COALESCE(?, active)
       WHERE id = ?`,
      [name ? name.trim() : null, description ?? null, active !== undefined ? (active ? 1 : 0) : null, domainId]
    );
    await logAudit({
      user: req.user,
      action: 'UPDATE_DOMAIN',
      entityType: 'domain',
      entityId: domainId,
      details: { name, active },
      req,
    });
    delCache('public_meta');
    res.json({ message: 'Domain updated' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update domain' });
  }
}

async function syncBatchDomains(batchId, domainIds, primaryDomainId) {
  const cleanIds = Array.from(
    new Set(
      (Array.isArray(domainIds) && domainIds.length ? domainIds : primaryDomainId ? [primaryDomainId] : [])
        .map((x) => Number(x))
        .filter((x) => Number.isFinite(x) && x > 0)
    )
  );
  if (!cleanIds.length) return;
  await query('DELETE FROM batch_domains WHERE batch_id = ?', [batchId]);
  for (const dId of cleanIds) {
    await query('INSERT IGNORE INTO batch_domains (batch_id, domain_id) VALUES (?, ?)', [batchId, dId]);
  }
}

async function attachDomainsToBatches(batches) {
  if (!batches.length) return [];
  const ids = batches.map((b) => b.id);
  const placeholders = ids.map(() => '?').join(',');
  const bdRows = await query(
    `SELECT bd.batch_id, d.id, d.name
     FROM batch_domains bd
     JOIN domains d ON d.id = bd.domain_id
     WHERE bd.batch_id IN (${placeholders}) AND d.active = 1 AND d.deleted_at IS NULL
     ORDER BY d.name ASC`,
    ids
  );
  const map = {};
  for (const r of bdRows) {
    if (!map[r.batch_id]) map[r.batch_id] = [];
    map[r.batch_id].push({ id: r.id, name: r.name });
  }
  return batches.map((b) => {
    const doms = map[b.id]?.length
      ? map[b.id]
      : b.domain_id && b.domain_name
      ? [{ id: b.domain_id, name: b.domain_name }]
      : [];
    return {
      ...b,
      domains: doms,
      domain_ids: doms.map((x) => x.id),
      domain_names: doms.map((x) => x.name).join(', '),
    };
  });
}

async function syncBatchTeachers(batchId, teacherIds, primaryTeacherId) {
  const cleanIds = Array.from(
    new Set(
      (Array.isArray(teacherIds) ? teacherIds : primaryTeacherId ? [primaryTeacherId] : [])
        .map((x) => Number(x))
        .filter((x) => Number.isFinite(x) && x > 0)
    )
  );
  await query('DELETE FROM batch_teachers WHERE batch_id = ?', [batchId]);
  for (const tId of cleanIds) {
    await query('INSERT IGNORE INTO batch_teachers (batch_id, teacher_id) VALUES (?, ?)', [batchId, tId]);
  }
  const firstId = cleanIds[0] || null;
  await query('UPDATE batches SET teacher_id = ? WHERE id = ?', [firstId, batchId]);
}

async function attachTeachersToBatches(batches) {
  if (!batches.length) return [];
  const ids = batches.map((b) => b.id);
  const placeholders = ids.map(() => '?').join(',');
  const btRows = await query(
    `SELECT bt.batch_id, u.id, u.name, u.email
     FROM batch_teachers bt
     JOIN users u ON u.id = bt.teacher_id
     WHERE bt.batch_id IN (${placeholders}) AND u.role = 'teacher' AND u.deleted_at IS NULL
     ORDER BY u.name ASC`,
    ids
  );
  const map = {};
  for (const r of btRows) {
    if (!map[r.batch_id]) map[r.batch_id] = [];
    map[r.batch_id].push({ id: r.id, name: r.name, email: r.email });
  }
  return batches.map((b) => {
    const list = map[b.id]?.length
      ? map[b.id]
      : b.teacher_id && b.teacher_name
      ? [{ id: b.teacher_id, name: b.teacher_name, email: b.teacher_email || '' }]
      : [];
    return {
      ...b,
      teachers: list,
      teacher_ids: list.map((x) => x.id),
      teacher_names: list.map((x) => x.name).join(', '),
      teacher_name: list.length ? list.map((x) => x.name).join(', ') : b.teacher_name || null,
    };
  });
}

async function listBatches(req, res) {
  try {
    await syncExpiredBatches(query);
    const raw = await query(`
      SELECT b.*, d.name AS domain_name, u.name AS teacher_name, u.email AS teacher_email,
             (SELECT COUNT(DISTINCT su.id) FROM student_profiles sp JOIN users su ON su.id = sp.user_id WHERE sp.batch_id = b.id AND su.role = 'student' AND su.deleted_at IS NULL) AS student_count,
             (SELECT id FROM attendance_sessions s WHERE s.batch_id = b.id AND s.is_active = 1 AND NOW() BETWEEN s.open_from AND s.open_to ORDER BY s.created_at DESC LIMIT 1) AS live_session_id
      FROM batches b
      LEFT JOIN domains d ON d.id = b.domain_id
      LEFT JOIN users u ON u.id = b.teacher_id
      WHERE b.deleted_at IS NULL
      ORDER BY b.created_at DESC
    `);
    const withDomains = await attachDomainsToBatches(raw);
    const batches = await attachTeachersToBatches(withDomains);
    res.json({ batches });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load internships' });
  }
}

async function getBatchWorkspace(req, res) {
  try {
    await syncExpiredBatches(query);
    const batchId = Number(req.params.id);
    const bRows = await query(
      `SELECT b.*, d.name AS domain_name, u.name AS teacher_name, u.email AS teacher_email
       FROM batches b
       LEFT JOIN domains d ON d.id = b.domain_id
       LEFT JOIN users u ON u.id = b.teacher_id
       WHERE b.id = ? AND b.deleted_at IS NULL`,
      [batchId]
    );
    if (!bRows.length) return res.status(404).json({ error: 'Internship not found' });

    const students = await query(
      `SELECT u.id, u.name, u.email, u.mobile, u.status, u.avatar_url,
              sp.college, sp.course, sp.year, sp.internship_type, sp.duration_label,
              sp.passport_photo_path,
              (SELECT COUNT(DISTINCT s.session_date) FROM attendance_records ar JOIN attendance_sessions s ON s.id = ar.session_id WHERE ar.student_id = u.id AND ar.status = 'Present') AS present_count,
              (SELECT COUNT(DISTINCT s.session_date) FROM attendance_sessions s WHERE s.batch_id = sp.batch_id AND (s.open_to <= NOW() OR EXISTS (SELECT 1 FROM attendance_records ar2 WHERE ar2.session_id = s.id AND ar2.student_id = u.id))) AS total_sessions
       FROM users u
       JOIN student_profiles sp ON sp.user_id = u.id
       WHERE sp.batch_id = ? AND u.role = 'student' AND u.deleted_at IS NULL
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
    console.error('getBatchWorkspace error:', err);
    res.status(500).json({ error: 'Failed to load batch details' });
  }
}

async function createBatch(req, res) {
  try {
    const { name, domain_id, domain_ids, type, duration_label, duration_months, start_date, end_date, teacher_id, teacher_ids, status, registration_open, original_fee, default_fee, description } = req.body;
    const hasTeacherArray = Array.isArray(teacher_ids);
    const pickedTeacherIds = hasTeacherArray
      ? teacher_ids.map(Number).filter(Boolean)
      : teacher_id
      ? [Number(teacher_id)]
      : [];
    const primaryTeacherId = pickedTeacherIds[0] || (teacher_id ? Number(teacher_id) : null);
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
    const parsedPayable = Math.max(0, Number(default_fee || 0) || 0);
    const parsedOriginal = Math.max(parsedPayable, Number(original_fee || parsedPayable) || 0);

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
        primaryTeacherId,
        regOpen,
        parsedOriginal,
        parsedPayable,
        description || null,
        status || 'active',
      ]
    );
    await syncBatchDomains(resIns.insertId, pickedDomainIds, primaryDomainId);
    await syncBatchTeachers(resIns.insertId, pickedTeacherIds, primaryTeacherId);

    await logAudit({
      user: req.user,
      action: 'CREATE_BATCH',
      entityType: 'batch',
      entityId: resIns.insertId,
      details: { name: name.trim(), type, domain_ids: pickedDomainIds, duration_label: label, registration_open: regOpen },
      req,
    });
    delCache('public_meta');
    res.status(201).json({ id: resIns.insertId, message: 'Internship created successfully' });
  } catch (err) {
    console.error('createBatch error:', err);
    res.status(500).json({ error: 'Failed to create internship' });
  }
}

async function updateBatch(req, res) {
  try {
    const batchId = Number(req.params.id);
    const { name, domain_id, domain_ids, type, duration_label, duration_months, start_date, end_date, teacher_id, teacher_ids, status, registration_open, original_fee, default_fee, description } = req.body;
    const hasTeacherArray = Array.isArray(teacher_ids);
    const pickedTeacherIds = hasTeacherArray
      ? teacher_ids.map(Number).filter(Boolean)
      : teacher_id
      ? [Number(teacher_id)]
      : [];
    const primaryTeacherId = pickedTeacherIds[0] || (teacher_id ? Number(teacher_id) : null);
    const pickedDomainIds = Array.isArray(domain_ids) && domain_ids.length
      ? domain_ids.map(Number).filter(Boolean)
      : domain_id
      ? [Number(domain_id)]
      : null;
    const primaryDomainId = pickedDomainIds ? pickedDomainIds[0] : null;
    const label = duration_label || (duration_months ? `${duration_months} Months` : null);
    const months = label ? durationLabelToMonths(label) : null;
    const computedEnd = end_date || (start_date && label ? computeEndDate(start_date, label) : null);
    const parsedFee =
      default_fee !== undefined && default_fee !== '' && default_fee !== null
        ? Math.max(0, Number(default_fee) || 0)
        : null;
    const parsedOrig =
      original_fee !== undefined && original_fee !== '' && original_fee !== null
        ? Math.max(parsedFee ?? 0, Number(original_fee) || 0)
        : null;

    await query(
      `UPDATE batches
       SET name = COALESCE(?, name),
           domain_id = COALESCE(?, domain_id),
           type = COALESCE(?, type),
           duration_months = COALESCE(?, duration_months),
           duration_label = COALESCE(?, duration_label),
           start_date = COALESCE(?, start_date),
           end_date = COALESCE(?, end_date),
           teacher_id = ?,
           registration_open = COALESCE(?, registration_open),
           original_fee = COALESCE(?, original_fee),
           default_fee = COALESCE(?, default_fee),
           description = COALESCE(?, description),
           status = COALESCE(?, status)
       WHERE id = ?`,
      [
        name ? name.trim() : null,
        primaryDomainId,
        type || null,
        months,
        label,
        start_date || null,
        computedEnd,
        primaryTeacherId,
        registration_open !== undefined ? (registration_open ? 1 : 0) : null,
        parsedOrig,
        parsedFee,
        description ?? null,
        status || null,
        batchId,
      ]
    );
    if (pickedDomainIds) {
      await syncBatchDomains(batchId, pickedDomainIds, primaryDomainId);
    }
    if (hasTeacherArray || teacher_id !== undefined) {
      await syncBatchTeachers(batchId, pickedTeacherIds, primaryTeacherId);
    }

    // Keep allocated students in sync when batch start/end dates or duration change
    if (start_date || computedEnd || label || type) {
      await query(
        `UPDATE student_profiles
         SET start_date = COALESCE(?, start_date),
             end_date = COALESCE(?, end_date),
             duration_label = COALESCE(?, duration_label),
             duration_months = COALESCE(?, duration_months),
             internship_type = COALESCE(?, internship_type)
         WHERE batch_id = ?`,
        [start_date || null, computedEnd, label, months, type || null, batchId]
      );
    }

    await logAudit({
      user: req.user,
      action: 'UPDATE_BATCH',
      entityType: 'batch',
      entityId: batchId,
      details: { name, domain_ids: pickedDomainIds, teacher_id, status, registration_open },
      req,
    });
    delCache('public_meta');
    res.json({ message: 'Internship updated successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update internship' });
  }
}

async function moveStudentBatch(req, res) {
  try {
    const { student_id, batch_id } = req.body;
    const batches = await query('SELECT * FROM batches WHERE id = ?', [Number(batch_id)]);
    if (!batches.length) return res.status(404).json({ error: 'Target batch not found' });
    const b = batches[0];

    await query(
      `UPDATE student_profiles
       SET batch_id = ?, domain_id = ?, internship_type = ?, duration_months = ?, duration_label = ?,
           start_date = COALESCE(start_date, ?), end_date = COALESCE(end_date, ?)
       WHERE user_id = ?`,
      [b.id, b.domain_id, b.type, b.duration_months, b.duration_label, b.start_date, b.end_date, Number(student_id)]
    );

    await logAudit({
      user: req.user,
      action: 'MOVE_STUDENT_BATCH',
      entityType: 'user',
      entityId: student_id,
      details: { batch_id: b.id, batch_name: b.name },
      req,
    });
    res.json({ message: `Student moved to batch ${b.name}` });
  } catch (err) {
    res.status(500).json({ error: 'Failed to move student' });
  }
}

async function listTeachers(req, res) {
  try {
    const teachers = await query(`
      SELECT u.id, u.name, u.email, u.mobile, u.status, u.designation, u.department, u.permissions, u.created_at
      FROM users u
      WHERE u.role = 'teacher' AND u.deleted_at IS NULL
      ORDER BY u.name ASC
    `);
    const ids = teachers.map((t) => t.id);
    const batchMap = await getTeacherBatchesMap(query, ids);
    res.json({
      teachers: teachers.map((t) => {
        const bList = batchMap[t.id] || [];
        return {
          ...t,
          permissions: parseTeacherPermissions(t.permissions),
          assigned_batches: bList,
          batch_ids: bList.map((b) => b.id),
          batch_names: bList.map((b) => b.name).join(', '),
          batch_count: bList.length,
        };
      }),
    });
  } catch (err) {
    console.error('listTeachers error:', err);
    res.status(500).json({ error: 'Failed to load teachers' });
  }
}

async function createTeacher(req, res) {
  try {
    const { name, email, mobile, password, designation, department, permissions, batch_ids } = req.body;
    if (!name || !email || !mobile || !password || password.length < 8) {
      return res.status(400).json({ error: 'Name, email, 10-digit mobile, and password (min 8 chars) are required' });
    }
    const cleanMobile = String(mobile).replace(/\D/g, '');
    if (!/^\d{10}$/.test(cleanMobile)) {
      return res.status(400).json({ error: 'Mobile must be 10 digits' });
    }
    const perms = permissions ? { ...DEFAULT_TEACHER_PERMISSIONS, ...permissions } : DEFAULT_TEACHER_PERMISSIONS;
    const hash = await bcrypt.hash(password, 10);
    const resIns = await query(
      `INSERT INTO users (role, name, email, mobile, password_hash, status, designation, department, permissions)
       VALUES ('teacher', ?, ?, ?, ?, 'active', ?, ?, ?)`,
      [
        name.trim(),
        email.trim().toLowerCase(),
        cleanMobile,
        hash,
        designation || 'Technical Mentor',
        department || 'Engineering & Training',
        JSON.stringify(perms),
      ]
    );
    if (Array.isArray(batch_ids) && batch_ids.length) {
      await syncTeacherBatches(query, resIns.insertId, batch_ids);
    }
    await logAudit({
      user: req.user,
      action: 'CREATE_TEACHER',
      entityType: 'user',
      entityId: resIns.insertId,
      details: { email: email.trim().toLowerCase(), permissions: perms, batch_ids: batch_ids || [] },
      req,
    });
    res.status(201).json({ id: resIns.insertId, message: 'Teacher/Mentor account created & assigned to selected internships!' });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Email or mobile already registered' });
    }
    res.status(500).json({ error: 'Failed to create teacher' });
  }
}

async function updateTeacherPermissions(req, res) {
  try {
    const id = Number(req.params.id);
    const { permissions, designation, department, status, batch_ids } = req.body;
    const rows = await query("SELECT permissions FROM users WHERE id = ? AND role = 'teacher'", [id]);
    if (!rows.length) return res.status(404).json({ error: 'Teacher not found' });

    const merged = permissions
      ? JSON.stringify({ ...parseTeacherPermissions(rows[0].permissions), ...permissions })
      : null;

    await query(
      `UPDATE users
       SET permissions = COALESCE(?, permissions),
           designation = COALESCE(?, designation),
           department = COALESCE(?, department),
           status = COALESCE(?, status)
       WHERE id = ? AND role = 'teacher'`,
      [merged, designation ?? null, department ?? null, status || null, id]
    );

    if (Array.isArray(batch_ids)) {
      await syncTeacherBatches(query, id, batch_ids);
    }

    await logAudit({
      user: req.user,
      action: 'UPDATE_TEACHER_PERMISSIONS',
      entityType: 'user',
      entityId: id,
      details: { permissions, status, batch_ids },
      req,
    });
    res.json({ message: 'Teacher permissions updated' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update teacher permissions' });
  }
}

async function toggleTeacherStatus(req, res) {
  try {
    const id = Number(req.params.id);
    const { status } = req.body;
    if (!['active', 'disabled'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }
    await query("UPDATE users SET status = ? WHERE id = ? AND role = 'teacher'", [status, id]);
    await logAudit({
      user: req.user,
      action: 'UPDATE_TEACHER_STATUS',
      entityType: 'user',
      entityId: id,
      details: { status },
      req,
    });
    res.json({ message: `Teacher status updated to ${status}` });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update teacher status' });
  }
}

async function listAnnouncements(req, res) {
  try {
    const rows = await query(`
      SELECT a.*, u.name AS author_name, b.name AS batch_name, d.name AS domain_name
      FROM announcements a
      LEFT JOIN users u ON u.id = a.created_by
      LEFT JOIN batches b ON b.id = a.batch_id
      LEFT JOIN domains d ON d.id = a.domain_id
      WHERE a.deleted_at IS NULL
      ORDER BY a.created_at DESC
    `);
    res.json({ announcements: rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load announcements' });
  }
}

async function createAnnouncement(req, res) {
  try {
    const { title, message, target_role, internship_type, batch_id, domain_id } = req.body;
    if (!title || !message) {
      return res.status(400).json({ error: 'Title and message are required' });
    }
    const resIns = await query(
      `INSERT INTO announcements (title, message, target_role, internship_type, batch_id, domain_id, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        title.trim(),
        message.trim(),
        target_role || 'all',
        internship_type || 'all',
        batch_id ? Number(batch_id) : null,
        domain_id ? Number(domain_id) : null,
        req.user.id,
      ]
    );
    await logAudit({
      user: req.user,
      action: 'CREATE_ANNOUNCEMENT',
      entityType: 'announcement',
      entityId: resIns.insertId,
      details: { title: title.trim(), target_role, internship_type },
      req,
    });
    res.status(201).json({ id: resIns.insertId, message: 'Announcement published' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to publish announcement' });
  }
}

async function deleteAnnouncement(req, res) {
  try {
    const id = Number(req.params.id);
    const rows = await query('SELECT id, title FROM announcements WHERE id = ? AND deleted_at IS NULL', [id]);
    if (!rows.length) return res.status(404).json({ error: 'Announcement not found' });
    await query('UPDATE announcements SET deleted_at = NOW() WHERE id = ?', [id]);
    await logAudit({
      user: req.user,
      action: 'ANNOUNCEMENT_MOVED_TO_RECYCLE_BIN',
      entityType: 'announcement',
      entityId: id,
      details: { title: rows[0].title },
      req,
    });
    res.json({ message: 'Announcement moved to Recycle Bin' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to remove announcement' });
  }
}

async function toggleStudentStatus(req, res) {
  try {
    const id = Number(req.params.id);
    const { status } = req.body;
    if (!['active', 'approved', 'disabled', 'completed'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }
    const rows = await query("SELECT id, name FROM users WHERE id = ? AND role = 'student' AND deleted_at IS NULL", [id]);
    if (!rows.length) return res.status(404).json({ error: 'Student not found' });
    await query('UPDATE users SET status = ? WHERE id = ?', [status, id]);
    await logAudit({
      user: req.user,
      action: 'STUDENT_PANEL_STATUS_CHANGED',
      entityType: 'student',
      entityId: id,
      details: { name: rows[0].name, status },
      req,
    });
    res.json({ message: status === 'disabled' ? 'Student panel disabled' : `Student panel set to ${status}` });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update student status' });
  }
}

async function softDeleteStudent(req, res) {
  try {
    const id = Number(req.params.id);
    const rows = await query("SELECT id, name FROM users WHERE id = ? AND role = 'student' AND deleted_at IS NULL", [id]);
    if (!rows.length) return res.status(404).json({ error: 'Student not found' });
    await query('UPDATE users SET deleted_at = NOW() WHERE id = ?', [id]);
    await logAudit({
      user: req.user,
      action: 'STUDENT_MOVED_TO_RECYCLE_BIN',
      entityType: 'student',
      entityId: id,
      details: { name: rows[0].name },
      req,
    });
    res.json({ message: 'Student moved to Recycle Bin' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete student' });
  }
}

async function softDeleteDomain(req, res) {
  try {
    const id = Number(req.params.id);
    const rows = await query('SELECT id, name FROM domains WHERE id = ? AND deleted_at IS NULL', [id]);
    if (!rows.length) return res.status(404).json({ error: 'Domain not found' });
    await query('UPDATE domains SET deleted_at = NOW() WHERE id = ?', [id]);
    await logAudit({
      user: req.user,
      action: 'DOMAIN_MOVED_TO_RECYCLE_BIN',
      entityType: 'domain',
      entityId: id,
      details: { name: rows[0].name },
      req,
    });
    delCache('public_meta');
    res.json({ message: 'Domain moved to Recycle Bin' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete domain' });
  }
}

async function softDeleteBatch(req, res) {
  try {
    const id = Number(req.params.id);
    const rows = await query('SELECT id, name FROM batches WHERE id = ? AND deleted_at IS NULL', [id]);
    if (!rows.length) return res.status(404).json({ error: 'Internship not found' });
    await query('UPDATE batches SET deleted_at = NOW() WHERE id = ?', [id]);
    await logAudit({
      user: req.user,
      action: 'INTERNSHIP_MOVED_TO_RECYCLE_BIN',
      entityType: 'internship',
      entityId: id,
      details: { name: rows[0].name },
      req,
    });
    delCache('public_meta');
    res.json({ message: 'Internship moved to Recycle Bin' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete internship' });
  }
}

async function softDeleteTeacher(req, res) {
  try {
    const id = Number(req.params.id);
    const rows = await query("SELECT id, name FROM users WHERE id = ? AND role = 'teacher' AND deleted_at IS NULL", [id]);
    if (!rows.length) return res.status(404).json({ error: 'Teacher not found' });
    await query('UPDATE users SET deleted_at = NOW() WHERE id = ?', [id]);
    await logAudit({
      user: req.user,
      action: 'TEACHER_MOVED_TO_RECYCLE_BIN',
      entityType: 'teacher',
      entityId: id,
      details: { name: rows[0].name },
      req,
    });
    res.json({ message: 'Teacher moved to Recycle Bin' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete teacher' });
  }
}

async function resetStudentPassword(req, res) {
  try {
    const studentId = Number(req.params.id);
    const cleanNewPwd = String(req.body?.newPassword || req.body?.password || '').trim();
    if (cleanNewPwd.length < 6 || cleanNewPwd.length > 128) {
      return res.status(400).json({ error: 'New password must be between 6 and 128 characters' });
    }

    const rows = await query(
      "SELECT id, name, email FROM users WHERE id = ? AND role = 'student' AND deleted_at IS NULL",
      [studentId]
    );
    if (!rows.length) {
      return res.status(404).json({ error: 'Student not found' });
    }

    const hash = await bcrypt.hash(cleanNewPwd, 10);
    await query('UPDATE users SET password_hash = ? WHERE id = ?', [hash, studentId]);

    await createNotification({
      userId: studentId,
      title: 'Portal Password Updated',
      message: 'Your KairoEdge IMS password was updated by Administration. You can now sign in with your new password.',
      type: 'security',
    });

    await logAudit({
      user: req.user,
      action: 'RESET_STUDENT_PASSWORD',
      entityType: 'user',
      entityId: studentId,
      details: { studentName: rows[0].name, email: rows[0].email },
      req,
    });

    res.json({ message: `Password updated for ${rows[0].name}` });
  } catch (err) {
    console.error('resetStudentPassword error:', err);
    res.status(500).json({ error: 'Failed to update student password' });
  }
}

module.exports = {
  getAdminDashboard,
  listStudents,
  getStudentDetail,
  approveStudent,
  rejectStudent,
  updateStudent,
  resetStudentPassword,
  toggleStudentStatus,
  softDeleteStudent,
  listDomains,
  createDomain,
  updateDomain,
  softDeleteDomain,
  listBatches,
  getBatchWorkspace,
  createBatch,
  updateBatch,
  softDeleteBatch,
  moveStudentBatch,
  listTeachers,
  createTeacher,
  updateTeacherPermissions,
  toggleTeacherStatus,
  softDeleteTeacher,
  listAnnouncements,
  createAnnouncement,
  deleteAnnouncement,
};

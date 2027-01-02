const archiver = require('archiver');
const { query } = require('../config/db');
const { logAudit, createNotification } = require('../utils/audit');
const { sanitizeFilename, parseTeacherPermissions } = require('../utils/helpers');
const {
  TITLE_MAP,
  ensureLetterRecord,
  syncStudentCompletionStatus,
  generateLetterPDFBuffer,
  generateLetterDOCXBuffer,
  getStudentLetterContext,
} = require('../services/letterService');

function resolveVerifyBaseUrl(req) {
  const origin = req.headers.origin;
  if (origin && /^https?:\/\//i.test(origin)) {
    return `${origin.replace(/\/+$/, '')}/verify`;
  }
  return process.env.PUBLIC_VERIFY_URL || 'http://localhost:5173/verify';
}

async function assertTeacherCanAssign(user, studentIds = null) {
  if (user.role !== 'teacher') return true;
  const rows = await query('SELECT permissions FROM users WHERE id = ?', [user.id]);
  const perms = parseTeacherPermissions(rows[0]?.permissions);
  if (!perms.can_assign_letters) {
    throw Object.assign(new Error('You do not have permission to assign letters. Contact Admin.'), {
      statusCode: 403,
    });
  }
  if (Array.isArray(studentIds) && studentIds.length) {
    const placeholders = studentIds.map(() => '?').join(',');
    const allowed = await query(
      `SELECT sp.user_id
       FROM student_profiles sp
       JOIN batches b ON b.id = sp.batch_id
       WHERE (b.teacher_id = ? OR EXISTS (SELECT 1 FROM batch_teachers bt WHERE bt.batch_id = b.id AND bt.teacher_id = ?))
         AND sp.user_id IN (${placeholders})`,
      [user.id, user.id, ...studentIds]
    );
    const allowedSet = new Set(allowed.map((r) => r.user_id));
    return studentIds.filter((id) => allowedSet.has(id));
  }
  return true;
}

async function getLetterTemplates() {
  const rows = await query('SELECT * FROM letter_templates');
  return Object.fromEntries(rows.map((r) => [r.type, r]));
}

async function listLettersRegister(req, res) {
  try {
    if (req.user.role === 'teacher') {
      await assertTeacherCanAssign(req.user);
    }
    const { type, from_date, to_date, search } = req.query;
    let sql = `
      SELECT l.*, u.name AS student_name, u.email AS student_email, u.status AS student_status,
             sp.college, sp.internship_type, sp.duration_months, sp.duration_label,
             d.name AS domain_name, b.name AS batch_name,
             g.name AS generated_by_name
      FROM letters l
      JOIN users u ON u.id = l.student_id
      JOIN student_profiles sp ON sp.user_id = u.id
      LEFT JOIN domains d ON d.id = sp.domain_id
      LEFT JOIN batches b ON b.id = sp.batch_id
      LEFT JOIN users g ON g.id = l.generated_by
      WHERE l.deleted_at IS NULL AND u.deleted_at IS NULL
    `;
    const params = [];

    if (req.user.role === 'teacher') {
      sql += ' AND (b.teacher_id = ? OR EXISTS (SELECT 1 FROM batch_teachers bt WHERE bt.batch_id = b.id AND bt.teacher_id = ?))';
      params.push(req.user.id, req.user.id);
    }
    if (type) {
      sql += ' AND l.type = ?';
      params.push(type);
    }
    if (from_date) {
      sql += ' AND DATE(l.generated_at) >= ?';
      params.push(from_date);
    }
    if (to_date) {
      sql += ' AND DATE(l.generated_at) <= ?';
      params.push(to_date);
    }
    if (search) {
      sql += ' AND (u.name LIKE ? OR l.ref_no LIKE ? OR sp.college LIKE ?)';
      const like = `%${search}%`;
      params.push(like, like, like);
    }
    sql += ' ORDER BY l.generated_at DESC';

    const letters = await query(sql, params);
    res.json({ letters });
  } catch (err) {
    console.error('listLettersRegister error:', err);
    res.status(err.statusCode || 500).json({ error: err.message || 'Failed to load letter register' });
  }
}

async function checkCompletionEligibility(req, res) {
  try {
    const studentId = Number(req.params.studentId);
    const student = await getStudentLetterContext(studentId);
    if (!student) return res.status(404).json({ error: 'Student not found' });
    const settingsRows = await query('SELECT min_attendance_percent FROM company_settings WHERE id = 1');
    const minPct = Number(settingsRows[0]?.min_attendance_percent ?? 75);

    const eligible = student.status === 'completed' && student.attendance.percentage >= minPct;
    res.json({
      student_id: studentId,
      status: student.status,
      attendance: student.attendance,
      min_attendance_percent: minPct,
      eligible,
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to check eligibility' });
  }
}

async function assignLettersBulk(req, res) {
  try {
    const { student_id, student_ids, batch_id, domain_id, type } = req.body;
    if (!['offer', 'joining', 'completion'].includes(type)) {
      return res.status(400).json({ error: 'Invalid letter type' });
    }

    if (req.user.role === 'teacher') {
      await assertTeacherCanAssign(req.user);
    }

    let ids = Array.isArray(student_ids) ? student_ids.map(Number).filter(Boolean) : [];
    if (student_id && !ids.includes(Number(student_id))) {
      ids.push(Number(student_id));
    }
    if (!ids.length) {
      let sql = `
        SELECT u.id
        FROM users u
        JOIN student_profiles sp ON sp.user_id = u.id
        LEFT JOIN batches b ON b.id = sp.batch_id
        WHERE u.role = 'student' AND u.deleted_at IS NULL
      `;
      const params = [];
      if (req.user.role === 'teacher') {
        sql += ' AND b.teacher_id = ?';
        params.push(req.user.id);
      }
      if (batch_id) {
        sql += ' AND sp.batch_id = ?';
        params.push(Number(batch_id));
      }
      if (domain_id) {
        sql += ' AND sp.domain_id = ?';
        params.push(Number(domain_id));
      }
      const rows = await query(sql, params);
      ids = rows.map((r) => r.id);
    } else if (req.user.role === 'teacher') {
      ids = await assertTeacherCanAssign(req.user, ids);
    }

    if (!ids.length) {
      return res.status(400).json({ error: 'No eligible students found to assign letters' });
    }

    let assignedCount = 0;
    const skipped = [];

    for (const sid of ids) {
      try {
        const { letterRecord, student } = await ensureLetterRecord({
          studentId: sid,
          type,
          generatedBy: req.user.id,
          assignToStudent: true,
          incrementDownload: false,
        });
        assignedCount += 1;

        await createNotification({
          userId: sid,
          title: `${TITLE_MAP[type]} Assigned`,
          message: `${req.user.name} assigned your ${TITLE_MAP[type]} (${letterRecord.ref_no}). You can now download it from My Letters.`,
          type: 'letter',
        });
      } catch (innerErr) {
        skipped.push({ studentId: sid, reason: innerErr.message });
      }
    }

    await logAudit({
      user: req.user,
      action: 'ASSIGN_LETTERS_BULK',
      entityType: 'letter',
      details: { type, requested: ids.length, assigned: assignedCount, skippedCount: skipped.length, batch_id },
      req,
    });

    if (assignedCount === 0 && skipped.length > 0) {
      return res.status(400).json({
        error: skipped[0].reason || 'Could not assign letters to selected students',
        assignedCount: 0,
        skipped,
      });
    }

    res.json({
      message: `Assigned ${assignedCount} ${type} letter(s) to students`,
      assignedCount,
      skipped,
    });
  } catch (err) {
    console.error('assignLettersBulk error:', err);
    res.status(err.statusCode || 500).json({ error: err.message || 'Failed to assign letters' });
  }
}

async function toggleLetterAssignment(req, res) {
  try {
    const letterId = Number(req.params.id);
    const rawFlag =
      req.body.assigned_to_student !== undefined
        ? req.body.assigned_to_student
        : req.body.assigned;
    const rows = await query('SELECT id, student_id, type FROM letters WHERE id = ? AND deleted_at IS NULL', [letterId]);
    if (!rows.length) {
      return res.status(404).json({ error: 'Letter not found' });
    }
    const letter = rows[0];
    if (req.user.role === 'teacher') {
      await assertTeacherCanAssign(req.user);
      const owned = await query(
        `SELECT l.id FROM letters l
         JOIN student_profiles sp ON sp.user_id = l.student_id
         JOIN batches b ON b.id = sp.batch_id
         WHERE l.id = ?
           AND (b.teacher_id = ? OR EXISTS (SELECT 1 FROM batch_teachers bt WHERE bt.batch_id = b.id AND bt.teacher_id = ?))
           AND l.deleted_at IS NULL`,
        [letterId, req.user.id, req.user.id]
      );
      if (!owned.length) {
        return res.status(403).json({ error: 'You can only manage letters for your own batch students' });
      }
    }
    const nextVal = rawFlag ? 1 : 0;
    await query('UPDATE letters SET assigned_to_student = ? WHERE id = ?', [nextVal, letterId]);
    let syncedStatus = null;
    if (letter.type === 'completion') {
      syncedStatus = await syncStudentCompletionStatus(letter.student_id);
    }
    res.json({
      message: nextVal
        ? 'Letter released to student'
        : letter.type === 'completion' && syncedStatus === 'approved'
        ? 'Completion letter hidden and student status reverted to Approved'
        : 'Letter hidden from student download',
      assigned_to_student: nextVal,
      student_status: syncedStatus,
    });
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message || 'Failed to update letter access' });
  }
}

async function downloadSingleLetter(req, res) {
  try {
    const studentId = Number(req.params.studentId);
    const type = req.params.type;
    const format = (req.query.format || 'pdf').toLowerCase();

    if (!['offer', 'joining', 'completion'].includes(type)) {
      return res.status(400).json({ error: 'Invalid letter type' });
    }
    if (!['pdf', 'docx'].includes(format)) {
      return res.status(400).json({ error: 'Format must be pdf or docx' });
    }

    if (req.user.role === 'student') {
      if (req.user.id !== studentId) {
        return res.status(403).json({ error: 'You can only download your own letters' });
      }
      const existing = await query(
        'SELECT id, assigned_to_student FROM letters WHERE student_id = ? AND type = ? AND deleted_at IS NULL',
        [studentId, type]
      );
      if (!existing.length || !existing[0].assigned_to_student) {
        return res.status(403).json({ error: 'This letter has not been assigned/released by Admin or Mentor yet' });
      }
    } else if (req.user.role === 'teacher') {
      const allowed = await assertTeacherCanAssign(req.user, [studentId]);
      if (!allowed.length) {
        return res.status(403).json({ error: 'Student is not in your assigned batches' });
      }
    }

    const isPreview = req.query.preview === '1';
    const manualMode = req.query.manual === '1' || req.query.manual === 'true';
    const includeStamp = !manualMode && req.query.stamp !== '0';
    const includeSignatures = !manualMode && req.query.sign !== '0';

    const { letterRecord, student, settings } = await ensureLetterRecord({
      studentId,
      type,
      generatedBy: req.user.id,
      assignToStudent: true,
      incrementDownload: !isPreview,
    });

    const templates = await getLetterTemplates();
    const template = templates[type];
    if (!template) {
      return res.status(500).json({ error: 'Letter template is missing' });
    }

    if (!letterRecord.isExisting && req.user.role !== 'student') {
      await createNotification({
        userId: studentId,
        title: `${TITLE_MAP[type]} Released`,
        message: `Your ${TITLE_MAP[type]} (${letterRecord.ref_no}) is now available for download.`,
        type: 'letter',
      });
    }

    await logAudit({
      user: req.user,
      action: letterRecord.isExisting ? 'DOWNLOAD_LETTER' : 'GENERATE_LETTER',
      entityType: 'letter',
      entityId: letterRecord.ref_no,
      details: { student_id: studentId, type, format },
      req,
    });

    const baseName = `${sanitizeFilename(student.name)}_${TITLE_MAP[type]}`;

    if (format === 'docx') {
      const buf = await generateLetterDOCXBuffer({ student, letterRecord, settings, template });
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      );
      res.setHeader('Content-Disposition', `attachment; filename="${baseName}.docx"`);
      return res.send(buf);
    }

    const pdfBuf = await generateLetterPDFBuffer({
      student,
      letterRecord,
      settings,
      template,
      verifyBaseUrl: resolveVerifyBaseUrl(req),
      includeStamp,
      includeSignatures,
    });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `${isPreview ? 'inline' : 'attachment'}; filename="${baseName}.pdf"`
    );
    return res.send(pdfBuf);
  } catch (err) {
    console.error('downloadSingleLetter error:', err);
    res.status(err.statusCode || 500).json({ error: err.message || 'Failed to generate letter' });
  }
}

async function downloadBulkZip(req, res) {
  try {
    const { student_ids, batch_id, domain_id, type } = req.body;
    if (!['offer', 'joining', 'completion'].includes(type)) {
      return res.status(400).json({ error: 'Invalid letter type' });
    }

    if (req.user.role === 'teacher') {
      await assertTeacherCanAssign(req.user);
    }

    let ids = Array.isArray(student_ids) ? student_ids.map(Number).filter(Boolean) : [];

    if (!ids.length) {
      let sql = `
        SELECT u.id FROM users u
        JOIN student_profiles sp ON sp.user_id = u.id
        LEFT JOIN batches b ON b.id = sp.batch_id
        WHERE u.role = 'student' AND u.deleted_at IS NULL
      `;
      const params = [];
      if (req.user.role === 'teacher') {
        sql += ' AND b.teacher_id = ?';
        params.push(req.user.id);
      }
      if (batch_id) {
        sql += ' AND sp.batch_id = ?';
        params.push(Number(batch_id));
      }
      if (domain_id) {
        sql += ' AND sp.domain_id = ?';
        params.push(Number(domain_id));
      }
      const rows = await query(sql, params);
      ids = rows.map((r) => r.id);
    } else if (req.user.role === 'teacher') {
      ids = await assertTeacherCanAssign(req.user, ids);
    }

    if (!ids.length) {
      return res.status(400).json({ error: 'No students matched for bulk letter generation' });
    }

    const templates = await getLetterTemplates();
    const template = templates[type];
    if (!template) return res.status(500).json({ error: 'Letter template not found' });

    const archive = archiver('zip', { zlib: { level: 6 } });
    const zipFilename = `KairoEdge_${TITLE_MAP[type]}_Bulk_${new Date().toISOString().slice(0, 10)}.zip`;

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${zipFilename}"`);
    archive.pipe(res);

    const skipped = [];
    let generatedCount = 0;
    const verifyBaseUrl = resolveVerifyBaseUrl(req);
    const bulkManualMode =
      req.body?.manual === true || req.body?.manual === '1' || req.query.manual === '1';

    for (const sid of ids) {
      try {
        const { letterRecord, student, settings } = await ensureLetterRecord({
          studentId: sid,
          type,
          generatedBy: req.user.id,
          assignToStudent: true,
          incrementDownload: true,
        });
        const pdfBuf = await generateLetterPDFBuffer({
          student,
          letterRecord,
          settings,
          template,
          verifyBaseUrl,
          includeStamp: !bulkManualMode,
          includeSignatures: !bulkManualMode,
        });
        const fileName = `${sanitizeFilename(student.name)}_${TITLE_MAP[type]}.pdf`;
        archive.append(pdfBuf, { name: fileName });
        generatedCount += 1;
      } catch (innerErr) {
        skipped.push(`Student ID ${sid}: ${innerErr.message}`);
      }
    }

    if (skipped.length) {
      archive.append(
        `Bulk Generation Summary\nGenerated: ${generatedCount}\nSkipped: ${skipped.length}\n\nDetails:\n${skipped.join('\n')}`,
        { name: '_skipped_summary.txt' }
      );
    }

    await logAudit({
      user: req.user,
      action: 'BULK_GENERATE_LETTERS_ZIP',
      entityType: 'letter',
      details: { type, requested: ids.length, generated: generatedCount, skipped: skipped.length },
      req,
    });

    await archive.finalize();
  } catch (err) {
    console.error('downloadBulkZip error:', err);
    if (!res.headersSent) {
      res.status(err.statusCode || 500).json({ error: err.message || 'Bulk ZIP generation failed' });
    }
  }
}

async function verifyLetterPublic(req, res) {
  try {
    const refNo = (req.query.ref || req.params.ref || '').trim();
    if (!refNo) {
      return res.status(400).json({ error: 'Reference number is required' });
    }

    const rows = await query(
      `SELECT l.ref_no, l.type, l.generated_at, l.assigned_to_student,
              u.name AS student_name, u.status AS student_status,
              sp.college, sp.course, sp.internship_type, sp.duration_months, sp.duration_label, sp.start_date, sp.end_date,
              COALESCE(d.name, pd.name) AS domain_name,
              b.name AS batch_name
       FROM letters l
       JOIN users u ON u.id = l.student_id
       JOIN student_profiles sp ON sp.user_id = u.id
       LEFT JOIN domains d ON d.id = sp.domain_id
       LEFT JOIN domains pd ON pd.id = sp.preferred_domain_id
       LEFT JOIN batches b ON b.id = sp.batch_id
       WHERE l.ref_no = ? AND l.deleted_at IS NULL AND u.deleted_at IS NULL`,
      [refNo]
    );

    if (!rows.length) {
      return res.status(404).json({ valid: false, error: 'No official letter found with this reference number' });
    }

    const settingsRows = await query(
      'SELECT company_name, signatory_name, signatory_designation, website FROM company_settings WHERE id = 1'
    );

    res.json({
      valid: true,
      letter: rows[0],
      company: settingsRows[0] || {},
    });
  } catch (err) {
    res.status(500).json({ error: 'Verification lookup failed' });
  }
}

async function softDeleteLetter(req, res) {
  try {
    const id = Number(req.params.id);
    const rows = await query('SELECT id, student_id, ref_no, type FROM letters WHERE id = ? AND deleted_at IS NULL', [id]);
    if (!rows.length) return res.status(404).json({ error: 'Letter not found' });

    if (req.user.role === 'teacher') {
      const allowed = await assertTeacherCanAssign(req.user, [rows[0].student_id]);
      if (!allowed.length) {
        return res.status(403).json({ error: 'Student is not in your assigned batches' });
      }
    }

    await query('UPDATE letters SET deleted_at = NOW(), assigned_to_student = 0 WHERE id = ?', [id]);
    let syncedStatus = null;
    if (rows[0].type === 'completion') {
      syncedStatus = await syncStudentCompletionStatus(rows[0].student_id);
    }
    await logAudit({
      user: req.user,
      action: 'LETTER_MOVED_TO_RECYCLE_BIN',
      entityType: 'letter',
      entityId: id,
      details: { ...rows[0], syncedStatus },
      req,
    });
    res.json({
      message:
        rows[0].type === 'completion' && syncedStatus === 'approved'
          ? `Completion letter (${rows[0].ref_no}) removed and student reverted back to Approved`
          : `${rows[0].type.toUpperCase()} letter (${rows[0].ref_no}) removed and moved to Recycle Bin`,
      id,
      student_id: rows[0].student_id,
      type: rows[0].type,
      student_status: syncedStatus,
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete letter' });
  }
}

module.exports = {
  listLettersRegister,
  checkCompletionEligibility,
  assignLettersBulk,
  toggleLetterAssignment,
  downloadSingleLetter,
  downloadBulkZip,
  verifyLetterPublic,
  softDeleteLetter,
};

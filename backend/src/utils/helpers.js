const DURATION_OPTIONS = ['120 Hours', '45 Days', '3 Months', '6 Months'];

function durationLabelToMonths(label) {
  if (label === '120 Hours') return 1;
  if (label === '45 Days') return 2;
  if (label === '3 Months') return 3;
  if (label === '6 Months') return 6;
  const num = parseInt(label, 10);
  return Number.isNaN(num) ? 3 : num;
}

function computeEndDate(dateStr, durationLabelOrMonths) {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return null;

  const val = String(durationLabelOrMonths || '3 Months');
  if (val === '120 Hours') {
    d.setDate(d.getDate() + 20);
  } else if (val === '45 Days') {
    d.setDate(d.getDate() + 44);
  } else if (val === '3 Months' || val === '3') {
    d.setMonth(d.getMonth() + 3);
    d.setDate(d.getDate() - 1);
  } else if (val === '6 Months' || val === '6') {
    d.setMonth(d.getMonth() + 6);
    d.setDate(d.getDate() - 1);
  } else {
    const m = parseInt(val, 10) || 3;
    d.setMonth(d.getMonth() + m);
    d.setDate(d.getDate() - 1);
  }
  return d.toISOString().slice(0, 10);
}

function addMonthsToDate(dateStr, months) {
  return computeEndDate(dateStr, months);
}

function formatDateReadable(dateStr) {
  if (!dateStr) return 'N/A';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function sanitizeFilename(str) {
  return String(str || 'Student')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

const DEFAULT_TEACHER_PERMISSIONS = {
  can_create_batch: true,
  can_assign_letters: true,
  can_manage_tasks: true,
  can_manage_attendance: true,
  can_manage_demos: true,
  can_export_reports: true,
  can_manage_fees: false,
};

function parseTeacherPermissions(raw) {
  if (!raw) return { ...DEFAULT_TEACHER_PERMISSIONS };
  try {
    const obj = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return { ...DEFAULT_TEACHER_PERMISSIONS, ...obj };
  } catch {
    return { ...DEFAULT_TEACHER_PERMISSIONS };
  }
}

let lastExpiredSyncMs = 0;

function teacherBatchClause(alias = 'b') {
  return `(${alias}.teacher_id = ? OR EXISTS (SELECT 1 FROM batch_teachers bt WHERE bt.batch_id = ${alias}.id AND bt.teacher_id = ?))`;
}

/**
 * Replace a teacher's assigned internship list in batch_teachers and keep legacy batches.teacher_id in sync.
 */
async function syncTeacherBatches(queryFn, teacherId, batchIds) {
  if (!Array.isArray(batchIds)) return;
  const cleanBatchIds = Array.from(
    new Set(batchIds.map((x) => Number(x)).filter((x) => Number.isFinite(x) && x > 0))
  );
  await queryFn('DELETE FROM batch_teachers WHERE teacher_id = ?', [teacherId]);
  for (const bId of cleanBatchIds) {
    await queryFn('INSERT IGNORE INTO batch_teachers (batch_id, teacher_id) VALUES (?, ?)', [bId, teacherId]);
    await queryFn('UPDATE batches SET teacher_id = COALESCE(teacher_id, ?) WHERE id = ?', [teacherId, bId]);
  }
  if (cleanBatchIds.length) {
    const ph = cleanBatchIds.map(() => '?').join(',');
    await queryFn(
      `UPDATE batches SET teacher_id = NULL WHERE teacher_id = ? AND id NOT IN (${ph})`,
      [teacherId, ...cleanBatchIds]
    );
  } else {
    await queryFn('UPDATE batches SET teacher_id = NULL WHERE teacher_id = ?', [teacherId]);
  }
}

/**
 * Fetch a map of teacher_id -> [{ id, name, type }] across batches.teacher_id and batch_teachers.
 */
async function getTeacherBatchesMap(queryFn, teacherIds) {
  const batchMap = {};
  const cleanIds = Array.from(
    new Set((teacherIds || []).map((x) => Number(x)).filter((x) => Number.isFinite(x) && x > 0))
  );
  if (!cleanIds.length) return batchMap;

  const ph = cleanIds.map(() => '?').join(',');
  const assignedRows = await queryFn(
    `SELECT DISTINCT u_id AS teacher_id, b.id, b.name, b.type
     FROM (
       SELECT teacher_id AS u_id, id AS batch_id FROM batches WHERE deleted_at IS NULL AND teacher_id IN (${ph})
       UNION
       SELECT bt.teacher_id AS u_id, bt.batch_id FROM batch_teachers bt JOIN batches b2 ON b2.id = bt.batch_id WHERE b2.deleted_at IS NULL AND bt.teacher_id IN (${ph})
     ) m
     JOIN batches b ON b.id = m.batch_id
     ORDER BY b.name ASC`,
    [...cleanIds, ...cleanIds]
  );
  for (const r of assignedRows) {
    if (!batchMap[r.teacher_id]) batchMap[r.teacher_id] = [];
    batchMap[r.teacher_id].push({ id: r.id, name: r.name, type: r.type });
  }
  return batchMap;
}

/**
 * Sync a user's Date of Birth into the dedicated birthdays directory table.
 */
async function syncUserBirthday(queryFn, { studentId, dob, whatsappMobile = null, updatedBy = null }) {
  if (!studentId) return;
  const cleanDob = dob && /^\d{4}-\d{2}-\d{2}$/.test(String(dob).trim()) ? String(dob).trim() : null;
  if (!cleanDob) {
    await queryFn('DELETE FROM birthdays WHERE student_id = ?', [Number(studentId)]);
    return;
  }
  const [, monthStr, dayStr] = cleanDob.split('-');
  await queryFn(
    `INSERT INTO birthdays (student_id, dob, birth_month, birth_day, whatsapp_mobile, updated_by)
     VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       dob = VALUES(dob),
       birth_month = VALUES(birth_month),
       birth_day = VALUES(birth_day),
       whatsapp_mobile = COALESCE(VALUES(whatsapp_mobile), whatsapp_mobile),
       updated_by = COALESCE(VALUES(updated_by), updated_by)`,
    [Number(studentId), cleanDob, Number(monthStr), Number(dayStr), whatsappMobile || null, updatedBy || null]
  );
}

module.exports = {
  DURATION_OPTIONS,
  durationLabelToMonths,
  computeEndDate,
  addMonthsToDate,
  formatDateReadable,
  sanitizeFilename,
  DEFAULT_TEACHER_PERMISSIONS,
  parseTeacherPermissions,
  teacherBatchClause,
  syncTeacherBatches,
  getTeacherBatchesMap,
  syncUserBirthday,
  async syncExpiredBatches(queryFn, force = false) {
    const now = Date.now();
    if (!force && now - lastExpiredSyncMs < 60000) return;
    lastExpiredSyncMs = now;
    try {
      await queryFn(
        `UPDATE batches
         SET status = 'completed', registration_open = 0
         WHERE end_date < CURDATE() AND status IN ('active', 'upcoming')`
      );
    } catch {
      // ignore if table not ready yet
    }
  },
};

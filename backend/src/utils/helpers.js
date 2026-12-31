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

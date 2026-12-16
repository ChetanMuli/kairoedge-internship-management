const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');
const { query } = require('../config/db');
const { logAudit } = require('../utils/audit');

function toCSV(headers, rows) {
  const esc = (v) => {
    const s = v === null || v === undefined ? '' : String(v);
    if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  return [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
}

async function toExcelBuffer(sheetTitle, columns, rows) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'KairoEdge IMS';
  const ws = wb.addWorksheet(sheetTitle.slice(0, 31));

  ws.columns = columns.map((c) => ({ header: c.label, key: c.key, width: c.width || 22 }));
  const headerRow = ws.getRow(1);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0062E6' } };
  headerRow.height = 24;

  for (const row of rows) {
    ws.addRow(row);
  }
  return wb.xlsx.writeBuffer();
}

function toPDFBuffer(title, subtitle, columns, rows) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 36 });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width;
    doc.rect(0, 0, pageWidth, 8).fill('#0062E6');

    doc.font('Helvetica-Bold').fontSize(15).fillColor('#07152E').text(`KairoEdge IMS — ${title}`, 36, 24);
    doc
      .font('Helvetica')
      .fontSize(9)
      .fillColor('#475D7D')
      .text(`${subtitle}  |  Generated: ${new Date().toLocaleString('en-IN')}`, 36, 44);

    doc.y = 68;
    const usableWidth = pageWidth - 72;
    const colWidth = usableWidth / columns.length;

    const drawHeader = () => {
      const y = doc.y;
      doc.rect(36, y, usableWidth, 22).fill('#0062E6');
      columns.forEach((c, idx) => {
        doc
          .font('Helvetica-Bold')
          .fontSize(8.5)
          .fillColor('#FFFFFF')
          .text(c.label, 40 + idx * colWidth, y + 6, { width: colWidth - 8, ellipsis: true });
      });
      doc.y = y + 24;
    };

    drawHeader();

    rows.forEach((r, rowIdx) => {
      if (doc.y > doc.page.height - 56) {
        doc.addPage({ size: 'A4', layout: 'landscape', margin: 36 });
        doc.y = 36;
        drawHeader();
      }
      const y = doc.y;
      if (rowIdx % 2 === 1) {
        doc.rect(36, y, usableWidth, 20).fill('#F4F8FD');
      }
      columns.forEach((c, idx) => {
        const val = r[c.key] ?? '-';
        doc
          .font('Helvetica')
          .fontSize(8)
          .fillColor('#0F172A')
          .text(String(val), 40 + idx * colWidth, y + 5, { width: colWidth - 8, ellipsis: true });
      });
      doc.y = y + 20;
    });

    doc.end();
  });
}

async function fetchAttendanceReportData(req) {
  const { batch_id, domain_id, from_date, to_date, mode = 'student-wise' } = req.query;
  let sql = `
    SELECT s.session_date, b.name AS batch_name, d.name AS domain_name,
           u.id AS student_id, u.name AS student_name, u.email AS student_email,
           COALESCE(ar.status, IF(s.open_to <= NOW(), 'Absent', 'Pending')) AS status,
           s.topic
    FROM attendance_sessions s
    JOIN batches b ON b.id = s.batch_id
    LEFT JOIN domains d ON d.id = b.domain_id
    JOIN student_profiles sp ON sp.batch_id = b.id
    JOIN users u ON u.id = sp.user_id
    LEFT JOIN attendance_records ar ON ar.session_id = s.id AND ar.student_id = u.id
    WHERE u.role = 'student' AND u.status IN ('approved','active','completed')
  `;
  const params = [];

  if (req.user.role === 'teacher') {
    sql += ' AND b.teacher_id = ?';
    params.push(req.user.id);
  }
  if (batch_id) {
    sql += ' AND b.id = ?';
    params.push(Number(batch_id));
  }
  if (domain_id) {
    sql += ' AND b.domain_id = ?';
    params.push(Number(domain_id));
  }
  if (from_date) {
    sql += ' AND s.session_date >= ?';
    params.push(from_date);
  }
  if (to_date) {
    sql += ' AND s.session_date <= ?';
    params.push(to_date);
  }
  sql += ' ORDER BY s.session_date DESC, u.name ASC';
  const raw = await query(sql, params);

  if (mode === 'student-wise') {
    const map = new Map();
    for (const r of raw) {
      if (!map.has(r.student_id)) {
        map.set(r.student_id, {
          student_name: r.student_name,
          student_email: r.student_email,
          batch_name: r.batch_name,
          domain_name: r.domain_name,
          total: 0,
          present: 0,
          leave: 0,
          absent: 0,
        });
      }
      const entry = map.get(r.student_id);
      entry.total += 1;
      if (r.status === 'Present') entry.present += 1;
      else if (r.status === 'Leave') entry.leave += 1;
      else if (r.status === 'Absent') entry.absent += 1;
    }
    const rows = Array.from(map.values()).map((e) => ({
      ...e,
      percentage: e.total > 0 ? `${Math.round((e.present / e.total) * 100)}%` : '0%',
    }));
    const columns = [
      { label: 'Student Name', key: 'student_name', width: 24 },
      { label: 'Email', key: 'student_email', width: 28 },
      { label: 'Batch', key: 'batch_name', width: 18 },
      { label: 'Domain', key: 'domain_name', width: 24 },
      { label: 'Sessions', key: 'total', width: 12 },
      { label: 'Present', key: 'present', width: 12 },
      { label: 'Leave', key: 'leave', width: 12 },
      { label: 'Absent', key: 'absent', width: 12 },
      { label: 'Attendance %', key: 'percentage', width: 15 },
    ];
    return { columns, rows, title: 'Attendance Summary Report (Student-Wise)' };
  }

  const columns = [
    { label: 'Date', key: 'session_date', width: 14 },
    { label: 'Batch', key: 'batch_name', width: 18 },
    { label: 'Domain', key: 'domain_name', width: 22 },
    { label: 'Student', key: 'student_name', width: 24 },
    { label: 'Topic', key: 'topic', width: 26 },
    { label: 'Status', key: 'status', width: 14 },
  ];
  return { columns, rows: raw, title: 'Daily Attendance Register' };
}

async function fetchTaskReportData(req) {
  const { batch_id, domain_id, status } = req.query;
  let sql = `
    SELECT t.title AS task_title, t.deadline, t.max_marks,
           b.name AS batch_name, d.name AS domain_name,
           u.name AS student_name, u.email AS student_email,
           COALESCE(ts.status, 'Pending') AS submission_status,
           ts.marks, ts.remark, ts.submitted_at
    FROM tasks t
    LEFT JOIN batches b ON b.id = t.batch_id
    LEFT JOIN domains d ON d.id = t.domain_id
    JOIN student_profiles sp ON (sp.batch_id = t.batch_id OR (t.batch_id IS NULL AND sp.domain_id = t.domain_id))
    JOIN users u ON u.id = sp.user_id
    LEFT JOIN task_submissions ts ON ts.task_id = t.id AND ts.student_id = u.id
    WHERE u.role = 'student' AND u.status IN ('approved','active','completed')
  `;
  const params = [];

  if (req.user.role === 'teacher') {
    sql += ' AND t.created_by = ?';
    params.push(req.user.id);
  }
  if (batch_id) {
    sql += ' AND t.batch_id = ?';
    params.push(Number(batch_id));
  }
  if (domain_id) {
    sql += ' AND t.domain_id = ?';
    params.push(Number(domain_id));
  }
  if (status) {
    sql += " AND COALESCE(ts.status, 'Pending') = ?";
    params.push(status);
  }
  sql += ' ORDER BY t.deadline DESC, u.name ASC';
  const rows = await query(sql, params);

  const columns = [
    { label: 'Task Title', key: 'task_title', width: 28 },
    { label: 'Batch', key: 'batch_name', width: 16 },
    { label: 'Domain', key: 'domain_name', width: 22 },
    { label: 'Student', key: 'student_name', width: 22 },
    { label: 'Status', key: 'submission_status', width: 14 },
    { label: 'Marks', key: 'marks', width: 10 },
    { label: 'Max', key: 'max_marks', width: 10 },
    { label: 'Remark', key: 'remark', width: 26 },
  ];
  return { columns, rows, title: 'Task & Submission Report' };
}

async function fetchDemoReportData(req) {
  const { batch_id, teacher_id } = req.query;
  let sql = `
    SELECT dm.title, dm.scheduled_at, dm.status, dm.marks, dm.max_marks, dm.feedback,
           s.name AS student_name, s.email AS student_email,
           b.name AS batch_name, t.name AS mentor_name
    FROM demos dm
    JOIN users s ON s.id = dm.student_id
    LEFT JOIN batches b ON b.id = dm.batch_id
    LEFT JOIN users t ON t.id = dm.teacher_id
    WHERE 1=1
  `;
  const params = [];

  if (req.user.role === 'teacher') {
    sql += ' AND dm.teacher_id = ?';
    params.push(req.user.id);
  } else if (teacher_id) {
    sql += ' AND dm.teacher_id = ?';
    params.push(Number(teacher_id));
  }
  if (batch_id) {
    sql += ' AND dm.batch_id = ?';
    params.push(Number(batch_id));
  }
  sql += ' ORDER BY dm.scheduled_at DESC';
  const rows = await query(sql, params);

  const columns = [
    { label: 'Demo Title', key: 'title', width: 26 },
    { label: 'Student', key: 'student_name', width: 22 },
    { label: 'Batch', key: 'batch_name', width: 16 },
    { label: 'Mentor', key: 'mentor_name', width: 20 },
    { label: 'Date', key: 'scheduled_at', width: 20 },
    { label: 'Status', key: 'status', width: 14 },
    { label: 'Marks', key: 'marks', width: 10 },
    { label: 'Feedback', key: 'feedback', width: 28 },
  ];
  return { columns, rows, title: 'Demo & Evaluation Report' };
}

async function fetchStudentMasterReportData(req) {
  const { domain_id, college, internship_type, duration_months, status } = req.query;
  let sql = `
    SELECT u.name, u.email, u.mobile, u.status,
           sp.college, sp.course, sp.year, sp.internship_type,
           COALESCE(sp.duration_label, CONCAT(sp.duration_months, ' Months')) AS duration_label,
           sp.start_date, sp.end_date,
           COALESCE(d.name, pd.name) AS domain_name, b.name AS batch_name
    FROM users u
    JOIN student_profiles sp ON sp.user_id = u.id
    LEFT JOIN domains d ON d.id = sp.domain_id
    LEFT JOIN domains pd ON pd.id = sp.preferred_domain_id
    LEFT JOIN batches b ON b.id = sp.batch_id
    WHERE u.role = 'student'
  `;
  const params = [];

  if (domain_id) {
    sql += ' AND (sp.domain_id = ? OR sp.preferred_domain_id = ?)';
    params.push(Number(domain_id), Number(domain_id));
  }
  if (college) {
    sql += ' AND sp.college LIKE ?';
    params.push(`%${college}%`);
  }
  if (internship_type) {
    sql += ' AND sp.internship_type = ?';
    params.push(internship_type);
  }
  if (duration_months) {
    sql += ' AND sp.duration_months = ?';
    params.push(Number(duration_months));
  }
  if (status) {
    sql += ' AND u.status = ?';
    params.push(status);
  }
  sql += ' ORDER BY u.created_at DESC';
  const rows = await query(sql, params);

  const columns = [
    { label: 'Full Name', key: 'name', width: 22 },
    { label: 'Email', key: 'email', width: 26 },
    { label: 'Mobile', key: 'mobile', width: 14 },
    { label: 'College', key: 'college', width: 28 },
    { label: 'Course', key: 'course', width: 12 },
    { label: 'Type', key: 'internship_type', width: 18 },
    { label: 'Duration', key: 'duration_label', width: 14 },
    { label: 'Domain', key: 'domain_name', width: 22 },
    { label: 'Batch', key: 'batch_name', width: 16 },
    { label: 'Status', key: 'status', width: 12 },
  ];
  return { columns, rows, title: 'Student Master List' };
}

async function fetchLetterRegisterReportData(req) {
  const { type, from_date, to_date } = req.query;
  let sql = `
    SELECT l.ref_no, l.type, l.generated_at, l.download_count,
           u.name AS student_name, u.email AS student_email,
           sp.college, d.name AS domain_name, g.name AS generated_by_name
    FROM letters l
    JOIN users u ON u.id = l.student_id
    JOIN student_profiles sp ON sp.user_id = u.id
    LEFT JOIN domains d ON d.id = sp.domain_id
    LEFT JOIN users g ON g.id = l.generated_by
    WHERE 1=1
  `;
  const params = [];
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
  sql += ' ORDER BY l.generated_at DESC';
  const rows = await query(sql, params);

  const columns = [
    { label: 'Ref No.', key: 'ref_no', width: 20 },
    { label: 'Letter Type', key: 'type', width: 14 },
    { label: 'Student Name', key: 'student_name', width: 24 },
    { label: 'College', key: 'college', width: 26 },
    { label: 'Domain', key: 'domain_name', width: 22 },
    { label: 'Generated By', key: 'generated_by_name', width: 20 },
    { label: 'Generated At', key: 'generated_at', width: 20 },
    { label: 'Downloads', key: 'download_count', width: 12 },
  ];
  return { columns, rows, title: 'Certificate & Letter Register' };
}

async function fetchProjectsReportData(req) {
  const { batch_id, status } = req.query;
  let sql = `
    SELECT p.title, p.status, p.deadline, p.team_id, b.name AS batch_name,
           t.name AS team_name, u.name AS creator_name, p.id
    FROM projects p
    LEFT JOIN batches b ON b.id = p.batch_id
    LEFT JOIN teams t ON t.id = p.team_id AND t.deleted_at IS NULL
    LEFT JOIN users u ON u.id = p.created_by
    WHERE p.deleted_at IS NULL
  `;
  const params = [];
  if (req.user.role === 'teacher') {
    sql += ' AND (p.created_by = ? OR b.teacher_id = ?)';
    params.push(req.user.id, req.user.id);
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
  const projects = await query(sql, params);

  const teamMemberMap = {};
  const projectMemberMap = {};
  const teamIds = [...new Set(projects.map((p) => p.team_id).filter(Boolean))];
  if (teamIds.length) {
    const tPh = teamIds.map(() => '?').join(',');
    const tMembers = await query(
      `SELECT tm.team_id, tm.role_title, tm.is_leader, st.name
       FROM team_members tm
       JOIN users st ON st.id = tm.student_id
       WHERE tm.team_id IN (${tPh}) AND st.deleted_at IS NULL
       ORDER BY tm.is_leader DESC, st.name ASC`,
      teamIds
    );
    for (const m of tMembers) {
      if (!teamMemberMap[m.team_id]) teamMemberMap[m.team_id] = [];
      teamMemberMap[m.team_id].push(m);
    }
  }
  if (projects.length) {
    const ids = projects.map((p) => p.id);
    const placeholders = ids.map(() => '?').join(',');
    const members = await query(
      `SELECT pm.project_id, pm.role_title, pm.is_leader, st.name
       FROM project_members pm
       JOIN users st ON st.id = pm.student_id
       WHERE pm.project_id IN (${placeholders}) AND st.deleted_at IS NULL
       ORDER BY pm.is_leader DESC, st.name ASC`,
      ids
    );
    for (const m of members) {
      if (!projectMemberMap[m.project_id]) projectMemberMap[m.project_id] = [];
      projectMemberMap[m.project_id].push(m);
    }
  }

  const rows = projects.map((p) => {
    const mems = p.team_id ? teamMemberMap[p.team_id] || [] : projectMemberMap[p.id] || [];
    const leader = mems.find((m) => m.is_leader)?.name || 'Unassigned';
    const teamList = mems
      .map((m) => `${m.name}${m.role_title ? ` (${m.role_title})` : ''}${m.is_leader ? ' [Leader]' : ''}`)
      .join(', ');
    return {
      title: p.title,
      batch_name: p.batch_name || 'General',
      team_name: p.team_name || 'Custom Roster',
      leader,
      member_count: mems.length,
      team_members: teamList || '—',
      deadline: p.deadline || '—',
      status: p.status,
    };
  });

  const columns = [
    { label: 'Project Name', key: 'title', width: 26 },
    { label: 'Internship', key: 'batch_name', width: 18 },
    { label: 'Team Name', key: 'team_name', width: 20 },
    { label: 'Team Leader', key: 'leader', width: 20 },
    { label: 'Members', key: 'member_count', width: 10 },
    { label: 'Team Roster & Roles', key: 'team_members', width: 38 },
    { label: 'Deadline', key: 'deadline', width: 14 },
    { label: 'Status', key: 'status', width: 14 },
  ];
  return { columns, rows, title: 'Projects & Teams Report' };
}

async function exportReport(req, res) {
  try {
    const reportType = req.params.reportType;
    const format = (req.query.format || 'json').toLowerCase();

    if (['students', 'letters'].includes(reportType) && req.user.role === 'teacher') {
      return res.status(403).json({ error: 'Teachers can export attendance, task, demo, and project reports only' });
    }

    let data;
    if (reportType === 'attendance') data = await fetchAttendanceReportData(req);
    else if (reportType === 'tasks') data = await fetchTaskReportData(req);
    else if (reportType === 'demos') data = await fetchDemoReportData(req);
    else if (reportType === 'students') data = await fetchStudentMasterReportData(req);
    else if (reportType === 'letters') data = await fetchLetterRegisterReportData(req);
    else if (reportType === 'projects') data = await fetchProjectsReportData(req);
    else return res.status(400).json({ error: 'Unknown report type' });

    if (format === 'json') {
      return res.json(data);
    }

    await logAudit({
      user: req.user,
      action: 'EXPORT_REPORT',
      entityType: 'report',
      entityId: reportType,
      details: { format, rowCount: data.rows.length },
      req,
    });

    const fileBase = `KairoEdge_${reportType}_report_${new Date().toISOString().slice(0, 10)}`;

    if (format === 'csv') {
      const headers = data.columns.map((c) => c.label);
      const matrix = data.rows.map((r) => data.columns.map((c) => r[c.key]));
      const csvStr = toCSV(headers, matrix);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${fileBase}.csv"`);
      return res.send(csvStr);
    }

    if (format === 'xlsx' || format === 'excel') {
      const buf = await toExcelBuffer(data.title, data.columns, data.rows);
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader('Content-Disposition', `attachment; filename="${fileBase}.xlsx"`);
      return res.send(buf);
    }

    if (format === 'pdf') {
      const buf = await toPDFBuffer(
        data.title,
        `Total Records: ${data.rows.length}`,
        data.columns,
        data.rows
      );
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${fileBase}.pdf"`);
      return res.send(buf);
    }

    res.status(400).json({ error: 'Unsupported export format' });
  } catch (err) {
    console.error('exportReport error:', err);
    res.status(500).json({ error: 'Failed to generate report' });
  }
}

module.exports = { exportReport };

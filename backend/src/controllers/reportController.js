const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');
const { query } = require('../config/db');
const { logAudit } = require('../utils/audit');
const { parseTeacherPermissions } = require('../utils/helpers');

function safePdfText(v) {
  if (v === null || v === undefined || v === '') return '-';
  return String(v)
    .replace(/\u20B9/g, 'Rs.')
    .replace(/[\u2014\u2013]/g, '-')
    .replace(/\u2022/g, '|')
    .replace(/[^\x20-\x7E\n]/g, ' ')
    .trim() || '-';
}

function resolveLogoPath() {
  const p = path.join(__dirname, '..', '..', 'uploads', 'company', 'kairoedge-logo-circle.jpg');
  return fs.existsSync(p) ? p : null;
}

function isSummaryRow(row = {}) {
  const firstVals = [row.name, row.student_name, row.college, row.period, row.task_title];
  return firstVals.some((v) => typeof v === 'string' && v.toUpperCase().startsWith('TOTAL'));
}

function toCSV(headers, rows) {
  const esc = (v) => {
    const s = v === null || v === undefined ? '' : String(v);
    if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  return [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
}

async function toExcelBuffer(sheetTitle, columns, rows, subtitle = '') {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'KairoEdge IMS';
  const ws = wb.addWorksheet(sheetTitle.slice(0, 31));
  const colCount = Math.max(columns.length, 1);

  // Title & Subtitle Banner Rows
  ws.addRow([`KairoEdge Technologies Pvt. Ltd. — ${sheetTitle}`]);
  ws.mergeCells(1, 1, 1, colCount);
  const titleRow = ws.getRow(1);
  titleRow.font = { bold: true, size: 13, color: { argb: 'FFFFFFFF' } };
  titleRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF07152E' } };
  titleRow.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  titleRow.height = 28;

  ws.addRow([subtitle || `Records: ${rows.length} | Generated: ${new Date().toLocaleString('en-IN')}`]);
  ws.mergeCells(2, 1, 2, colCount);
  const subRow = ws.getRow(2);
  subRow.font = { italic: true, size: 9.5, color: { argb: 'FF475D7D' } };
  subRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF4F8FD' } };
  subRow.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  subRow.height = 20;

  // Header Row (Row 3)
  ws.columns = columns.map((c) => ({ key: c.key, width: c.width || 20 }));
  const headerRow = ws.addRow(columns.map((c) => c.label));
  headerRow.font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0062E6' } };
  headerRow.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
  headerRow.height = 26;
  headerRow.eachCell((cell) => {
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF0052C2' } },
      bottom: { style: 'thin', color: { argb: 'FF0052C2' } },
      left: { style: 'thin', color: { argb: 'FF3B82F6' } },
      right: { style: 'thin', color: { argb: 'FF3B82F6' } },
    };
  });

  ws.views = [{ state: 'frozen', ySplit: 3 }];

  rows.forEach((rowObj, idx) => {
    const summary = isSummaryRow(rowObj);
    const added = ws.addRow(
      columns.map((c) => {
        const val = rowObj[c.key];
        return val === null || val === undefined || val === '' ? '-' : val;
      })
    );
    added.height = 22;
    added.eachCell((cell, colNumber) => {
      const colMeta = columns[colNumber - 1] || {};
      const isNum = colMeta.align === 'right' || typeof rowObj[colMeta.key] === 'number';
      cell.alignment = {
        vertical: 'middle',
        horizontal: isNum ? 'right' : 'left',
        wrapText: true,
      };
      cell.font = summary
        ? { bold: true, size: 10, color: { argb: 'FF07152E' } }
        : { size: 9.5, color: { argb: 'FF0F172A' } };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: summary ? 'FFDBEAFE' : idx % 2 === 1 ? 'FFF8FBFF' : 'FFFFFFFF' },
      };
      cell.border = {
        top: { style: 'thin', color: { argb: summary ? 'FF0062E6' : 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: summary ? 'FF0062E6' : 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
    });
  });

  return wb.xlsx.writeBuffer();
}

function toPDFBuffer(title, subtitle, columns, rows) {
  return new Promise((resolve, reject) => {
    // Auto-select A3 landscape when >11 columns so wide tables never squish or overlap
    const pageSize = columns.length > 11 ? 'A3' : 'A4';
    const margin = 28;
    const doc = new PDFDocument({
      size: pageSize,
      layout: 'landscape',
      margins: { top: margin, bottom: 32, left: margin, right: margin },
      bufferPages: true,
    });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width;
    const pageHeight = doc.page.height;
    const usableWidth = pageWidth - margin * 2;
    const logoPath = resolveLogoPath();

    // Compute proportional column widths from c.width metadata
    const rawWeights = columns.map((c) => Math.max(8, Number(c.width || 16)));
    const totalWeight = rawWeights.reduce((a, b) => a + b, 0) || 1;
    const colWidths = rawWeights.map((w) => (w / totalWeight) * usableWidth);
    const colXs = [];
    let curX = margin;
    for (const w of colWidths) {
      colXs.push(curX);
      curX += w;
    }

    const baseFontSize = columns.length > 14 ? 7.2 : columns.length > 9 ? 7.8 : 8.4;
    const headerFontSize = columns.length > 14 ? 7.5 : 8.2;

    const drawPageBanner = (isFirstPage) => {
      doc.rect(0, 0, pageWidth, 4).fill('#0062E6');
      doc.rect(pageWidth * 0.72, 0, pageWidth * 0.28, 4).fill('#0EC5F3');

      if (isFirstPage) {
        doc.rect(0, 4, pageWidth, 56).fill('#F8FBFF');
        doc.moveTo(0, 60).lineTo(pageWidth, 60).lineWidth(0.75).strokeColor('#DBEAFE').stroke();
        if (logoPath) {
          try {
            doc.roundedRect(margin, 12, 38, 38, 6).fillAndStroke('#FFFFFF', '#DBEAFE');
            doc.image(logoPath, margin + 3, 15, { width: 32, height: 32, fit: [32, 32] });
          } catch {
            // ignore
          }
        }
        const tLeft = logoPath ? margin + 48 : margin;
        doc
          .font('Helvetica-Bold')
          .fontSize(13.5)
          .fillColor('#07152E')
          .text(safePdfText(`KairoEdge Technologies — ${title}`), tLeft, 15, {
            width: usableWidth - 60,
            height: 18,
            ellipsis: true,
            lineBreak: false,
          });
        doc
          .font('Helvetica')
          .fontSize(8.2)
          .fillColor('#475D7D')
          .text(
            safePdfText(`${subtitle}  |  Generated: ${new Date().toLocaleString('en-IN')}`),
            tLeft,
            34,
            { width: usableWidth - 60, height: 14, ellipsis: true, lineBreak: false }
          );
        doc.y = 70;
      } else {
        doc
          .font('Helvetica-Bold')
          .fontSize(9)
          .fillColor('#475D7D')
          .text(safePdfText(`KairoEdge — ${title} (Continued)`), margin, 14, {
            width: usableWidth,
            height: 14,
            ellipsis: true,
            lineBreak: false,
          });
        doc.y = 30;
      }
    };

    const drawTableHeader = () => {
      // Measure header wrapped height
      doc.font('Helvetica-Bold').fontSize(headerFontSize);
      let maxHeaderH = 12;
      columns.forEach((c, i) => {
        const h = doc.heightOfString(safePdfText(c.label), { width: Math.max(20, colWidths[i] - 8) });
        if (h > maxHeaderH) maxHeaderH = h;
      });
      const hdrH = Math.max(22, Math.ceil(maxHeaderH) + 10);
      const y = doc.y;
      doc.rect(margin, y, usableWidth, hdrH).fill('#0062E6');

      columns.forEach((c, idx) => {
        const w = colWidths[idx];
        const align = c.align || 'left';
        doc
          .font('Helvetica-Bold')
          .fontSize(headerFontSize)
          .fillColor('#FFFFFF')
          .text(safePdfText(c.label), colXs[idx] + 4, y + 5, {
            width: Math.max(12, w - 8),
            align,
          });
      });
      doc.y = y + hdrH;
    };

    drawPageBanner(true);
    drawTableHeader();

    if (!rows.length) {
      const emptyY = doc.y + 8;
      doc.roundedRect(margin, emptyY, usableWidth, 36, 6).fillAndStroke('#F8FAFC', '#CBD5E1');
      doc
        .font('Helvetica-Bold')
        .fontSize(9.5)
        .fillColor('#64748B')
        .text('No records match the selected filters.', margin + 12, emptyY + 12, {
          width: usableWidth - 24,
          align: 'center',
        });
    } else {
      rows.forEach((r, rowIdx) => {
        const summary = isSummaryRow(r);
        doc.font(summary ? 'Helvetica-Bold' : 'Helvetica').fontSize(baseFontSize);

        // Compute dynamic wrapped height across all cells in this row
        let maxCellH = 11;
        const cellTexts = columns.map((c, idx) => {
          const txt = safePdfText(r[c.key]);
          const h = doc.heightOfString(txt, { width: Math.max(12, colWidths[idx] - 8) });
          if (h > maxCellH) maxCellH = h;
          return txt;
        });
        const rowH = Math.max(19, Math.min(120, Math.ceil(maxCellH) + 9));

        if (doc.y + rowH > pageHeight - 40) {
          doc.addPage({
            size: pageSize,
            layout: 'landscape',
            margins: { top: margin, bottom: 32, left: margin, right: margin },
          });
          drawPageBanner(false);
          drawTableHeader();
        }

        const y = doc.y;
        const bgHex = summary ? '#DBEAFE' : rowIdx % 2 === 1 ? '#F8FBFF' : '#FFFFFF';
        doc.rect(margin, y, usableWidth, rowH).fill(bgHex);
        doc
          .rect(margin, y, usableWidth, rowH)
          .lineWidth(summary ? 0.8 : 0.45)
          .strokeColor(summary ? '#0062E6' : '#CBD5E1')
          .stroke();

        columns.forEach((c, idx) => {
          if (idx > 0) {
            doc
              .moveTo(colXs[idx], y)
              .lineTo(colXs[idx], y + rowH)
              .lineWidth(0.35)
              .strokeColor('#E2E8F0')
              .stroke();
          }
          const isNumeric =
            c.align === 'right' ||
            typeof r[c.key] === 'number' ||
            ['percentage', 'total', 'present', 'leave', 'absent', 'online', 'offline'].includes(c.key);
          doc
            .font(summary ? 'Helvetica-Bold' : 'Helvetica')
            .fontSize(baseFontSize)
            .fillColor(summary ? '#07152E' : '#0F172A')
            .text(cellTexts[idx], colXs[idx] + 4, y + 4.5, {
              width: Math.max(12, colWidths[idx] - 8),
              height: Math.max(12, rowH - 7),
              ellipsis: true,
              align: c.align || (isNumeric && !summary ? 'right' : 'left'),
            });
        });
        doc.y = y + rowH;
      });
    }

    // Add Page X of Y Footer across all buffered pages (temporarily disable bottom margin so PDFKit never spawns blank pages)
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      const prevBottomMargin = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      doc
        .font('Helvetica')
        .fontSize(7.5)
        .fillColor('#64748B')
        .text(
          `KairoEdge Technologies Private Limited  •  Page ${i + 1} of ${range.count}`,
          margin,
          pageHeight - 20,
          { width: usableWidth, align: 'center', lineBreak: false }
        );
      doc.page.margins.bottom = prevBottomMargin;
    }

    doc.end();
  });
}

function getIsoWeekInfo(dateStr) {
  const [y, m, d] = String(dateStr).split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  const day = dt.getUTCDay() || 7; // Mon=1 .. Sun=7
  const mon = new Date(dt);
  mon.setUTCDate(dt.getUTCDate() - (day - 1));
  const sun = new Date(mon);
  sun.setUTCDate(mon.getUTCDate() + 6);
  const fmt = (obj) =>
    obj.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', timeZone: 'UTC' });
  const weekKey = mon.toISOString().slice(0, 10);
  return { weekKey, label: `${fmt(mon)} - ${fmt(sun)} ${sun.getUTCFullYear()}` };
}

function getMonthInfo(dateStr) {
  const [y, m] = String(dateStr).split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, 1));
  const monthKey = `${y}-${String(m).padStart(2, '0')}`;
  const label = dt.toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' });
  return { monthKey, label };
}

async function fetchAttendanceReportData(req) {
  const { batch_id, domain_id, college, from_date, to_date, mode = 'student-wise', present_mode = '', slot_label = '' } = req.query;
  let sql = `
    SELECT DATE_FORMAT(s.session_date, '%Y-%m-%d') AS session_date,
           b.name AS batch_name,
           COALESCE(d.name, pd.name, 'N/A') AS domain_name,
           u.id AS student_id, u.name AS student_name, u.mobile AS student_mobile, u.email AS student_email,
           COALESCE(NULLIF(TRIM(sp.college), ''), 'Unspecified College') AS college,
           sp.course,
           CASE
             WHEN SUM(CASE WHEN ar.status = 'Present' THEN 1 ELSE 0 END) > 0 THEN 'Present'
             WHEN SUM(CASE WHEN ar.status = 'Leave' THEN 1 ELSE 0 END) > 0 THEN 'Leave'
             WHEN SUM(CASE WHEN ar.status = 'Absent' THEN 1 ELSE 0 END) > 0 THEN 'Absent'
             WHEN MAX(s.open_to) <= NOW() AND (s.session_date < CURDATE() OR COUNT(DISTINCT COALESCE(NULLIF(TRIM(s.slot_label), ''), 'Slot 1')) >= 2) THEN 'Absent'
             ELSE 'Pending'
           END AS status,
           CASE
             WHEN SUM(CASE WHEN ar.status = 'Present' AND ar.mode = 'Online' THEN 1 ELSE 0 END) > 0 THEN 'Online'
             WHEN SUM(CASE WHEN ar.status = 'Present' THEN 1 ELSE 0 END) > 0 THEN 'Offline'
             ELSE '-'
           END AS att_mode,
           COALESCE(MAX(CASE WHEN ar.status = 'Present' THEN COALESCE(s.slot_label, 'Slot 1') ELSE NULL END), '-') AS slot_label,
           COALESCE(NULLIF(TRIM(MAX(NULLIF(TRIM(ar.reason), ''))), ''), '-') AS absent_reason,
           GROUP_CONCAT(DISTINCT s.topic ORDER BY s.id SEPARATOR ' / ') AS topic
    FROM attendance_sessions s
    JOIN batches b ON b.id = s.batch_id AND b.deleted_at IS NULL
    JOIN student_profiles sp ON sp.batch_id = b.id
    JOIN users u ON u.id = sp.user_id AND u.deleted_at IS NULL
    LEFT JOIN domains d ON d.id = COALESCE(sp.domain_id, b.domain_id)
    LEFT JOIN domains pd ON pd.id = sp.preferred_domain_id
    LEFT JOIN attendance_records ar ON ar.session_id = s.id AND ar.student_id = u.id
    WHERE u.role = 'student' AND u.status IN ('approved','active','completed')
  `;
  const params = [];

  if (req.user.role === 'teacher') {
    sql += ' AND (b.teacher_id = ? OR EXISTS (SELECT 1 FROM batch_teachers bt WHERE bt.batch_id = b.id AND bt.teacher_id = ?))';
    params.push(req.user.id, req.user.id);
  }
  if (batch_id) {
    sql += ' AND b.id = ?';
    params.push(Number(batch_id));
  }
  if (domain_id) {
    sql += ' AND (sp.domain_id = ? OR sp.preferred_domain_id = ? OR b.domain_id = ?)';
    params.push(Number(domain_id), Number(domain_id), Number(domain_id));
  }
  if (college) {
    sql += ' AND sp.college LIKE ?';
    params.push(`%${college}%`);
  }
  if (from_date) {
    sql += ' AND s.session_date >= ?';
    params.push(from_date);
  }
  if (to_date) {
    sql += ' AND s.session_date <= ?';
    params.push(to_date);
  }
  sql += ` GROUP BY s.session_date, b.id, b.name, COALESCE(d.name, pd.name, 'N/A'),
                    u.id, u.name, u.mobile, u.email, COALESCE(NULLIF(TRIM(sp.college), ''), 'Unspecified College'), sp.course`;
  sql += ' ORDER BY s.session_date DESC, u.name ASC';
  let raw = await query(sql, params);
  if (present_mode === 'Online') {
    raw = raw.filter((r) => r.status === 'Present' && r.att_mode === 'Online');
  } else if (present_mode === 'Offline') {
    raw = raw.filter((r) => r.status === 'Present' && r.att_mode !== 'Online');
  }
  if (slot_label) {
    raw = raw.filter((r) => r.slot_label === slot_label);
  }

  const tallyStats = (target, r) => {
    target.total += 1;
    if (r.status === 'Present') {
      target.present += 1;
      if (r.att_mode === 'Online') target.online += 1;
      else target.offline += 1;
    } else if (r.status === 'Leave') {
      target.leave += 1;
    } else if (r.status === 'Absent') {
      target.absent += 1;
    }
  };

  const appendAttendanceTotalRow = (rows, labelKey) => {
    if (!rows.length) return rows;
    const sum = rows.reduce(
      (acc, r) => {
        acc.total += Number(r.total || 0);
        acc.present += Number(r.present || 0);
        acc.online += Number(r.online || 0);
        acc.offline += Number(r.offline || 0);
        acc.leave += Number(r.leave || 0);
        acc.absent += Number(r.absent || 0);
        return acc;
      },
      { total: 0, present: 0, online: 0, offline: 0, leave: 0, absent: 0 }
    );
    const totalRow = {};
    totalRow[labelKey] = `TOTAL (${rows.length})`;
    Object.assign(totalRow, sum, {
      percentage: sum.total > 0 ? `${Math.round((sum.present / sum.total) * 100)}%` : '0%',
    });
    return [...rows, totalRow];
  };

  if (mode === 'daily') {
    const columns = [
      { label: 'Date', key: 'session_date', width: 11 },
      { label: 'Student Name', key: 'student_name', width: 19 },
      { label: 'Mobile', key: 'student_mobile', width: 12 },
      { label: 'College', key: 'college', width: 21 },
      { label: 'Internship', key: 'batch_name', width: 16 },
      { label: 'Slot', key: 'slot_label', width: 9 },
      { label: 'Mode', key: 'att_mode', width: 10 },
      { label: 'Status', key: 'status', width: 10 },
      { label: 'Absence Reason', key: 'absent_reason', width: 24 },
    ];
    let rowsOut = raw;
    if (raw.length > 0) {
      const onlineC = raw.filter((r) => r.status === 'Present' && r.att_mode === 'Online').length;
      const offlineC = raw.filter((r) => r.status === 'Present' && r.att_mode !== 'Online').length;
      const slot1C = raw.filter((r) => r.status === 'Present' && r.slot_label === 'Slot 1').length;
      const slot2C = raw.filter((r) => r.status === 'Present' && r.slot_label === 'Slot 2').length;
      const leaveC = raw.filter((r) => r.status === 'Leave').length;
      const absentC = raw.filter((r) => r.status === 'Absent').length;
      const reasonC = raw.filter((r) => r.absent_reason && r.absent_reason !== '-').length;
      rowsOut = [
        ...raw,
        {
          session_date: `TOTAL (${raw.length})`,
          student_name: `Present: ${onlineC + offlineC}`,
          student_mobile: '',
          college: `Leave: ${leaveC} | Absent: ${absentC}`,
          batch_name: '',
          slot_label: `S1:${slot1C} S2:${slot2C}`,
          att_mode: `On:${onlineC} Off:${offlineC}`,
          status: `${onlineC + offlineC} Present`,
          absent_reason: reasonC > 0 ? `${reasonC} Reason(s)` : '-',
        },
      ];
    }
    return {
      columns,
      rows: rowsOut,
      title: college ? `Daily Attendance Register — ${college}` : 'Daily Attendance Register',
    };
  }

  if (mode === 'weekly') {
    const map = new Map();
    for (const r of raw) {
      const { weekKey, label } = getIsoWeekInfo(r.session_date);
      const key = `${weekKey}__${r.student_id}`;
      if (!map.has(key)) {
        map.set(key, {
          weekKey,
          period: label,
          student_name: r.student_name,
          student_mobile: r.student_mobile,
          college: r.college,
          batch_name: r.batch_name,
          domain_name: r.domain_name,
          total: 0,
          present: 0,
          online: 0,
          offline: 0,
          leave: 0,
          absent: 0,
        });
      }
      tallyStats(map.get(key), r);
    }
    const baseRows = Array.from(map.values())
      .sort((a, b) => b.weekKey.localeCompare(a.weekKey) || a.student_name.localeCompare(b.student_name))
      .map((e) => ({
        ...e,
        percentage: e.total > 0 ? `${Math.round((e.present / e.total) * 100)}%` : '0%',
      }));
    const columns = [
      { label: 'Week Period', key: 'period', width: 20 },
      { label: 'Student Name', key: 'student_name', width: 22 },
      { label: 'Mobile', key: 'student_mobile', width: 12 },
      { label: 'College', key: 'college', width: 24 },
      { label: 'Internship', key: 'batch_name', width: 18 },
      { label: 'Total Days', key: 'total', width: 10, align: 'right' },
      { label: 'Present', key: 'present', width: 9, align: 'right' },
      { label: 'Online', key: 'online', width: 8, align: 'right' },
      { label: 'Offline', key: 'offline', width: 8, align: 'right' },
      { label: 'Leave', key: 'leave', width: 8, align: 'right' },
      { label: 'Absent', key: 'absent', width: 8, align: 'right' },
      { label: 'Att %', key: 'percentage', width: 9, align: 'right' },
    ];
    return {
      columns,
      rows: appendAttendanceTotalRow(baseRows, 'period'),
      title: college ? `Weekly Attendance Report — ${college}` : 'Weekly Attendance Report',
    };
  }

  if (mode === 'monthly') {
    const map = new Map();
    for (const r of raw) {
      const { monthKey, label } = getMonthInfo(r.session_date);
      const key = `${monthKey}__${r.student_id}`;
      if (!map.has(key)) {
        map.set(key, {
          monthKey,
          period: label,
          student_name: r.student_name,
          student_mobile: r.student_mobile,
          college: r.college,
          batch_name: r.batch_name,
          domain_name: r.domain_name,
          total: 0,
          present: 0,
          online: 0,
          offline: 0,
          leave: 0,
          absent: 0,
        });
      }
      tallyStats(map.get(key), r);
    }
    const baseRows = Array.from(map.values())
      .sort((a, b) => b.monthKey.localeCompare(a.monthKey) || a.student_name.localeCompare(b.student_name))
      .map((e) => ({
        ...e,
        percentage: e.total > 0 ? `${Math.round((e.present / e.total) * 100)}%` : '0%',
      }));
    const columns = [
      { label: 'Month', key: 'period', width: 14 },
      { label: 'Student Name', key: 'student_name', width: 22 },
      { label: 'Mobile', key: 'student_mobile', width: 12 },
      { label: 'College', key: 'college', width: 24 },
      { label: 'Internship', key: 'batch_name', width: 18 },
      { label: 'Total Days', key: 'total', width: 10, align: 'right' },
      { label: 'Present', key: 'present', width: 9, align: 'right' },
      { label: 'Online', key: 'online', width: 8, align: 'right' },
      { label: 'Offline', key: 'offline', width: 8, align: 'right' },
      { label: 'Leave', key: 'leave', width: 8, align: 'right' },
      { label: 'Absent', key: 'absent', width: 8, align: 'right' },
      { label: 'Att %', key: 'percentage', width: 9, align: 'right' },
    ];
    return {
      columns,
      rows: appendAttendanceTotalRow(baseRows, 'period'),
      title: college ? `Monthly Attendance Report — ${college}` : 'Monthly Attendance Report',
    };
  }

  if (mode === 'college-wise') {
    const map = new Map();
    for (const r of raw) {
      const cName = r.college || 'Unspecified College';
      if (!map.has(cName)) {
        map.set(cName, {
          college: cName,
          studentsSet: new Set(),
          total: 0,
          present: 0,
          online: 0,
          offline: 0,
          leave: 0,
          absent: 0,
        });
      }
      const entry = map.get(cName);
      entry.studentsSet.add(r.student_id);
      tallyStats(entry, r);
    }
    const baseRows = Array.from(map.values())
      .map((e) => ({
        college: e.college,
        student_count: e.studentsSet.size,
        total: e.total,
        present: e.present,
        online: e.online,
        offline: e.offline,
        leave: e.leave,
        absent: e.absent,
        percentage: e.total > 0 ? `${Math.round((e.present / e.total) * 100)}%` : '0%',
      }))
      .sort((a, b) => b.student_count - a.student_count || a.college.localeCompare(b.college));

    const columns = [
      { label: 'College Name', key: 'college', width: 34 },
      { label: 'Students', key: 'student_count', width: 10, align: 'right' },
      { label: 'Total Days', key: 'total', width: 12, align: 'right' },
      { label: 'Present', key: 'present', width: 10, align: 'right' },
      { label: 'Online', key: 'online', width: 9, align: 'right' },
      { label: 'Offline', key: 'offline', width: 9, align: 'right' },
      { label: 'Leave', key: 'leave', width: 9, align: 'right' },
      { label: 'Absent', key: 'absent', width: 9, align: 'right' },
      { label: 'Attendance %', key: 'percentage', width: 12, align: 'right' },
    ];
    const rows = appendAttendanceTotalRow(baseRows, 'college');
    if (rows.length > 0 && baseRows.length > 0) {
      rows[rows.length - 1].student_count = baseRows.reduce((s, r) => s + r.student_count, 0);
    }
    return { columns, rows, title: 'College-Wise Attendance Summary Report' };
  }

  // Default: student-wise
  const map = new Map();
  for (const r of raw) {
    if (!map.has(r.student_id)) {
      map.set(r.student_id, {
        student_name: r.student_name,
        student_mobile: r.student_mobile,
        student_email: r.student_email,
        college: r.college,
        batch_name: r.batch_name,
        domain_name: r.domain_name,
        total: 0,
        present: 0,
        online: 0,
        offline: 0,
        leave: 0,
        absent: 0,
        reasons: [],
      });
    }
    const entry = map.get(r.student_id);
    tallyStats(entry, r);
    if (r.absent_reason && r.absent_reason !== '-') {
      entry.reasons.push(`${r.session_date}: ${r.absent_reason}`);
    }
  }
  const baseRows = Array.from(map.values()).map((e) => ({
    ...e,
    absence_reasons: e.reasons.length ? e.reasons.slice(0, 3).join(' | ') : '-',
    percentage: e.total > 0 ? `${Math.round((e.present / e.total) * 100)}%` : '0%',
  }));
  const columns = [
    { label: 'Student Name', key: 'student_name', width: 20 },
    { label: 'Mobile', key: 'student_mobile', width: 12 },
    { label: 'College', key: 'college', width: 22 },
    { label: 'Internship', key: 'batch_name', width: 16 },
    { label: 'Total Days', key: 'total', width: 9, align: 'right' },
    { label: 'Present', key: 'present', width: 8, align: 'right' },
    { label: 'Online', key: 'online', width: 8, align: 'right' },
    { label: 'Offline', key: 'offline', width: 8, align: 'right' },
    { label: 'Leave', key: 'leave', width: 7, align: 'right' },
    { label: 'Absent', key: 'absent', width: 7, align: 'right' },
    { label: 'Att %', key: 'percentage', width: 8, align: 'right' },
    { label: 'Absence Reasons', key: 'absence_reasons', width: 26 },
  ];
  return {
    columns,
    rows: appendAttendanceTotalRow(baseRows, 'student_name'),
    title: college ? `Student Attendance Summary — ${college}` : 'Attendance Summary Report (Student-Wise)',
  };
}

async function fetchTaskReportData(req) {
  const { batch_id, domain_id, college, status, from_date, to_date, mode = 'detailed' } = req.query;
  let sql = `
    SELECT t.title AS task_title,
           DATE_FORMAT(t.deadline, '%Y-%m-%d') AS deadline,
           COALESCE(b.name, 'General') AS batch_name,
           COALESCE(d.name, pd.name, 'All Tracks') AS domain_name,
           u.id AS student_id, u.name AS student_name, u.mobile AS student_mobile, u.email AS student_email,
           COALESCE(NULLIF(TRIM(sp.college), ''), 'Unspecified College') AS college,
           sp.course,
           COALESCE(ts.status, 'Pending') AS submission_status,
           ts.remark,
           COALESCE(DATE_FORMAT(ts.submitted_at, '%Y-%m-%d %H:%i'), '-') AS submitted_at
    FROM tasks t
    LEFT JOIN batches b ON b.id = t.batch_id
    JOIN student_profiles sp ON (
      (t.student_id IS NOT NULL AND sp.user_id = t.student_id)
      OR (
        t.student_id IS NULL
        AND (sp.batch_id = t.batch_id OR (t.batch_id IS NULL AND sp.domain_id = t.domain_id))
      )
    )
    JOIN users u ON u.id = sp.user_id AND u.deleted_at IS NULL
    LEFT JOIN domains d ON d.id = COALESCE(t.domain_id, sp.domain_id)
    LEFT JOIN domains pd ON pd.id = sp.preferred_domain_id
    LEFT JOIN task_submissions ts ON ts.task_id = t.id AND ts.student_id = u.id
    WHERE t.deleted_at IS NULL AND t.is_assigned = 1 AND u.role = 'student' AND u.status IN ('approved','active','completed')
  `;
  const params = [];

  if (req.user.role === 'teacher') {
    sql += ' AND (t.created_by = ? OR b.teacher_id = ? OR EXISTS (SELECT 1 FROM batch_teachers bt WHERE bt.batch_id = b.id AND bt.teacher_id = ?))';
    params.push(req.user.id, req.user.id, req.user.id);
  }
  if (batch_id) {
    sql += ' AND (t.batch_id = ? OR sp.batch_id = ?)';
    params.push(Number(batch_id), Number(batch_id));
  }
  if (domain_id) {
    sql += ' AND (t.domain_id = ? OR sp.domain_id = ?)';
    params.push(Number(domain_id), Number(domain_id));
  }
  if (college) {
    sql += ' AND sp.college LIKE ?';
    params.push(`%${college}%`);
  }
  if (status) {
    sql += " AND COALESCE(ts.status, 'Pending') = ?";
    params.push(status);
  }
  if (from_date) {
    sql += ' AND t.deadline >= ?';
    params.push(from_date);
  }
  if (to_date) {
    sql += ' AND t.deadline <= ?';
    params.push(to_date);
  }
  sql += ' ORDER BY t.deadline DESC, sp.college ASC, u.name ASC';
  const rows = await query(sql, params);

  if (mode === 'college-wise') {
    const map = new Map();
    for (const r of rows) {
      const cName = r.college || 'Unspecified College';
      if (!map.has(cName)) {
        map.set(cName, {
          college: cName,
          studentsSet: new Set(),
          total_tasks: 0,
          reviewed: 0,
          submitted: 0,
          pending: 0,
        });
      }
      const entry = map.get(cName);
      entry.studentsSet.add(r.student_id);
      entry.total_tasks += 1;
      if (r.submission_status === 'Reviewed') entry.reviewed += 1;
      else if (r.submission_status === 'Submitted') entry.submitted += 1;
      else entry.pending += 1;
    }
    const summaryRows = Array.from(map.values())
      .map((e) => {
        const done = e.reviewed + e.submitted;
        return {
          college: e.college,
          student_count: e.studentsSet.size,
          total_tasks: e.total_tasks,
          reviewed: e.reviewed,
          submitted: e.submitted,
          pending: e.pending,
          completion_pct: e.total_tasks > 0 ? `${Math.round((done / e.total_tasks) * 100)}%` : '0%',
        };
      })
      .sort((a, b) => b.total_tasks - a.total_tasks || a.college.localeCompare(b.college));

    if (summaryRows.length > 0) {
      const totTasks = summaryRows.reduce((s, r) => s + r.total_tasks, 0);
      const totRev = summaryRows.reduce((s, r) => s + r.reviewed, 0);
      const totSub = summaryRows.reduce((s, r) => s + r.submitted, 0);
      const totPend = summaryRows.reduce((s, r) => s + r.pending, 0);
      summaryRows.push({
        college: `TOTAL (${summaryRows.length} Colleges)`,
        student_count: summaryRows.reduce((s, r) => s + r.student_count, 0),
        total_tasks: totTasks,
        reviewed: totRev,
        submitted: totSub,
        pending: totPend,
        completion_pct: totTasks > 0 ? `${Math.round(((totRev + totSub) / totTasks) * 100)}%` : '0%',
      });
    }

    const columns = [
      { label: 'College Name', key: 'college', width: 34 },
      { label: 'Students', key: 'student_count', width: 11, align: 'right' },
      { label: 'Tasks Assigned', key: 'total_tasks', width: 14, align: 'right' },
      { label: 'Verified', key: 'reviewed', width: 11, align: 'right' },
      { label: 'Submitted', key: 'submitted', width: 11, align: 'right' },
      { label: 'Pending', key: 'pending', width: 11, align: 'right' },
      { label: 'Done %', key: 'completion_pct', width: 11, align: 'right' },
    ];
    return { columns, rows: summaryRows, title: 'College-Wise Work & Task Summary Report' };
  }

  const columns = [
    { label: 'Task Title', key: 'task_title', width: 24 },
    { label: 'Deadline', key: 'deadline', width: 12 },
    { label: 'Student Name', key: 'student_name', width: 20 },
    { label: 'Mobile', key: 'student_mobile', width: 12 },
    { label: 'College', key: 'college', width: 26 },
    { label: 'Internship', key: 'batch_name', width: 18 },
    { label: 'Domain', key: 'domain_name', width: 18 },
    { label: 'Status', key: 'submission_status', width: 11 },
    { label: 'Submitted At', key: 'submitted_at', width: 16 },
    { label: 'Remark', key: 'remark', width: 22 },
  ];
  return {
    columns,
    rows,
    title: college ? `Work & Task Report — ${college}` : 'Work, Task & Submission Report',
  };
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
  const { batch_id, domain_id, college, course, internship_type, duration_label, duration_months, status } = req.query;
  let sql = `
    SELECT u.name, u.email, u.mobile, u.status,
           sp.college, sp.course, sp.year, sp.internship_type,
           COALESCE(sp.duration_label, CONCAT(sp.duration_months, ' Months')) AS duration_label,
           sp.start_date, sp.end_date,
           COALESCE(d.name, pd.name) AS domain_name,
           COALESCE(b.name, rb.name, 'Unassigned') AS batch_name
    FROM users u
    JOIN student_profiles sp ON sp.user_id = u.id
    LEFT JOIN domains d ON d.id = sp.domain_id
    LEFT JOIN domains pd ON pd.id = sp.preferred_domain_id
    LEFT JOIN batches b ON b.id = sp.batch_id
    LEFT JOIN batches rb ON rb.id = sp.requested_batch_id
    WHERE u.role = 'student' AND u.deleted_at IS NULL
  `;
  const params = [];

  if (batch_id) {
    sql += ' AND COALESCE(sp.batch_id, sp.requested_batch_id) = ?';
    params.push(Number(batch_id));
  }
  if (domain_id) {
    sql += ' AND (sp.domain_id = ? OR sp.preferred_domain_id = ?)';
    params.push(Number(domain_id), Number(domain_id));
  }
  if (college) {
    sql += ' AND sp.college LIKE ?';
    params.push(`%${college}%`);
  }
  if (course) {
    sql += ' AND sp.course = ?';
    params.push(course);
  }
  if (internship_type) {
    sql += ' AND sp.internship_type = ?';
    params.push(internship_type);
  }
  if (duration_label) {
    sql += ' AND sp.duration_label = ?';
    params.push(duration_label);
  } else if (duration_months) {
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
    { label: 'Year', key: 'year', width: 12 },
    { label: 'Type', key: 'internship_type', width: 18 },
    { label: 'Duration', key: 'duration_label', width: 14 },
    { label: 'Domain', key: 'domain_name', width: 22 },
    { label: 'Internship', key: 'batch_name', width: 18 },
    { label: 'Status', key: 'status', width: 12 },
  ];
  return { columns, rows, title: 'Student Master List' };
}

async function fetchLetterRegisterReportData(req) {
  const { type, batch_id, domain_id, college, from_date, to_date } = req.query;
  let sql = `
    SELECT l.ref_no, l.type, DATE_FORMAT(l.generated_at, '%Y-%m-%d %H:%i') AS generated_at, l.download_count,
           u.name AS student_name, u.email AS student_email, u.mobile AS student_mobile,
           sp.college, COALESCE(d.name, pd.name) AS domain_name,
           COALESCE(b.name, 'Unassigned') AS batch_name,
           g.name AS generated_by_name
    FROM letters l
    JOIN users u ON u.id = l.student_id
    JOIN student_profiles sp ON sp.user_id = u.id
    LEFT JOIN domains d ON d.id = sp.domain_id
    LEFT JOIN domains pd ON pd.id = sp.preferred_domain_id
    LEFT JOIN batches b ON b.id = sp.batch_id
    LEFT JOIN users g ON g.id = l.generated_by
    WHERE l.deleted_at IS NULL AND u.deleted_at IS NULL
  `;
  const params = [];
  if (type) {
    sql += ' AND l.type = ?';
    params.push(type);
  }
  if (batch_id) {
    sql += ' AND COALESCE(sp.batch_id, sp.requested_batch_id) = ?';
    params.push(Number(batch_id));
  }
  if (domain_id) {
    sql += ' AND (sp.domain_id = ? OR sp.preferred_domain_id = ?)';
    params.push(Number(domain_id), Number(domain_id));
  }
  if (college) {
    sql += ' AND sp.college LIKE ?';
    params.push(`%${college}%`);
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
    { label: 'Mobile', key: 'student_mobile', width: 14 },
    { label: 'College', key: 'college', width: 26 },
    { label: 'Internship', key: 'batch_name', width: 18 },
    { label: 'Domain', key: 'domain_name', width: 22 },
    { label: 'Generated By', key: 'generated_by_name', width: 20 },
    { label: 'Generated At', key: 'generated_at', width: 18 },
    { label: 'Downloads', key: 'download_count', width: 10 },
  ];
  return { columns, rows, title: 'Certificate & Letter Register' };
}

async function fetchFeeReportData(req) {
  const {
    batch_id,
    domain_id,
    college,
    course,
    fee_status,
    fee_group_id,
    payment_mode,
    from_date,
    to_date,
  } = req.query;

  let sql = `
    SELECT u.id, u.name, u.mobile, u.email, sp.college, sp.course, sp.year,
           sp.is_free, sp.custom_original_fee, sp.custom_fee, sp.fee_note, sp.fee_group_id,
           fg.name AS fee_group_name, fg.tier_label AS fee_group_tier,
           COALESCE(b.name, rb.name, 'Unassigned') AS batch_name,
           COALESCE(d.name, pd.name, 'N/A') AS domain_name,
           COALESCE(b.original_fee, rb.original_fee, b.default_fee, rb.default_fee, 0) AS batch_original_fee,
           COALESCE(b.default_fee, rb.default_fee, 0) AS batch_default_fee
    FROM users u
    JOIN student_profiles sp ON sp.user_id = u.id
    LEFT JOIN fee_groups fg ON fg.id = sp.fee_group_id AND fg.deleted_at IS NULL
    LEFT JOIN batches b ON b.id = sp.batch_id
    LEFT JOIN batches rb ON rb.id = sp.requested_batch_id
    LEFT JOIN domains d ON d.id = sp.domain_id
    LEFT JOIN domains pd ON pd.id = sp.preferred_domain_id
    WHERE u.role = 'student' AND u.deleted_at IS NULL
  `;
  const params = [];
  if (batch_id) {
    sql += ' AND COALESCE(sp.batch_id, sp.requested_batch_id) = ?';
    params.push(Number(batch_id));
  }
  if (domain_id) {
    sql += ' AND (sp.domain_id = ? OR sp.preferred_domain_id = ?)';
    params.push(Number(domain_id), Number(domain_id));
  }
  if (college) {
    sql += ' AND sp.college LIKE ?';
    params.push(`%${college}%`);
  }
  if (course) {
    sql += ' AND sp.course = ?';
    params.push(course);
  }
  if (fee_group_id === 'INGROUP') {
    sql += ' AND sp.fee_group_id IS NOT NULL';
  } else if (fee_group_id === 'NOGROUP') {
    sql += ' AND sp.fee_group_id IS NULL';
  } else if (fee_group_id) {
    sql += ' AND sp.fee_group_id = ?';
    params.push(Number(fee_group_id));
  }
  sql += ' ORDER BY u.created_at DESC';
  const raw = await query(sql, params);

  const studentIds = raw.map((r) => r.id);
  const payByStudent = {};
  if (studentIds.length) {
    const placeholders = studentIds.map(() => '?').join(',');
    let paySql = `
      SELECT fp.student_id, fp.receipt_no, fp.installment_label, fp.amount,
             fp.payment_mode, fp.transaction_ref,
             DATE_FORMAT(fp.payment_date, '%Y-%m-%d') AS payment_date
      FROM fee_payments fp
      WHERE fp.deleted_at IS NULL AND fp.student_id IN (${placeholders})
    `;
    const payParams = [...studentIds];
    if (payment_mode) {
      paySql += ' AND fp.payment_mode = ?';
      payParams.push(payment_mode);
    }
    if (from_date) {
      paySql += ' AND fp.payment_date >= ?';
      payParams.push(from_date);
    }
    if (to_date) {
      paySql += ' AND fp.payment_date <= ?';
      payParams.push(to_date);
    }
    paySql += ' ORDER BY fp.payment_date DESC, fp.id DESC';
    const pays = await query(paySql, payParams);
    for (const p of pays) {
      if (!payByStudent[p.student_id]) payByStudent[p.student_id] = [];
      payByStudent[p.student_id].push(p);
    }
  }

  let rows = [];
  for (const r of raw) {
    const stuPays = payByStudent[r.id] || [];
    if ((payment_mode || from_date || to_date) && stuPays.length === 0) {
      continue;
    }
    const isFree = Boolean(Number(r.is_free));
    const batchPay = Number(r.batch_default_fee || 0);
    const batchOrig = Math.max(batchPay, Number(r.batch_original_fee || batchPay));
    const hasCustomFee = r.custom_fee !== null && r.custom_fee !== undefined;
    const hasCustomOrig = r.custom_original_fee !== null && r.custom_original_fee !== undefined;
    const payable = isFree ? 0 : hasCustomFee ? Number(r.custom_fee) : batchPay;
    const mrp = isFree
      ? Number(r.custom_original_fee ?? batchOrig)
      : hasCustomFee
      ? Math.max(payable, Number(hasCustomOrig ? r.custom_original_fee : payable))
      : batchOrig;
    const paid = stuPays.reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const remaining = isFree ? 0 : Math.max(0, Number((payable - paid).toFixed(2)));
    let computedStatus = 'Not Set';
    if (isFree) computedStatus = 'Free';
    else if (payable > 0) computedStatus = paid >= payable ? 'Paid' : paid > 0 ? 'Partial' : 'Unpaid';
    else if (paid > 0) computedStatus = 'Partial';

    const receiptNos = stuPays.map((p) => p.receipt_no).filter(Boolean).join(', ') || '—';
    const paymentModes = [...new Set(stuPays.map((p) => p.payment_mode).filter(Boolean))].join(', ') || '—';
    const paymentDetails =
      stuPays
        .map(
          (p) =>
            `${p.payment_date}: Rs.${Number(p.amount).toLocaleString('en-IN')} (${p.installment_label}, ${p.payment_mode}${
              p.transaction_ref ? `, Ref:${p.transaction_ref}` : ''
            })`
        )
        .join(' | ') || '—';

    rows.push({
      name: r.name,
      mobile: r.mobile,
      email: r.email,
      college: r.college || '—',
      course: r.course || '—',
      batch_name: r.batch_name,
      domain_name: r.domain_name,
      group_label: r.fee_group_name
        ? `${r.fee_group_name} (${r.fee_group_tier})`
        : r.fee_note || 'Individual',
      original_fee: Number(mrp.toFixed(2)),
      total_fee: Number(payable.toFixed(2)),
      paid_amount: Number(paid.toFixed(2)),
      remaining_amount: remaining,
      fee_status: computedStatus,
      installment_count: stuPays.length,
      last_payment_date: stuPays[0]?.payment_date || '—',
      payment_modes: paymentModes,
      receipt_nos: receiptNos,
      payment_details: paymentDetails,
    });
  }

  if (fee_status) {
    rows = rows.filter((r) => r.fee_status === fee_status);
  }

  if (rows.length > 0) {
    const totPayable = rows.reduce((s, r) => s + Number(r.total_fee || 0), 0);
    const totPaid = rows.reduce((s, r) => s + Number(r.paid_amount || 0), 0);
    const totRem = rows.reduce((s, r) => s + Number(r.remaining_amount || 0), 0);
    const totSteps = rows.reduce((s, r) => s + Number(r.installment_count || 0), 0);
    const paidCnt = rows.filter((r) => r.fee_status === 'Paid').length;
    const partCnt = rows.filter((r) => r.fee_status === 'Partial').length;
    const unpaidCnt = rows.filter((r) => r.fee_status === 'Unpaid').length;
    const freeCnt = rows.filter((r) => r.fee_status === 'Free').length;
    rows.push({
      name: `TOTAL (${rows.length} Students)`,
      mobile: '—',
      email: '—',
      college: '—',
      course: `Paid:${paidCnt} Partial:${partCnt}`,
      batch_name: `Unpaid:${unpaidCnt} Free:${freeCnt}`,
      domain_name: '—',
      group_label: 'SUMMARY',
      original_fee: rows.reduce((s, r) => s + Number(r.original_fee || 0), 0),
      total_fee: Number(totPayable.toFixed(2)),
      paid_amount: Number(totPaid.toFixed(2)),
      remaining_amount: Number(totRem.toFixed(2)),
      fee_status: 'TOTAL',
      installment_count: totSteps,
      last_payment_date: '—',
      payment_modes: '—',
      receipt_nos: '—',
      payment_details: '—',
    });
  }

  const columns = [
    { label: 'Student Name', key: 'name', width: 22 },
    { label: 'Mobile', key: 'mobile', width: 13 },
    { label: 'Email', key: 'email', width: 24 },
    { label: 'College', key: 'college', width: 26 },
    { label: 'Course', key: 'course', width: 14 },
    { label: 'Internship', key: 'batch_name', width: 20 },
    { label: 'Domain', key: 'domain_name', width: 18 },
    { label: 'Group / Plan', key: 'group_label', width: 22 },
    { label: 'MRP (Rs)', key: 'original_fee', width: 11 },
    { label: 'Payable (Rs)', key: 'total_fee', width: 12 },
    { label: 'Paid (Rs)', key: 'paid_amount', width: 11 },
    { label: 'Remaining (Rs)', key: 'remaining_amount', width: 13 },
    { label: 'Status', key: 'fee_status', width: 11 },
    { label: 'Steps', key: 'installment_count', width: 7 },
    { label: 'Last Paid', key: 'last_payment_date', width: 12 },
    { label: 'Modes', key: 'payment_modes', width: 14 },
    { label: 'Receipt Nos', key: 'receipt_nos', width: 24 },
    { label: 'Payment Details', key: 'payment_details', width: 38 },
  ];
  return { columns, rows, title: 'Fees & Collection Complete Report' };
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
    sql += ' AND (p.created_by = ? OR b.teacher_id = ? OR EXISTS (SELECT 1 FROM batch_teachers bt WHERE bt.batch_id = b.id AND bt.teacher_id = ?))';
    params.push(req.user.id, req.user.id, req.user.id);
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
    if (reportType === 'fees' && req.user.role === 'teacher') {
      const tRows = await query('SELECT permissions FROM users WHERE id = ?', [req.user.id]);
      const perms = parseTeacherPermissions(tRows[0]?.permissions);
      if (!perms.can_manage_fees) {
        return res.status(403).json({ error: 'You do not have permission to export fee reports' });
      }
    }

    let data;
    if (reportType === 'attendance') data = await fetchAttendanceReportData(req);
    else if (reportType === 'tasks') data = await fetchTaskReportData(req);
    else if (reportType === 'demos') data = await fetchDemoReportData(req);
    else if (reportType === 'students') data = await fetchStudentMasterReportData(req);
    else if (reportType === 'letters') data = await fetchLetterRegisterReportData(req);
    else if (reportType === 'projects') data = await fetchProjectsReportData(req);
    else if (reportType === 'fees') data = await fetchFeeReportData(req);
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
      const buf = await toExcelBuffer(
        data.title,
        data.columns,
        data.rows,
        `Total Records: ${data.rows.length} | Generated: ${new Date().toLocaleString('en-IN')}`
      );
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

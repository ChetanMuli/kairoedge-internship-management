const PDFDocument = require('pdfkit');
const { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, ImageRun, BorderStyle } = require('docx');
const QRCode = require('qrcode');
const fs = require('fs');
const path = require('path');
const { query, getPool } = require('../config/db');
const { formatDateReadable } = require('../utils/helpers');

const PREFIX_MAP = {
  offer: 'OFR',
  joining: 'JOI',
  completion: 'CMP',
};

const TITLE_MAP = {
  offer: 'OfferLetter',
  joining: 'JoiningLetter',
  completion: 'CompletionCertificate',
};

const DISPLAY_TITLE_MAP = {
  offer: 'INTERNSHIP OFFER LETTER',
  joining: 'INTERNSHIP JOINING LETTER',
  completion: 'INTERNSHIP COMPLETION CERTIFICATE',
};

function resolveAssetPath(relPath) {
  if (!relPath) return null;
  const cleaned = relPath.replace(/^\/+/, '');
  const full = path.join(__dirname, '..', '..', cleaned);
  return fs.existsSync(full) ? full : null;
}

async function getStudentAttendanceStats(studentId, batchId) {
  if (!batchId) return { present: 0, total: 0, percentage: 0 };
  const rows = await query(
    `SELECT
       COUNT(DISTINCT s.id) AS total_sessions,
       COUNT(DISTINCT CASE WHEN ar.status = 'Present' THEN s.id END) AS present_count
     FROM attendance_sessions s
     LEFT JOIN attendance_records ar ON ar.session_id = s.id AND ar.student_id = ?
     WHERE s.batch_id = ? AND (s.open_to <= NOW() OR ar.id IS NOT NULL)`,
    [studentId, batchId]
  );
  const total = Number(rows[0]?.total_sessions || 0);
  const present = Number(rows[0]?.present_count || 0);
  const percentage = total > 0 ? Math.round((present / total) * 100) : 100;
  return { present, total, percentage };
}

async function getStudentLetterContext(studentId) {
  const rows = await query(
    `SELECT u.id, u.name, u.email, u.mobile, u.status,
            sp.college, sp.course, sp.year, sp.internship_type, sp.duration_months, sp.duration_label,
            CASE
              WHEN b.start_date IS NOT NULL
                   AND (sp.start_date IS NULL OR sp.start_date = DATE(u.created_at) OR sp.start_date = DATE(u.updated_at))
                THEN b.start_date
              ELSE COALESCE(sp.start_date, b.start_date, rb.start_date)
            END AS start_date,
            COALESCE(sp.end_date, b.end_date, rb.end_date) AS end_date,
            sp.batch_id, sp.domain_id,
            COALESCE(d.name, pd.name, 'General Engineering') AS domain_name,
            COALESCE(b.name, 'Unassigned') AS batch_name
     FROM users u
     JOIN student_profiles sp ON sp.user_id = u.id
     LEFT JOIN domains d ON d.id = sp.domain_id
     LEFT JOIN domains pd ON pd.id = sp.preferred_domain_id
     LEFT JOIN batches b ON b.id = sp.batch_id
     LEFT JOIN batches rb ON rb.id = sp.requested_batch_id
     WHERE u.id = ? AND u.role = 'student'`,
    [studentId]
  );
  if (!rows.length) return null;
  const student = rows[0];
  const attendance = await getStudentAttendanceStats(student.id, student.batch_id);
  return { ...student, attendance };
}

async function ensureLetterRecord({ studentId, type, generatedBy, assignToStudent = true, incrementDownload = true }) {
  const conn = await getPool().getConnection();
  try {
    const settingsRows = await conn.query('SELECT * FROM company_settings WHERE id = 1');
    const settings = settingsRows[0][0] || {};
    const student = await getStudentLetterContext(studentId);
    if (!student) {
      throw Object.assign(new Error('Student not found'), { statusCode: 404 });
    }

    if (type === 'offer' && !['approved', 'active', 'completed'].includes(student.status)) {
      throw Object.assign(new Error('Student must be approved before generating an Offer Letter'), {
        statusCode: 400,
      });
    }

    if (type === 'joining' && !['approved', 'active', 'completed'].includes(student.status)) {
      throw Object.assign(new Error('Student must be approved before generating a Joining Letter'), {
        statusCode: 400,
      });
    }

    if (type === 'completion') {
      if (!['approved', 'active', 'completed'].includes(student.status)) {
        throw Object.assign(
          new Error('Student must be approved or active before issuing a Completion Certificate'),
          { statusCode: 400 }
        );
      }
    }

    const [existing] = await conn.query(
      'SELECT * FROM letters WHERE student_id = ? AND type = ?',
      [studentId, type]
    );

    let letterRecord;
    if (existing.length) {
      if (type === 'joining' && student.status === 'approved') {
        await conn.query("UPDATE users SET status = 'active' WHERE id = ?", [studentId]);
      } else if (type === 'completion' && student.status !== 'completed') {
        await conn.query("UPDATE users SET status = 'completed' WHERE id = ?", [studentId]);
      }
      const wasDeleted = Boolean(existing[0].deleted_at);
      if (assignToStudent) {
        await conn.query(
          `UPDATE letters
           SET assigned_to_student = 1,
               deleted_at = NULL,
               generated_at = IF(deleted_at IS NOT NULL, NOW(), generated_at),
               generated_by = IF(deleted_at IS NOT NULL, ?, generated_by),
               download_count = download_count + ?
           WHERE id = ?`,
          [generatedBy, incrementDownload ? 1 : 0, existing[0].id]
        );
      } else if (incrementDownload) {
        await conn.query('UPDATE letters SET download_count = download_count + 1 WHERE id = ?', [
          existing[0].id,
        ]);
      }
      letterRecord = {
        ...existing[0],
        assigned_to_student: assignToStudent ? 1 : existing[0].assigned_to_student,
        generated_at: wasDeleted && assignToStudent ? new Date() : existing[0].generated_at,
        download_count: existing[0].download_count + (incrementDownload ? 1 : 0),
        isExisting: !wasDeleted,
      };
    } else {
      await conn.beginTransaction();
      const [[{ maxSeq }]] = await conn.query(
        'SELECT COALESCE(MAX(serial_seq), 0) AS maxSeq FROM letters WHERE type = ?',
        [type]
      );
      const nextSeq = Number(maxSeq) + 1;
      const year = new Date().getFullYear();
      const prefix = PREFIX_MAP[type];
      const paddedSeq = String(nextSeq).padStart(4, '0');
      const format = settings.ref_format || '{PREFIX}/{YEAR}/{SEQ}';
      const refNo = format
        .replace('{PREFIX}', prefix)
        .replace('{YEAR}', String(year))
        .replace('{SEQ}', paddedSeq);

      const [ins] = await conn.query(
        `INSERT INTO letters (student_id, type, ref_no, serial_seq, assigned_to_student, generated_by, download_count)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [studentId, type, refNo, nextSeq, assignToStudent ? 1 : 0, generatedBy, incrementDownload ? 1 : 0]
      );

      if (type === 'joining' && student.status === 'approved') {
        await conn.query("UPDATE users SET status = 'active' WHERE id = ?", [studentId]);
      } else if (type === 'completion' && student.status !== 'completed') {
        await conn.query("UPDATE users SET status = 'completed' WHERE id = ?", [studentId]);
      }

      await conn.commit();
      const [created] = await conn.query('SELECT * FROM letters WHERE id = ?', [ins.insertId]);
      letterRecord = { ...created[0], isExisting: false };
    }

    return { letterRecord, student, settings };
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

function applyPlaceholders(text, student, letterRecord, settings) {
  const vars = {
    '{name}': student.name,
    '{college}': student.college,
    '{course}': student.course,
    '{domain}': student.domain_name,
    '{batch}': student.batch_name,
    '{internship_type}': student.internship_type,
    '{duration}': student.duration_label || `${student.duration_months} Months`,
    '{start_date}': formatDateReadable(student.start_date),
    '{end_date}': formatDateReadable(student.end_date),
    '{ref_no}': letterRecord.ref_no,
    '{company_name}': settings.company_name || 'KairoEdge Technologies Private Limited',
  };
  let output = text || '';
  for (const [key, val] of Object.entries(vars)) {
    output = output.split(key).join(val);
  }
  return output;
}

async function generateLetterPDFBuffer({
  student,
  letterRecord,
  settings,
  template,
  verifyBaseUrl,
  includeStamp = true,
  includeSignatures = true,
}) {
  const subject = applyPlaceholders(template.subject, student, letterRecord, settings);
  const body = applyPlaceholders(template.body_html, student, letterRecord, settings);

  const baseVerify = verifyBaseUrl || process.env.PUBLIC_VERIFY_URL || 'http://localhost:5173/verify';
  const verifyUrl = `${baseVerify}?ref=${encodeURIComponent(letterRecord.ref_no)}`;
  let qrBuffer = null;
  if (settings.qr_verification_enabled !== 0) {
    const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
      margin: 1,
      width: 160,
      color: { dark: '#07152E', light: '#FFFFFF' },
    });
    qrBuffer = Buffer.from(qrDataUrl.split(',')[1], 'base64');
  }

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 54 });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width;
    const pageHeight = doc.page.height;

    const letterheadFile = resolveAssetPath(settings.letterhead_path);
    const logoFile = resolveAssetPath(settings.logo_path);
    const signatureFile = resolveAssetPath(settings.signature_path);
    const signature2File = resolveAssetPath(settings.signature2_path);
    const stampFile = resolveAssetPath(settings.stamp_path);

    if (letterheadFile) {
      doc.image(letterheadFile, 0, 0, { width: pageWidth, height: pageHeight });
      doc.y = 144;
    } else {
      // Built-in KairoEdge Branded Letterhead
      doc.rect(0, 0, pageWidth, 8).fill('#0062E6');
      doc.rect(0, 8, pageWidth, 3).fill('#0EC5F3');

      if (logoFile) {
        try {
          doc.image(logoFile, 54, 24, { height: 42 });
        } catch {
          // ignore unreadable image
        }
      }

      doc
        .font('Helvetica-Bold')
        .fontSize(13)
        .fillColor('#07152E')
        .text(settings.company_name || 'KairoEdge Technologies Private Limited', 200, 26, {
          align: 'right',
        });

      doc
        .font('Helvetica')
        .fontSize(8.5)
        .fillColor('#475D7D')
        .text(settings.address || 'Pune (HQ) & Ahilyanagar, Maharashtra, India', 200, 44, {
          align: 'right',
        })
        .text(
          `${settings.email || 'kairoedgetechnologies@gmail.com'}  |  ${settings.phone || '+91 7083642355'}`,
          200,
          56,
          { align: 'right' }
        );

      doc
        .moveTo(54, 78)
        .lineTo(pageWidth - 54, 78)
        .lineWidth(1)
        .strokeColor('#DBEAFE')
        .stroke();

      doc.y = 96;
    }

    // Executive Document Title + Corporate Layout by Letter Type
    const titleY = doc.y;
    const isCompletion = letterRecord.type === 'completion';
    const isJoining = letterRecord.type === 'joining';

    const drawCornerBrackets = (left, top, right, bottom, len = 18) => {
      doc.save().lineWidth(1.25).strokeColor('#0062E6');
      // Top-left
      doc.moveTo(left, top + len).lineTo(left, top).lineTo(left + len, top).stroke();
      // Top-right
      doc.moveTo(right - len, top).lineTo(right, top).lineTo(right, top + len).stroke();
      // Bottom-left
      doc.moveTo(left, bottom - len).lineTo(left, bottom).lineTo(left + len, bottom).stroke();
      // Bottom-right
      doc.moveTo(right - len, bottom).lineTo(right, bottom).lineTo(right, bottom - len).stroke();
      doc.restore();
    };

    if (isCompletion) {
      if (!letterheadFile) {
        doc.rect(24, 24, pageWidth - 48, pageHeight - 48).lineWidth(1.5).strokeColor('#07152E').stroke();
        doc.rect(29, 29, pageWidth - 58, pageHeight - 58).lineWidth(0.7).strokeColor('#0EC5F3').stroke();
      } else {
        doc.rect(42, 136, pageWidth - 84, 590).lineWidth(0.55).strokeColor('#CBD5E1').stroke();
        drawCornerBrackets(42, 136, pageWidth - 42, 726, 18);
      }

      doc
        .font('Helvetica-Bold')
        .fontSize(7.8)
        .fillColor('#0062E6')
        .text('INDUSTRY INTERNSHIP & TECHNICAL TRAINING', 54, titleY - 3, {
          width: pageWidth - 108,
          align: 'center',
          characterSpacing: 1.8,
        });

      doc
        .font('Helvetica-Bold')
        .fontSize(17.5)
        .fillColor('#07152E')
        .text('CERTIFICATE OF COMPLETION', 54, titleY + 10, {
          width: pageWidth - 108,
          align: 'center',
          characterSpacing: 1.1,
        });

      // Executive Double Accent Divider with Centered Diamond Crest
      const cx = pageWidth / 2;
      doc
        .moveTo(cx - 130, titleY + 34)
        .lineTo(cx - 10, titleY + 34)
        .lineWidth(1.5)
        .strokeColor('#07152E')
        .stroke();
      doc
        .moveTo(cx + 10, titleY + 34)
        .lineTo(cx + 130, titleY + 34)
        .lineWidth(1.5)
        .strokeColor('#07152E')
        .stroke();
      doc.save().polygon([cx, titleY + 30.5], [cx + 4, titleY + 34], [cx, titleY + 37.5], [cx - 4, titleY + 34]).fill('#0EC5F3').restore();
      doc
        .moveTo(cx - 70, titleY + 39)
        .lineTo(cx + 70, titleY + 39)
        .lineWidth(1)
        .strokeColor('#0EC5F3')
        .stroke();

      doc.y = titleY + 49;
    } else if (isJoining) {
      doc
        .font('Helvetica-Bold')
        .fontSize(14.5)
        .fillColor('#07152E')
        .text('INTERNSHIP JOINING LETTER', 54, titleY, {
          width: pageWidth - 108,
          align: 'center',
          characterSpacing: 0.7,
        });

      doc
        .moveTo(pageWidth / 2 - 95, titleY + 21)
        .lineTo(pageWidth / 2 + 95, titleY + 21)
        .lineWidth(1.6)
        .strokeColor('#07152E')
        .stroke();
      doc
        .moveTo(pageWidth / 2 - 50, titleY + 24.5)
        .lineTo(pageWidth / 2 + 50, titleY + 24.5)
        .lineWidth(1.1)
        .strokeColor('#0EC5F3')
        .stroke();

      doc.y = titleY + 34;
    } else {
      doc
        .font('Helvetica-Bold')
        .fontSize(13)
        .fillColor('#07152E')
        .text(DISPLAY_TITLE_MAP[letterRecord.type] || 'OFFICIAL LETTER', 54, titleY, {
          width: pageWidth - 108,
          align: 'center',
        });

      doc
        .moveTo(pageWidth / 2 - 75, titleY + 20)
        .lineTo(pageWidth / 2 + 75, titleY + 20)
        .lineWidth(1.5)
        .strokeColor('#0062E6')
        .stroke();

      doc.y = titleY + 32;
    }

    // Ref & Date Meta Strip
    const metaY = doc.y;
    if (isCompletion) {
      doc.save().fillOpacity(0.45).roundedRect(54, metaY, pageWidth - 108, 21, 4).fill('#F8FBFF').restore();
      doc.roundedRect(54, metaY, pageWidth - 108, 21, 4).lineWidth(0.6).strokeColor('#DBEAFE').stroke();
      doc
        .font('Helvetica-Bold')
        .fontSize(8.8)
        .fillColor('#07152E')
        .text(`Certificate No: ${letterRecord.ref_no}`, 64, metaY + 6);
      doc
        .font('Helvetica-Bold')
        .fontSize(8.8)
        .fillColor('#475D7D')
        .text(`Date of Issue: ${formatDateReadable(letterRecord.generated_at)}`, 64, metaY + 6, {
          width: pageWidth - 128,
          align: 'right',
        });
      doc.y = metaY + 29;
    } else {
      doc
        .font('Helvetica-Bold')
        .fontSize(9.2)
        .fillColor('#07152E')
        .text(`Ref. No: ${letterRecord.ref_no}`, 54, metaY);
      doc
        .font('Helvetica-Bold')
        .fontSize(9.2)
        .fillColor('#475D7D')
        .text(`Date: ${formatDateReadable(letterRecord.generated_at)}`, 54, metaY, {
          width: pageWidth - 108,
          align: 'right',
        });

      doc
        .moveTo(54, metaY + 15)
        .lineTo(pageWidth - 54, metaY + 15)
        .lineWidth(0.6)
        .strokeColor('#CBD5E1')
        .stroke();

      doc.y = metaY + 23;
    }

    if (isCompletion) {
      // Executive Recipient Honour Plaque (dynamic height so long college names never clip)
      const plaqueY = doc.y;
      const collegeText = `${student.college}  |  ${student.course}`;
      const collegeH = doc
        .font('Helvetica-Bold')
        .fontSize(8.8)
        .heightOfString(collegeText, { width: pageWidth - 128, align: 'center' });
      const plaqueH = Math.max(54, 41 + collegeH + 6);
      doc.save().fillOpacity(0.45).roundedRect(54, plaqueY, pageWidth - 108, plaqueH, 6).fill('#F8FBFF').restore();
      doc.roundedRect(54, plaqueY, pageWidth - 108, plaqueH, 6).lineWidth(0.75).strokeColor('#DBEAFE').stroke();
      doc.rect(54, plaqueY, pageWidth - 108, 3).fill('#0062E6');
      doc
        .font('Helvetica-Bold')
        .fontSize(7.6)
        .fillColor('#475D7D')
        .text('PROUDLY PRESENTED TO', 64, plaqueY + 9, {
          width: pageWidth - 128,
          align: 'center',
          characterSpacing: 1.8,
        });
      doc
        .font('Helvetica-Bold')
        .fontSize(16)
        .fillColor('#07152E')
        .text(String(student.name || '').toUpperCase(), 64, plaqueY + 20, {
          width: pageWidth - 128,
          align: 'center',
          characterSpacing: 0.4,
        });
      doc
        .font('Helvetica-Bold')
        .fontSize(8.8)
        .fillColor('#0062E6')
        .text(collegeText, 64, plaqueY + 38, {
          width: pageWidth - 128,
          align: 'center',
        });
      doc.y = plaqueY + plaqueH + 11;
    } else if (isJoining) {
      // Clean Corporate Addressee Block (dynamically wraps long college names without ever overlapping Subject)
      const addrY = doc.y;
      const addrCollegeLine = `${student.college} (${student.course})`;
      const addrCollegeH = doc
        .font('Helvetica')
        .fontSize(8.8)
        .heightOfString(addrCollegeLine, { width: pageWidth - 108 });

      doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#475D7D').text('To,', 54, addrY);
      doc
        .font('Helvetica-Bold')
        .fontSize(10.4)
        .fillColor('#07152E')
        .text(student.name, 54, addrY + 12, { width: pageWidth - 108 });
      doc
        .font('Helvetica')
        .fontSize(8.8)
        .fillColor('#475D7D')
        .text(addrCollegeLine, 54, addrY + 25, { width: pageWidth - 108 });

      const subjY = addrY + 28 + addrCollegeH + 7;
      const subjText = `Subject: ${subject}`;
      const subjTextH = doc
        .font('Helvetica-Bold')
        .fontSize(9.5)
        .heightOfString(subjText, { width: pageWidth - 126 });
      const subjBarH = Math.max(22, subjTextH + 10);

      doc.save().fillOpacity(0.6).roundedRect(54, subjY, pageWidth - 108, subjBarH, 4).fill('#EFF6FF').restore();
      doc.rect(54, subjY, 3.5, subjBarH).fill('#0062E6');
      doc
        .font('Helvetica-Bold')
        .fontSize(9.5)
        .fillColor('#07152E')
        .text(subjText, 65, subjY + (subjBarH - subjTextH) / 2, { width: pageWidth - 126 });

      doc.y = subjY + subjBarH + 11;
    } else {
      // Subject
      doc
        .font('Helvetica-Bold')
        .fontSize(10.2)
        .fillColor('#0062E6')
        .text(`Subject: ${subject}`, 54, doc.y, { width: pageWidth - 108 });

      doc.moveDown(0.7);
    }

    // Body paragraphs (filter out legacy bullet lines & convert stiff salutation on Joining Letter)
    const paragraphs = body
      .split(/\n+/)
      .map((p) => p.trim())
      .filter((p) => {
        if (!p || p.startsWith('•') || /^Internship Details:|^Joining Summary:|^Performance & Program Record:/i.test(p)) {
          return false;
        }
        if (isCompletion && /^To Whomsoever It May Concern,?$/i.test(p)) {
          return false;
        }
        return true;
      })
      .map((p) => (isJoining && /^To Whomsoever It May Concern,?$/i.test(p) ? `Dear ${student.name},` : p));

    const drawSummaryCard = () => {
      const cardX = 54;
      const cardY = doc.y + 2;
      const cardW = pageWidth - 108;

      if (isCompletion) {
        const halfW = cardW / 2;
        const headerBandH = 21;
        const gridRowH = 31;
        const attendanceStr =
          student.attendance?.total > 0
            ? `${student.attendance.percentage}% (${student.attendance.present}/${student.attendance.total} Sessions)`
            : 'Successfully Completed';

        const gridRows = [
          [
            ['INTERN FULL NAME', student.name],
            ['CERTIFICATE NO.', letterRecord.ref_no],
          ],
          [
            ['SPECIALIZATION TRACK', student.domain_name || 'Software Engineering'],
            ['PROGRAM & TENURE', `${student.internship_type} — ${student.duration_label || `${student.duration_months} Months`}`],
          ],
          [
            ['COMMENCEMENT DATE', formatDateReadable(student.start_date)],
            [
              student.attendance?.total > 0 ? 'ATTENDANCE RECORD' : 'PROGRAM OUTCOME',
              attendanceStr,
            ],
          ],
        ];

        const cardH = headerBandH + gridRows.length * gridRowH;
        doc.save().fillOpacity(0.4).roundedRect(cardX, cardY, cardW, cardH, 6).fill('#FFFFFF').restore();
        doc.roundedRect(cardX, cardY, cardW, cardH, 6).lineWidth(0.75).strokeColor('#CBD5E1').stroke();
        doc.roundedRect(cardX, cardY, cardW, headerBandH, 6).fill('#07152E');
        doc.rect(cardX, cardY + headerBandH - 6, cardW, 6).fill('#07152E');

        doc
          .font('Helvetica-Bold')
          .fontSize(7.8)
          .fillColor('#FFFFFF')
          .text('OFFICIAL INTERNSHIP CREDENTIAL SUMMARY', cardX + 12, cardY + 6.5, {
            width: cardW - 140,
            characterSpacing: 0.8,
          });
        doc
          .font('Helvetica-Bold')
          .fontSize(7.2)
          .fillColor('#0EC5F3')
          .text('KAIROEDGE TECHNOLOGIES', cardX + 12, cardY + 7, {
            width: cardW - 24,
            align: 'right',
            characterSpacing: 0.7,
          });

        doc
          .moveTo(cardX + halfW, cardY + headerBandH)
          .lineTo(cardX + halfW, cardY + cardH)
          .lineWidth(0.5)
          .strokeColor('#E2E8F0')
          .stroke();

        gridRows.forEach((pair, rIdx) => {
          const ry = cardY + headerBandH + rIdx * gridRowH;
          if (rIdx % 2 === 0) {
            doc.save().fillOpacity(0.5).rect(cardX + 0.5, ry, cardW - 1, gridRowH).fill('#F8FBFF').restore();
          }
          if (rIdx > 0) {
            doc
              .moveTo(cardX, ry)
              .lineTo(cardX + cardW, ry)
              .lineWidth(0.5)
              .strokeColor('#E2E8F0')
              .stroke();
          }
          pair.forEach(([lbl, val], cIdx) => {
            const cx = cardX + cIdx * halfW + 11;
            doc
              .font('Helvetica-Bold')
              .fontSize(6.8)
              .fillColor('#64748B')
              .text(lbl, cx, ry + 5.5, { width: halfW - 20, characterSpacing: 0.5 });
            doc
              .font('Helvetica-Bold')
              .fontSize(8.6)
              .fillColor(lbl.includes('REF. NO.') || lbl.includes('CERTIFICATE NO.') ? '#0062E6' : '#07152E')
              .text(String(val || '—'), cx, ry + 15, {
                width: halfW - 20,
                ellipsis: true,
                lineBreak: false,
              });
          });
        });

        doc.y = cardY + cardH + 11;
        return;
      }

      // Dynamic-height Full-Width Key-Value Corporate Table for both Joining Letter and Offer Letter
      // (Prevents long college names from overlapping subsequent rows or getting truncated!)
      const valWidth = cardW - 178;
      const rows = isJoining
        ? [
            ['Intern Full Name', student.name],
            ['College & Qualification', `${student.college} (${student.course})`],
            ['Technology Track / Domain', student.domain_name || 'Software Engineering'],
            ['Program & Duration', `${student.internship_type} — ${student.duration_label || `${student.duration_months} Months`}`],
            ['Date of Joining', formatDateReadable(student.start_date)],
            ['Joining Ref. No.', letterRecord.ref_no],
          ]
        : [
            ['Intern Name', student.name],
            ['Academic Institution', `${student.college} (${student.course})`],
            ['Technology Track / Domain', student.domain_name || 'Software Engineering'],
            [
              'Program & Duration',
              `${student.internship_type} — ${student.duration_label || `${student.duration_months} Months`}`,
            ],
            ['Starting Date', formatDateReadable(student.start_date)],
            ['Credential Ref. No.', letterRecord.ref_no],
          ];

      const headerBandH = isJoining ? 21 : 0;
      const measuredRows = rows.map(([lbl, val]) => {
        const textStr = isJoining ? String(val || '—') : `:  ${val || '—'}`;
        const valH = doc.font('Helvetica-Bold').fontSize(8.9).heightOfString(textStr, { width: valWidth });
        const rowH = Math.max(18.5, Math.ceil(valH) + 7.5);
        return { lbl, textStr, rowH };
      });
      const bodyH = measuredRows.reduce((acc, r) => acc + r.rowH, 0);
      const cardH = isJoining ? headerBandH + bodyH : bodyH + 12;

      if (isJoining) {
        doc.save().fillOpacity(0.42).roundedRect(cardX, cardY, cardW, cardH, 5).fill('#FFFFFF').restore();
        doc.roundedRect(cardX, cardY, cardW, cardH, 5).lineWidth(0.75).strokeColor('#CBD5E1').stroke();
        doc.roundedRect(cardX, cardY, cardW, headerBandH, 5).fill('#07152E');
        doc.rect(cardX, cardY + headerBandH - 5, cardW, 5).fill('#07152E');
        doc
          .font('Helvetica-Bold')
          .fontSize(7.8)
          .fillColor('#FFFFFF')
          .text('INTERNSHIP ENGAGEMENT PARTICULARS', cardX + 12, cardY + 6.5, {
            width: cardW - 24,
            characterSpacing: 0.7,
          });
      } else {
        doc.save().fillOpacity(0.55).roundedRect(cardX, cardY, cardW, cardH, 6).fill('#F4F8FD').restore();
        doc.roundedRect(cardX, cardY, cardW, cardH, 6).lineWidth(0.75).strokeColor('#DBEAFE').stroke();
        doc.rect(cardX, cardY, 4, cardH).fill('#0062E6');
      }

      let cy = cardY + (isJoining ? headerBandH : 7);
      measuredRows.forEach(({ lbl, textStr, rowH }, idx) => {
        if (isJoining) {
          if (idx % 2 === 0) {
            doc.save().fillOpacity(0.45).rect(cardX + 0.5, cy, cardW - 1, rowH).fill('#F8FBFF').restore();
          }
          if (idx > 0) {
            doc
              .moveTo(cardX, cy)
              .lineTo(cardX + cardW, cy)
              .lineWidth(0.5)
              .strokeColor('#E2E8F0')
              .stroke();
          }
        }
        const topPad = 4.5;
        doc
          .font('Helvetica-Bold')
          .fontSize(8.6)
          .fillColor('#475D7D')
          .text(lbl, cardX + 13, cy + topPad, { width: 146 });
        doc
          .font('Helvetica-Bold')
          .fontSize(8.9)
          .fillColor(lbl.includes('Ref. No.') ? '#0062E6' : '#07152E')
          .text(textStr, cardX + 164, cy + topPad, { width: valWidth });
        cy += rowH;
      });
      doc.y = cardY + cardH + 11;
    };

    const insertCardAt = isCompletion ? 0 : paragraphs.length > 1 && /^Dear /i.test(paragraphs[0]) ? 1 : 0;
    paragraphs.forEach((para, idx) => {
      doc
        .font('Helvetica')
        .fontSize(9.5)
        .fillColor('#1E293B')
        .text(para, 54, doc.y, {
          width: pageWidth - 108,
          lineGap: 2.1,
          align: /^Dear /i.test(para) ? 'left' : 'justify',
        });
      doc.moveDown(0.36);
      if (idx === insertCardAt) {
        drawSummaryCard();
      }
    });
    if (paragraphs.length <= insertCardAt) {
      drawSummaryCard();
    }

    // Lowered Executive Signature, Stamp & Compact QR Zone (Clear of bottom footer graphic starting at y=746pt)
    const sigBaseY = letterheadFile
      ? Math.min(Math.max(doc.y + 12, 628), 646)
      : Math.max(doc.y + 20, pageHeight - 166);

    if (qrBuffer) {
      const qrBoxX = pageWidth - 134;
      doc
        .roundedRect(qrBoxX - 3, sigBaseY + 4, 64, 59, 5)
        .lineWidth(0.6)
        .strokeColor('#CBD5E1')
        .fillAndStroke('#FFFFFF', '#CBD5E1');
      doc.image(qrBuffer, qrBoxX + 9.5, sigBaseY + 7, { width: 39 });
      doc
        .font('Helvetica-Bold')
        .fontSize(5.3)
        .fillColor('#07152E')
        .text(letterRecord.ref_no, qrBoxX - 2, sigBaseY + 48, {
          width: 62,
          align: 'center',
        })
        .font('Helvetica')
        .fontSize(4.9)
        .fillColor('#475D7D')
        .text('Scan to verify', qrBoxX - 2, sigBaseY + 54.5, {
          width: 62,
          align: 'center',
        });
    }

    // Company Signatory Label
    doc
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .fillColor('#475D7D')
      .text(`For ${settings.company_name || 'KairoEdge Technologies Private Limited'}`, 54, sigBaseY);

    // Dual Directors Side-by-Side (Draws uploaded signature image if present in Settings, else blank space for physical sign)
    const directors = [
      {
        name: settings.signatory_name || 'Chetan Muli',
        role: settings.signatory_designation || 'Director & CEO',
        sigFile: signatureFile,
        x: 54,
      },
      {
        name: settings.signatory2_name || 'Tejas Walunjkar',
        role: settings.signatory2_designation || 'Director & CTO',
        sigFile: signature2File,
        x: 216,
      },
    ];

    directors.forEach((dir) => {
      if (includeSignatures && dir.sigFile) {
        try {
          doc.image(dir.sigFile, dir.x + 8, sigBaseY + 12, { fit: [115, 34] });
        } catch {
          // leave blank space if uploaded signature cannot be read
        }
      }
      doc
        .moveTo(dir.x, sigBaseY + 50)
        .lineTo(dir.x + 135, sigBaseY + 50)
        .lineWidth(0.75)
        .strokeColor('#94A3B8')
        .stroke();

      doc
        .font('Helvetica-Bold')
        .fontSize(9.5)
        .fillColor('#07152E')
        .text(dir.name, dir.x, sigBaseY + 55, { width: 145 })
        .font('Helvetica')
        .fontSize(8.3)
        .fillColor('#475D7D')
        .text(dir.role, dir.x, sigBaseY + 67, { width: 145 });
    });

    // Official Company Round Stamp placed neatly beside Directors and clear of the QR box
    if (includeStamp && stampFile) {
      try {
        doc.image(stampFile, 372, sigBaseY + 4, { fit: [64, 64] });
      } catch {
        // leave blank space if stamp image cannot be read
      }
    }

    // Bottom bar
    if (!letterheadFile) {
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor('#64748B')
        .text(
          `${settings.company_name || 'KairoEdge Technologies Pvt. Ltd.'} • ${settings.website || 'https://kairoedge.com'} • Verify: ${verifyUrl}`,
          54,
          pageHeight - 36,
          { width: pageWidth - 108, align: 'center' }
        );
      doc.rect(0, pageHeight - 8, pageWidth, 8).fill('#07152E');
    }

    doc.end();
  });
}

async function generateLetterDOCXBuffer({ student, letterRecord, settings, template }) {
  const subject = applyPlaceholders(template.subject, student, letterRecord, settings);
  const body = applyPlaceholders(template.body_html, student, letterRecord, settings);
  const verifyUrl = `${process.env.PUBLIC_VERIFY_URL || 'http://localhost:5173/verify'}?ref=${encodeURIComponent(
    letterRecord.ref_no
  )}`;

  const children = [];

  const logoFile = resolveAssetPath(settings.logo_path);
  if (logoFile) {
    try {
      const imgData = fs.readFileSync(logoFile);
      children.push(
        new Paragraph({
          children: [
            new ImageRun({
              data: imgData,
              transformation: { width: 170, height: 50 },
            }),
          ],
          spacing: { after: 120 },
        })
      );
    } catch {
      // ignore if image load fails
    }
  }

  children.push(
    new Paragraph({
      children: [
        new TextRun({
          text: settings.company_name || 'KairoEdge Technologies Private Limited',
          bold: true,
          size: 28,
          color: '07152E',
        }),
      ],
      spacing: { after: 60 },
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: `${settings.address || 'Pune (HQ) & Ahilyanagar, Maharashtra'} | ${settings.email || ''} | ${settings.phone || ''}`,
          size: 18,
          color: '475D7D',
        }),
      ],
      border: {
        bottom: { color: '0062E6', space: 6, style: BorderStyle.SINGLE, size: 12 },
      },
      spacing: { after: 240 },
    }),
    new Paragraph({
      text: DISPLAY_TITLE_MAP[letterRecord.type] || 'OFFICIAL LETTER',
      heading: HeadingLevel.HEADING_2,
      alignment: AlignmentType.CENTER,
      spacing: { after: 200 },
    }),
    new Paragraph({
      children: [
        new TextRun({ text: `Ref. No: ${letterRecord.ref_no}`, bold: true, size: 22 }),
        new TextRun({ text: `          Date: ${formatDateReadable(letterRecord.generated_at)}`, size: 22 }),
      ],
      spacing: { after: 180 },
    }),
    new Paragraph({
      children: [new TextRun({ text: `Subject: ${subject}`, bold: true, size: 22, color: '0062E6' })],
      spacing: { after: 200 },
    })
  );

  for (const para of body.split(/\n+/)) {
    const trimmed = para.trim();
    if (!trimmed) continue;
    children.push(
      new Paragraph({
        children: [new TextRun({ text: trimmed, size: 21 })],
        spacing: { after: 140 },
      })
    );
  }

  children.push(
    new Paragraph({
      children: [
        new TextRun({
          text: `\nFor ${settings.company_name || 'KairoEdge Technologies Private Limited'}`,
          size: 20,
          color: '475D7D',
        }),
      ],
      spacing: { before: 300, after: 240 },
    }),
    new Paragraph({
      children: [
        new TextRun({ text: settings.signatory_name || 'Authorized Signatory', bold: true, size: 22 }),
      ],
    }),
    new Paragraph({
      children: [
        new TextRun({ text: settings.signatory_designation || 'Director', size: 20, color: '475D7D' }),
      ],
      spacing: { after: 200 },
    }),
    new Paragraph({
      children: [
        new TextRun({ text: `Verify Online: ${verifyUrl}`, size: 16, color: '64748B' }),
      ],
    })
  );

  const doc = new Document({
    sections: [{ children }],
  });
  return Packer.toBuffer(doc);
}

module.exports = {
  TITLE_MAP,
  ensureLetterRecord,
  generateLetterPDFBuffer,
  generateLetterDOCXBuffer,
  getStudentLetterContext,
};

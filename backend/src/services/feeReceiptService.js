const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');
const { formatDateReadable } = require('../utils/helpers');

function resolveAssetPath(relPath) {
  if (!relPath) return null;
  const cleaned = relPath.replace(/^\/+/, '');
  const full = path.join(__dirname, '..', '..', cleaned);
  return fs.existsSync(full) ? full : null;
}

function fmtInr(val) {
  const num = Number(val || 0);
  return `Rs. ${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function resolveLogoFile(settings = {}) {
  return (
    resolveAssetPath(settings.logo_path) ||
    resolveAssetPath('/uploads/company/kairoedge-logo-circle.jpg')
  );
}

/**
 * Compact standalone corporate receipt header with KairoEdge logo (no letterhead, no stamp, no director sign)
 */
function drawCompactBrandHeader(doc, settings, { badgeTitle, docNoLabel, docNoValue, dateLabel, dateValue }) {
  const pageWidth = doc.page.width;
  const margin = 28;
  const logoFile = resolveLogoFile(settings);

  // Subtle top brand bar
  doc.rect(0, 0, pageWidth, 4).fill('#0062E6');
  doc.rect(pageWidth * 0.68, 0, pageWidth * 0.32, 4).fill('#0EC5F3');

  // Header card band
  doc.rect(0, 4, pageWidth, 62).fill('#F8FBFF');
  doc
    .moveTo(0, 66)
    .lineTo(pageWidth, 66)
    .lineWidth(0.8)
    .strokeColor('#DBEAFE')
    .stroke();

  if (logoFile) {
    try {
      doc.roundedRect(margin, 13, 44, 44, 8).fillAndStroke('#FFFFFF', '#DBEAFE');
      doc.image(logoFile, margin + 4, 17, { width: 36, height: 36, fit: [36, 36] });
    } catch {
      // ignore invalid image
    }
  }

  const textLeft = logoFile ? margin + 54 : margin;
  doc
    .font('Helvetica-Bold')
    .fontSize(12)
    .fillColor('#07152E')
    .text(settings.company_name || 'KairoEdge Technologies Private Limited', textLeft, 15, {
      width: 280,
    });
  doc
    .font('Helvetica')
    .fontSize(7.2)
    .fillColor('#475D7D')
    .text(
      settings.address || 'Swami Samarth Society, F-14, Sai Chowk, Pashan Sus-road, Pune 411021',
      textLeft,
      31,
      { width: 285, ellipsis: true }
    )
    .text(
      `${settings.email || 'info@kairoedge.com'}  |  ${settings.phone || '+91 7083642355'}  |  kairoedge.com`,
      textLeft,
      43,
      { width: 285 }
    );

  // Right receipt badge box
  const boxW = 165;
  const boxX = pageWidth - margin - boxW;
  doc.roundedRect(boxX, 12, boxW, 46, 6).fill('#07152E');
  doc
    .font('Helvetica-Bold')
    .fontSize(7)
    .fillColor('#0EC5F3')
    .text(badgeTitle, boxX + 10, 18, { width: boxW - 20, align: 'right', characterSpacing: 0.7 });
  doc
    .font('Helvetica-Bold')
    .fontSize(9.5)
    .fillColor('#FFFFFF')
    .text(`${docNoLabel}: ${docNoValue}`, boxX + 10, 29, { width: boxW - 20, align: 'right' });
  doc
    .font('Helvetica')
    .fontSize(7.5)
    .fillColor('#BFDBFE')
    .text(`${dateLabel}: ${dateValue}`, boxX + 10, 43, { width: boxW - 20, align: 'right' });

  doc.y = 78;
}

/**
 * Compact computer-generated receipt (Half-A4 / A5 Landscape: 595 x 421 pt).
 * Never uses letterhead background, never adds stamp or director signatures.
 */
async function generatePaymentReceiptPDFBuffer({ student, payment, feeTotals, settings }) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: [595.28, 420.94], margin: 28 });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width;
    const pageHeight = doc.page.height;
    const margin = 28;
    const contentW = pageWidth - margin * 2;

    drawCompactBrandHeader(doc, settings, {
      badgeTitle: 'PAYMENT RECEIPT',
      docNoLabel: 'No.',
      docNoValue: payment.receipt_no,
      dateLabel: 'Date',
      dateValue: formatDateReadable(payment.payment_date),
    });

    const isFree = Boolean(feeTotals.is_free);
    const totalPayable = isFree ? 0 : Number(feeTotals.total_fee || 0);
    const originalFee = Number(feeTotals.original_fee || totalPayable);
    const paidTillDate = Number(feeTotals.paid_amount || 0);
    const remaining = isFree ? 0 : Math.max(0, Number(feeTotals.remaining_amount || 0));
    const isSettled = isFree || (totalPayable > 0 && remaining <= 0);

    // Hero payment strip (Received + Status Pill)
    const heroY = doc.y;
    doc.roundedRect(margin, heroY, contentW, 42, 7).fillAndStroke('#EFF6FF', '#93C5FD');
    doc
      .font('Helvetica-Bold')
      .fontSize(7.5)
      .fillColor('#0062E6')
      .text(
        `RECEIVED WITH THANKS — ${String(payment.installment_label || 'INSTALLMENT').toUpperCase()}`,
        margin + 12,
        heroY + 8
      );
    doc
      .font('Helvetica-Bold')
      .fontSize(16)
      .fillColor('#07152E')
      .text(fmtInr(payment.amount), margin + 12, heroY + 19);

    const statusText = isFree
      ? 'FREE / EXEMPT'
      : isSettled
      ? 'FEE PAID IN FULL'
      : `BALANCE DUE: ${fmtInr(remaining)}`;
    const statusColor = isSettled ? '#059669' : '#B45309';
    const statusBg = isSettled ? '#DCFCE7' : '#FEF3C7';
    doc.roundedRect(margin + contentW - 166, heroY + 10, 154, 22, 5).fill(statusBg);
    doc
      .font('Helvetica-Bold')
      .fontSize(8)
      .fillColor(statusColor)
      .text(statusText, margin + contentW - 166, heroY + 17, { width: 154, align: 'center' });

    // 2-Column Compact Details Grid (Student Info | Payment Info)
    const gridY = heroY + 52;
    const colGap = 10;
    const leftW = Math.floor((contentW - colGap) * 0.54);
    const rightW = contentW - colGap - leftW;
    const rightX = margin + leftW + colGap;
    const boxH = 122;

    // Left Box: Student & Program
    doc.roundedRect(margin, gridY, leftW, boxH, 6).fillAndStroke('#FFFFFF', '#CBD5E1');
    doc.rect(margin, gridY, leftW, 19).fill('#07152E');
    doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#FFFFFF').text('STUDENT & PROGRAM', margin + 10, gridY + 6);

    const stuRows = [
      ['Student', student.name],
      ['Mobile / Email', `${student.mobile} | ${student.email}`],
      ['College', `${student.college}${student.course ? ` (${student.course})` : ''}`],
      ['Internship', `${student.batch_name || 'Unassigned'} (${student.internship_type || 'OJT'})`],
      ['Domain', student.domain_name || 'N/A'],
    ];
    let sy = gridY + 25;
    stuRows.forEach(([lbl, val], idx) => {
      if (idx > 0) {
        doc.moveTo(margin + 10, sy - 2).lineTo(margin + leftW - 10, sy - 2).lineWidth(0.35).strokeColor('#E2E8F0').stroke();
      }
      doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#475D7D').text(lbl, margin + 10, sy, { width: 65 });
      doc.font('Helvetica-Bold').fontSize(7.6).fillColor('#07152E').text(String(val || 'N/A'), margin + 76, sy, {
        width: leftW - 86,
        align: 'right',
        ellipsis: true,
        lineBreak: false,
      });
      sy += 19;
    });

    // Right Box: Transaction & Plan Info
    doc.roundedRect(rightX, gridY, rightW, boxH, 6).fillAndStroke('#FFFFFF', '#CBD5E1');
    doc.rect(rightX, gridY, rightW, 19).fill('#0052C2');
    doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#FFFFFF').text('TRANSACTION DETAILS', rightX + 10, gridY + 6);

    const planTag = feeTotals.fee_group_name
      ? `${feeTotals.fee_group_name} (${feeTotals.fee_group_tier || 'Group'})`
      : feeTotals.fee_note || 'Standard';
    const txnRows = [
      ['Step', payment.installment_label || 'Installment'],
      ['Mode', payment.payment_mode || 'UPI'],
      ['Ref / UTR', payment.transaction_ref || '—'],
      ['Fee Plan', planTag],
      ['Remarks', payment.notes || '—'],
    ];
    let ty = gridY + 25;
    txnRows.forEach(([lbl, val], idx) => {
      if (idx > 0) {
        doc.moveTo(rightX + 10, ty - 2).lineTo(rightX + rightW - 10, ty - 2).lineWidth(0.35).strokeColor('#E2E8F0').stroke();
      }
      doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#475D7D').text(lbl, rightX + 10, ty, { width: 58 });
      doc.font('Helvetica-Bold').fontSize(7.6).fillColor('#07152E').text(String(val || '—'), rightX + 68, ty, {
        width: rightW - 78,
        align: 'right',
        ellipsis: true,
        lineBreak: false,
      });
      ty += 19;
    });

    // Full-Width 4-Metric Fee Summary Strip
    const sumY = gridY + boxH + 10;
    const tileGap = 8;
    const tileW = (contentW - tileGap * 3) / 4;
    const tiles = [
      {
        label: originalFee > totalPayable ? `PAYABLE (MRP ${fmtInr(originalFee)})` : 'TOTAL PAYABLE FEE',
        val: isFree ? 'FREE (Rs. 0)' : fmtInr(totalPayable),
        bg: '#F8FAFC',
        border: '#CBD5E1',
        valColor: '#07152E',
      },
      {
        label: 'THIS RECEIPT PAID',
        val: fmtInr(payment.amount),
        bg: '#EFF6FF',
        border: '#93C5FD',
        valColor: '#0062E6',
      },
      {
        label: 'TOTAL PAID TILL DATE',
        val: fmtInr(paidTillDate),
        bg: '#ECFDF5',
        border: '#A7F3D0',
        valColor: '#059669',
      },
      {
        label: 'REMAINING BALANCE',
        val: fmtInr(remaining),
        bg: remaining > 0 ? '#FEF2F2' : '#ECFDF5',
        border: remaining > 0 ? '#FECACA' : '#A7F3D0',
        valColor: remaining > 0 ? '#DC2626' : '#059669',
      },
    ];

    tiles.forEach((t, idx) => {
      const tx = margin + idx * (tileW + tileGap);
      doc.roundedRect(tx, sumY, tileW, 44, 6).fillAndStroke(t.bg, t.border);
      doc
        .font('Helvetica-Bold')
        .fontSize(6.4)
        .fillColor('#475D7D')
        .text(t.label, tx + 7, sumY + 8, { width: tileW - 14, ellipsis: true, lineBreak: false });
      doc
        .font('Helvetica-Bold')
        .fontSize(10.5)
        .fillColor(t.valColor)
        .text(t.val, tx + 7, sumY + 21, { width: tileW - 14 });
    });

    // Clean footer bar — No stamp, no physical signatures required
    doc.rect(0, pageHeight - 26, pageWidth, 26).fill('#F1F5F9');
    doc
      .font('Helvetica')
      .fontSize(7.2)
      .fillColor('#475D7D')
      .text(
        'Computer-generated fee receipt • No physical stamp or signature required • KairoEdge Technologies Private Limited (info@kairoedge.com)',
        margin,
        pageHeight - 17,
        { width: contentW, align: 'center' }
      );

    doc.end();
  });
}

function drawSectionTable(doc, title, rows, startY, accentHex = '#07152E') {
  const pageWidth = doc.page.width;
  const cardX = 28;
  const cardW = pageWidth - 56;
  const headerH = 20;
  const rowH = 20;
  const cardH = headerH + rows.length * rowH + 6;

  doc.roundedRect(cardX, startY, cardW, cardH, 6).fillAndStroke('#FFFFFF', '#CBD5E1');
  doc.rect(cardX, startY, cardW, headerH).fill(accentHex);
  doc.font('Helvetica-Bold').fontSize(8).fillColor('#FFFFFF').text(title, cardX + 12, startY + 6);

  let ry = startY + headerH + 5;
  for (let i = 0; i < rows.length; i++) {
    const [label, val, valColor] = rows[i];
    if (i > 0) {
      doc
        .moveTo(cardX + 12, ry - 3)
        .lineTo(cardX + cardW - 12, ry - 3)
        .lineWidth(0.4)
        .strokeColor('#E2E8F0')
        .stroke();
    }
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#475D7D').text(label, cardX + 12, ry, { width: 190 });
    doc
      .font('Helvetica-Bold')
      .fontSize(8.8)
      .fillColor(valColor || '#07152E')
      .text(String(val ?? 'N/A'), cardX + 206, ry, { width: cardW - 218, align: 'right' });
    ry += rowH;
  }

  doc.y = startY + cardH + 10;
}

/**
 * Clean corporate consolidated Fee Statement PDF (A4, KairoEdge logo header, NO stamp/signatures/letterhead).
 */
async function generateStudentFeeStatementPDFBuffer({ student, payments, feeTotals, settings }) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 28 });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width;
    const pageHeight = doc.page.height;
    const margin = 28;
    const contentW = pageWidth - margin * 2;

    drawCompactBrandHeader(doc, settings, {
      badgeTitle: 'FEE STATEMENT',
      docNoLabel: 'Student ID',
      docNoValue: `KE-STU-${String(student.id).padStart(4, '0')}`,
      dateLabel: 'Generated',
      dateValue: formatDateReadable(new Date()),
    });

    const isFree = Boolean(feeTotals.is_free);
    const totalPayable = isFree ? 0 : Number(feeTotals.total_fee || 0);
    const originalFee = Number(feeTotals.original_fee || totalPayable);

    const summaryRows = [
      ['Student Full Name', student.name],
      ['Contact (Email / Mobile)', `${student.email}  |  ${student.mobile}`],
      ['College & Course', `${student.college} (${student.course})`],
      ['Internship & Domain', `${student.batch_name || 'Unassigned'}  •  ${student.domain_name || 'N/A'}`],
    ];
    if (feeTotals.fee_group_name) {
      summaryRows.push([
        'Fee Group / Tier',
        `${feeTotals.fee_group_name} (${feeTotals.fee_group_tier || 'Group Offer'})`,
        '#0062E6',
      ]);
    }
    if (originalFee > totalPayable) {
      summaryRows.push(['Standard Program Fee (MRP)', fmtInr(originalFee)]);
      summaryRows.push(['Offer / Waiver Discount', `- ${fmtInr(feeTotals.discount_amount)}`, '#059669']);
    }
    summaryRows.push(['Final Payable Fee', isFree ? 'FREE / EXEMPT (Rs. 0.00)' : fmtInr(totalPayable)]);
    summaryRows.push(['Total Paid Till Date', fmtInr(feeTotals.paid_amount), '#059669']);
    summaryRows.push([
      'Remaining Balance',
      fmtInr(feeTotals.remaining_amount),
      feeTotals.remaining_amount <= 0 ? '#059669' : '#DC2626',
    ]);

    drawSectionTable(doc, 'STUDENT ACCOUNT & FEE SUMMARY', summaryRows, doc.y);

    // Installments table
    let tY = doc.y + 2;
    doc.rect(margin, tY, contentW, 22).fill('#07152E');
    doc.font('Helvetica-Bold').fontSize(8).fillColor('#FFFFFF');
    doc.text('#', margin + 8, tY + 7, { width: 20 });
    doc.text('Receipt No.', margin + 28, tY + 7, { width: 95 });
    doc.text('Paid Date', margin + 126, tY + 7, { width: 72 });
    doc.text('Installment / Mode / Ref', margin + 202, tY + 7, { width: 225 });
    doc.text('Amount', margin + contentW - 102, tY + 7, { width: 92, align: 'right' });

    tY += 22;
    if (!payments.length) {
      doc.rect(margin, tY, contentW, 28).fillAndStroke('#F8FAFC', '#CBD5E1');
      doc
        .font('Helvetica')
        .fontSize(9)
        .fillColor('#64748B')
        .text(
          isFree ? 'Student is marked Free / 100% Fee Exempt.' : 'No fee payments recorded yet.',
          margin + 10,
          tY + 9,
          { width: contentW - 20, align: 'center' }
        );
      tY += 28;
    } else {
      for (let i = 0; i < payments.length; i++) {
        const p = payments[i];
        const rowBg = i % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
        doc.rect(margin, tY, contentW, 24).fillAndStroke(rowBg, '#E2E8F0');
        doc.font('Helvetica-Bold').fontSize(8.2).fillColor('#475D7D').text(String(i + 1), margin + 8, tY + 8, { width: 20 });
        doc.font('Helvetica-Bold').fontSize(8.2).fillColor('#07152E').text(p.receipt_no, margin + 28, tY + 8, { width: 95 });
        doc.font('Helvetica').fontSize(8.2).fillColor('#334155').text(formatDateReadable(p.payment_date), margin + 126, tY + 8, { width: 72 });
        const modeTxt = p.transaction_ref
          ? `${p.installment_label} (${p.payment_mode} • ${p.transaction_ref})`
          : `${p.installment_label} (${p.payment_mode})`;
        doc.font('Helvetica').fontSize(8).fillColor('#334155').text(modeTxt, margin + 202, tY + 8, { width: 225, ellipsis: true });
        doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#0062E6').text(fmtInr(p.amount), margin + contentW - 102, tY + 8, { width: 92, align: 'right' });
        tY += 24;
      }
    }

    doc.rect(0, pageHeight - 28, pageWidth, 28).fill('#F1F5F9');
    doc
      .font('Helvetica')
      .fontSize(7.5)
      .fillColor('#475D7D')
      .text(
        'Computer-generated fee ledger statement • No physical stamp or signature required • KairoEdge Technologies Private Limited (info@kairoedge.com)',
        margin,
        pageHeight - 18,
        { width: contentW, align: 'center' }
      );

    doc.end();
  });
}

module.exports = {
  generatePaymentReceiptPDFBuffer,
  generateStudentFeeStatementPDFBuffer,
};

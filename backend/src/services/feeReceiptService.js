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

/**
 * Draws a standalone corporate KairoEdge Fee Receipt header (never uses the letter background image)
 */
function drawCorporateReceiptHeader(doc, settings, { badgeTitle, docNoLabel, docNoValue, dateLabel, dateValue }) {
  const pageWidth = doc.page.width;
  const logoFile =
    resolveAssetPath(settings.logo_path) ||
    resolveAssetPath('/uploads/company/kairoedge-logo-circle.jpg');

  // Deep KairoEdge Executive Header Band
  doc.rect(0, 0, pageWidth, 108).fill('#07152E');
  doc.rect(0, 108, pageWidth, 4).fill('#0062E6');
  doc.rect(0, 112, pageWidth, 2).fill('#0EC5F3');

  // Logo badge
  if (logoFile) {
    try {
      doc.roundedRect(42, 20, 56, 56, 10).fill('#FFFFFF');
      doc.image(logoFile, 47, 25, { width: 46, height: 46, fit: [46, 46] });
    } catch {
      // ignore
    }
  }

  const textLeft = logoFile ? 110 : 42;
  doc
    .font('Helvetica-Bold')
    .fontSize(15)
    .fillColor('#FFFFFF')
    .text(settings.company_name || 'KairoEdge Technologies Private Limited', textLeft, 23, {
      width: 270,
    });
  doc
    .font('Helvetica')
    .fontSize(8)
    .fillColor('#CBD5E1')
    .text(settings.address || 'Swami Samarth Society, F-14, Sai Chowk, Pashan Sus-road, Pune 411021', textLeft, 44, {
      width: 265,
    })
    .text(
      `${settings.email || 'info@kairoedge.com'}  |  ${settings.phone || '+91 7083642355'}  |  kairoedge.com`,
      textLeft,
      67,
      { width: 280 }
    );

  // Right-side Official Receipt Tag Box
  const boxX = pageWidth - 204;
  doc.roundedRect(boxX, 20, 162, 70, 8).fill('#0F2654');
  doc
    .font('Helvetica-Bold')
    .fontSize(8)
    .fillColor('#0EC5F3')
    .text(badgeTitle, boxX + 12, 29, { width: 138, align: 'right', characterSpacing: 0.9 });
  doc
    .font('Helvetica-Bold')
    .fontSize(10.5)
    .fillColor('#FFFFFF')
    .text(`${docNoLabel}: ${docNoValue}`, boxX + 12, 44, { width: 138, align: 'right' });
  doc
    .font('Helvetica')
    .fontSize(8.2)
    .fillColor('#93C5FD')
    .text(`${dateLabel}: ${dateValue}`, boxX + 12, 63, { width: 138, align: 'right' });

  doc.y = 132;
}

function drawReceiptFooter(doc, settings, { includeStamp = true, includeSignatures = true }) {
  const pageWidth = doc.page.width;
  const pageHeight = doc.page.height;
  const stampFile = resolveAssetPath(settings.stamp_path);
  const signatureFile = resolveAssetPath(settings.signature_path);
  const signature2File = resolveAssetPath(settings.signature2_path);

  const footerStartY = Math.max(doc.y + 18, pageHeight - 142);

  doc
    .moveTo(42, footerStartY - 8)
    .lineTo(pageWidth - 42, footerStartY - 8)
    .lineWidth(0.75)
    .strokeColor('#E2E8F0')
    .stroke();

  if (includeSignatures) {
    if (signatureFile) {
      try {
        doc.image(signatureFile, 48, footerStartY + 2, { height: 32 });
      } catch {
        // ignore
      }
    }
    if (signature2File) {
      try {
        doc.image(signature2File, pageWidth - 196, footerStartY + 2, { height: 32 });
      } catch {
        // ignore
      }
    }
  }

  doc
    .moveTo(42, footerStartY + 38)
    .lineTo(195, footerStartY + 38)
    .lineWidth(0.75)
    .strokeColor('#94A3B8')
    .stroke();
  doc
    .font('Helvetica-Bold')
    .fontSize(9)
    .fillColor('#07152E')
    .text(settings.signatory_name || 'Chetan Muli', 42, footerStartY + 43);
  doc
    .font('Helvetica')
    .fontSize(7.8)
    .fillColor('#475D7D')
    .text(settings.signatory_designation || 'Managing Director', 42, footerStartY + 55);

  if (includeStamp && stampFile) {
    try {
      doc.image(stampFile, pageWidth / 2 - 33, footerStartY - 2, { width: 66, height: 66 });
    } catch {
      // ignore
    }
  }

  doc
    .moveTo(pageWidth - 198, footerStartY + 38)
    .lineTo(pageWidth - 42, footerStartY + 38)
    .lineWidth(0.75)
    .strokeColor('#94A3B8')
    .stroke();
  doc
    .font('Helvetica-Bold')
    .fontSize(9)
    .fillColor('#07152E')
    .text(settings.signatory2_name || 'Tejas Walunjkar', pageWidth - 198, footerStartY + 43, {
      width: 156,
      align: 'right',
    });
  doc
    .font('Helvetica')
    .fontSize(7.8)
    .fillColor('#475D7D')
    .text(settings.signatory2_designation || 'Director & CTO', pageWidth - 198, footerStartY + 55, {
      width: 156,
      align: 'right',
    });

  // Clean bottom band
  doc.rect(0, pageHeight - 28, pageWidth, 28).fill('#F1F5F9');
  doc
    .font('Helvetica')
    .fontSize(7.5)
    .fillColor('#475D7D')
    .text(
      'Computer-generated fee receipt • KairoEdge Technologies Private Limited • Verify queries at info@kairoedge.com',
      42,
      pageHeight - 18,
      { width: pageWidth - 84, align: 'center' }
    );
}

function drawSectionTable(doc, title, rows, startY, accentHex = '#07152E') {
  const pageWidth = doc.page.width;
  const cardX = 42;
  const cardW = pageWidth - 84;
  const headerH = 22;
  const rowH = 21;
  const cardH = headerH + rows.length * rowH + 8;

  doc.roundedRect(cardX, startY, cardW, cardH, 6).fillAndStroke('#FFFFFF', '#CBD5E1');
  doc.rect(cardX, startY, cardW, headerH).fill(accentHex);
  doc
    .font('Helvetica-Bold')
    .fontSize(8.4)
    .fillColor('#FFFFFF')
    .text(title, cardX + 12, startY + 7);

  let ry = startY + headerH + 6;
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
    doc
      .font('Helvetica-Bold')
      .fontSize(8.8)
      .fillColor('#475D7D')
      .text(label, cardX + 12, ry, { width: 190 });
    doc
      .font('Helvetica-Bold')
      .fontSize(9.2)
      .fillColor(valColor || '#07152E')
      .text(String(val ?? 'N/A'), cardX + 206, ry, { width: cardW - 218, align: 'right' });
    ry += rowH;
  }

  doc.y = startY + cardH + 12;
}

async function generatePaymentReceiptPDFBuffer({
  student,
  payment,
  feeTotals,
  settings,
  includeStamp = true,
  includeSignatures = true,
}) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 42 });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width;

    drawCorporateReceiptHeader(doc, settings, {
      badgeTitle: 'FEE PAYMENT RECEIPT',
      docNoLabel: 'Receipt',
      docNoValue: payment.receipt_no,
      dateLabel: 'Paid On',
      dateValue: formatDateReadable(payment.payment_date),
    });

    // Amount Hero Box
    const heroY = doc.y;
    const isFree = Boolean(feeTotals.is_free);
    const isSettled = isFree || Number(feeTotals.remaining_amount || 0) <= 0;
    doc
      .roundedRect(42, heroY, pageWidth - 84, 58, 8)
      .fillAndStroke('#EFF6FF', '#93C5FD');

    doc
      .font('Helvetica-Bold')
      .fontSize(8.2)
      .fillColor('#0062E6')
      .text(
        `RECEIVED WITH THANKS — ${String(payment.installment_label || 'INSTALLMENT').toUpperCase()}`,
        58,
        heroY + 10
      );
    doc
      .font('Helvetica-Bold')
      .fontSize(20)
      .fillColor('#07152E')
      .text(fmtInr(payment.amount), 58, heroY + 24);

    // Status pill right
    const pillText = isFree
      ? 'FREE / SCHOLARSHIP'
      : isSettled
      ? 'FULLY PAID'
      : `BALANCE DUE: ${fmtInr(feeTotals.remaining_amount)}`;
    const pillColor = isSettled ? '#059669' : '#B45309';
    const pillBg = isSettled ? '#DCFCE7' : '#FEF3C7';
    doc.roundedRect(pageWidth - 230, heroY + 16, 174, 26, 6).fill(pillBg);
    doc
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .fillColor(pillColor)
      .text(pillText, pageWidth - 230, heroY + 24, { width: 174, align: 'center' });

    doc.y = heroY + 72;

    drawSectionTable(
      doc,
      'STUDENT & INTERNSHIP DETAILS',
      [
        ['Student Full Name', student.name],
        ['Contact (Email / Mobile)', `${student.email}  |  ${student.mobile}`],
        ['College & Stream', `${student.college} (${student.course})`],
        ['Internship Program', `${student.batch_name || 'Unassigned'} (${student.internship_type})`],
        ['Domain / Technology Track', student.domain_name || 'N/A'],
      ],
      doc.y
    );

    const feeRows = [
      ['Installment / Payment Step', payment.installment_label || 'Advance / Token'],
      ['Payment Mode', payment.payment_mode || 'UPI'],
      ['Transaction / UTR Ref.', payment.transaction_ref || 'N/A'],
    ];

    if (feeTotals.fee_group_name) {
      feeRows.push([
        'Fee Group / Tier',
        `${feeTotals.fee_group_name} (${feeTotals.fee_group_tier || 'Group Offer'})`,
        '#0062E6',
      ]);
    }

    if (Number(feeTotals.original_fee || 0) > Number(feeTotals.total_fee || 0)) {
      feeRows.push(['Standard Program Fee (MRP)', fmtInr(feeTotals.original_fee)]);
      feeRows.push([
        feeTotals.fee_note ? `Discount (${feeTotals.fee_note})` : 'Offer / Group Discount',
        `- ${fmtInr(feeTotals.discount_amount)}`,
        '#059669',
      ]);
    } else if (feeTotals.fee_note) {
      feeRows.push(['Fee Plan / Offer Tag', feeTotals.fee_note]);
    }

    feeRows.push([
      'Final Payable Fee',
      isFree ? 'FREE (Rs. 0.00)' : fmtInr(feeTotals.total_fee),
    ]);
    feeRows.push(['Amount Paid (This Receipt)', fmtInr(payment.amount), '#0062E6']);
    feeRows.push(['Total Paid Till Date', fmtInr(feeTotals.paid_amount), '#059669']);
    feeRows.push([
      'Remaining Balance',
      fmtInr(feeTotals.remaining_amount),
      feeTotals.remaining_amount <= 0 ? '#059669' : '#DC2626',
    ]);

    drawSectionTable(doc, 'FEE STRUCTURE & PAYMENT SUMMARY', feeRows, doc.y, '#0052C2');

    if (payment.notes) {
      doc
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .fillColor('#475D7D')
        .text(`Remarks: ${payment.notes}`, 42, doc.y, { width: pageWidth - 84 });
      doc.moveDown(0.5);
    }

    drawReceiptFooter(doc, settings, { includeStamp, includeSignatures });
    doc.end();
  });
}

async function generateStudentFeeStatementPDFBuffer({
  student,
  payments,
  feeTotals,
  settings,
  includeStamp = true,
  includeSignatures = true,
}) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 42 });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width;

    drawCorporateReceiptHeader(doc, settings, {
      badgeTitle: 'CONSOLIDATED FEE LEDGER',
      docNoLabel: 'Student ID',
      docNoValue: `KE-STU-${String(student.id).padStart(4, '0')}`,
      dateLabel: 'Statement',
      dateValue: formatDateReadable(new Date()),
    });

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

    if (Number(feeTotals.original_fee || 0) > Number(feeTotals.total_fee || 0)) {
      summaryRows.push(['Standard Program Fee (MRP)', fmtInr(feeTotals.original_fee)]);
      summaryRows.push(['Offer / Waiver Discount', `- ${fmtInr(feeTotals.discount_amount)}`, '#059669']);
    }
    summaryRows.push([
      'Final Payable Fee',
      feeTotals.is_free ? 'FREE / EXEMPT (Rs. 0.00)' : fmtInr(feeTotals.total_fee),
    ]);
    summaryRows.push(['Total Paid', fmtInr(feeTotals.paid_amount), '#059669']);
    summaryRows.push([
      'Remaining Balance',
      fmtInr(feeTotals.remaining_amount),
      feeTotals.remaining_amount <= 0 ? '#059669' : '#DC2626',
    ]);

    drawSectionTable(doc, 'STUDENT ACCOUNT & FEE SUMMARY', summaryRows, doc.y);

    // Installments table
    const tX = 42;
    const tW = pageWidth - 84;
    let tY = doc.y + 2;
    doc.rect(tX, tY, tW, 22).fill('#07152E');
    doc.font('Helvetica-Bold').fontSize(8).fillColor('#FFFFFF');
    doc.text('#', tX + 8, tY + 7, { width: 20 });
    doc.text('Receipt No.', tX + 28, tY + 7, { width: 95 });
    doc.text('Paid Date', tX + 126, tY + 7, { width: 72 });
    doc.text('Installment / Mode / Ref', tX + 202, tY + 7, { width: 205 });
    doc.text('Amount', tX + tW - 102, tY + 7, { width: 92, align: 'right' });

    tY += 22;
    if (!payments.length) {
      doc.rect(tX, tY, tW, 28).fillAndStroke('#F8FAFC', '#CBD5E1');
      doc
        .font('Helvetica')
        .fontSize(9)
        .fillColor('#64748B')
        .text(
          feeTotals.is_free ? 'Student is marked Free / 100% Fee Exempt.' : 'No fee payments recorded yet.',
          tX + 10,
          tY + 9,
          { width: tW - 20, align: 'center' }
        );
      tY += 28;
    } else {
      for (let i = 0; i < payments.length; i++) {
        const p = payments[i];
        const rowBg = i % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
        doc.rect(tX, tY, tW, 24).fillAndStroke(rowBg, '#E2E8F0');
        doc.font('Helvetica-Bold').fontSize(8.2).fillColor('#475D7D').text(String(i + 1), tX + 8, tY + 8, { width: 20 });
        doc.font('Helvetica-Bold').fontSize(8.2).fillColor('#07152E').text(p.receipt_no, tX + 28, tY + 8, { width: 95 });
        doc.font('Helvetica').fontSize(8.2).fillColor('#334155').text(formatDateReadable(p.payment_date), tX + 126, tY + 8, { width: 72 });
        const modeTxt = p.transaction_ref ? `${p.installment_label} (${p.payment_mode} • ${p.transaction_ref})` : `${p.installment_label} (${p.payment_mode})`;
        doc.font('Helvetica').fontSize(8).fillColor('#334155').text(modeTxt, tX + 202, tY + 8, { width: 205, ellipsis: true });
        doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#0062E6').text(fmtInr(p.amount), tX + tW - 102, tY + 8, { width: 92, align: 'right' });
        tY += 24;
      }
    }

    doc.y = tY + 10;
    drawReceiptFooter(doc, settings, { includeStamp, includeSignatures });
    doc.end();
  });
}

module.exports = {
  generatePaymentReceiptPDFBuffer,
  generateStudentFeeStatementPDFBuffer,
};

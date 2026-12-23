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

function drawDocumentHeader(doc, settings) {
  const pageWidth = doc.page.width;
  const pageHeight = doc.page.height;
  const letterheadFile = resolveAssetPath(settings.letterhead_path);
  const logoFile = resolveAssetPath(settings.logo_path);

  if (letterheadFile) {
    doc.image(letterheadFile, 0, 0, { width: pageWidth, height: pageHeight });
    doc.y = 140;
  } else {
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
}

function drawReceiptSignatures(doc, settings, { includeStamp = true, includeSignatures = true }) {
  const pageWidth = doc.page.width;
  const pageHeight = doc.page.height;
  const letterheadFile = resolveAssetPath(settings.letterhead_path);
  const stampFile = resolveAssetPath(settings.stamp_path);
  const signatureFile = resolveAssetPath(settings.signature_path);
  const signature2File = resolveAssetPath(settings.signature2_path);

  const bottomSafeLimit = letterheadFile ? pageHeight - 135 : pageHeight - 85;
  const footerStartY = Math.min(Math.max(doc.y + 24, bottomSafeLimit - 95), bottomSafeLimit - 85);

  if (includeSignatures) {
    if (signatureFile) {
      try {
        doc.image(signatureFile, 56, footerStartY - 4, { height: 34 });
      } catch {
        // ignore
      }
    }
    if (signature2File) {
      try {
        doc.image(signature2File, pageWidth - 208, footerStartY - 4, { height: 34 });
      } catch {
        // ignore
      }
    }
  }

  doc
    .moveTo(54, footerStartY + 34)
    .lineTo(205, footerStartY + 34)
    .lineWidth(0.75)
    .strokeColor('#94A3B8')
    .stroke();
  doc
    .font('Helvetica-Bold')
    .fontSize(9.5)
    .fillColor('#07152E')
    .text(settings.signatory_name || 'Chetan Muli', 54, footerStartY + 39);
  doc
    .font('Helvetica')
    .fontSize(8)
    .fillColor('#475D7D')
    .text(settings.signatory_designation || 'Managing Director', 54, footerStartY + 51);

  if (includeStamp && stampFile) {
    try {
      doc.image(stampFile, pageWidth / 2 - 34, footerStartY - 6, { width: 68, height: 68 });
    } catch {
      // ignore
    }
  }

  doc
    .moveTo(pageWidth - 210, footerStartY + 34)
    .lineTo(pageWidth - 54, footerStartY + 34)
    .lineWidth(0.75)
    .strokeColor('#94A3B8')
    .stroke();
  doc
    .font('Helvetica-Bold')
    .fontSize(9.5)
    .fillColor('#07152E')
    .text(settings.signatory2_name || 'Tejas Walunjkar', pageWidth - 210, footerStartY + 39, {
      width: 156,
      align: 'right',
    });
  doc
    .font('Helvetica')
    .fontSize(8)
    .fillColor('#475D7D')
    .text(settings.signatory2_designation || 'Director & CTO', pageWidth - 210, footerStartY + 51, {
      width: 156,
      align: 'right',
    });

  doc
    .font('Helvetica')
    .fontSize(7.5)
    .fillColor('#64748B')
    .text(
      'This is an official computer-generated fee receipt issued by KairoEdge Technologies Private Limited.',
      54,
      footerStartY + 72,
      { width: pageWidth - 108, align: 'center' }
    );
}

function drawKeyValueCard(doc, title, rows, startY) {
  const pageWidth = doc.page.width;
  const cardX = 54;
  const cardW = pageWidth - 108;
  const headerH = 22;
  const rowH = 20;
  const cardH = headerH + rows.length * rowH + 8;

  doc
    .roundedRect(cardX, startY, cardW, cardH, 6)
    .fillAndStroke('#F8FAFC', '#CBD5E1');
  doc.rect(cardX, startY, cardW, headerH).fill('#07152E');
  doc
    .font('Helvetica-Bold')
    .fontSize(8.5)
    .fillColor('#FFFFFF')
    .text(title, cardX + 12, startY + 7);

  let ry = startY + headerH + 6;
  for (let i = 0; i < rows.length; i++) {
    const [label, val, highlight] = rows[i];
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
      .text(label, cardX + 12, ry, { width: 170 });
    doc
      .font('Helvetica-Bold')
      .fontSize(9.2)
      .fillColor(highlight || '#07152E')
      .text(String(val || 'N/A'), cardX + 185, ry, { width: cardW - 197, align: 'right' });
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
    const doc = new PDFDocument({ size: 'A4', margin: 54 });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width;
    drawDocumentHeader(doc, settings);

    const titleY = doc.y;
    doc
      .font('Helvetica-Bold')
      .fontSize(8.2)
      .fillColor('#0062E6')
      .text('OFFICIAL PAYMENT ACKNOWLEDGEMENT', 54, titleY - 4, {
        width: pageWidth - 108,
        align: 'center',
        characterSpacing: 1.3,
      });
    doc
      .font('Helvetica-Bold')
      .fontSize(15)
      .fillColor('#07152E')
      .text('INTERNSHIP FEE RECEIPT', 54, titleY + 9, {
        width: pageWidth - 108,
        align: 'center',
      });
    doc
      .moveTo(pageWidth / 2 - 90, titleY + 30)
      .lineTo(pageWidth / 2 + 90, titleY + 30)
      .lineWidth(1.5)
      .strokeColor('#0062E6')
      .stroke();

    const metaY = titleY + 42;
    doc
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .fillColor('#07152E')
      .text(`Receipt No: ${payment.receipt_no}`, 54, metaY);
    doc
      .font('Helvetica-Bold')
      .fontSize(9.2)
      .fillColor('#475D7D')
      .text(`Payment Date: ${formatDateReadable(payment.payment_date)}`, 54, metaY, {
        width: pageWidth - 108,
        align: 'right',
      });

    doc
      .moveTo(54, metaY + 15)
      .lineTo(pageWidth - 54, metaY + 15)
      .lineWidth(0.5)
      .strokeColor('#CBD5E1')
      .stroke();

    // Highlighted Paid Amount Banner
    const bannerY = metaY + 24;
    doc
      .roundedRect(54, bannerY, pageWidth - 108, 48, 8)
      .fillAndStroke('#EFF6FF', '#93C5FD');
    doc
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .fillColor('#0062E6')
      .text(`AMOUNT RECEIVED (${String(payment.installment_label || 'INSTALLMENT').toUpperCase()})`, 68, bannerY + 9);
    doc
      .font('Helvetica-Bold')
      .fontSize(17)
      .fillColor('#07152E')
      .text(fmtInr(payment.amount), 68, bannerY + 22);
    doc
      .font('Helvetica-Bold')
      .fontSize(9)
      .fillColor(feeTotals.remaining_amount <= 0 ? '#059669' : '#D97706')
      .text(
        feeTotals.remaining_amount <= 0 ? 'STATUS: FULLY PAID' : `BALANCE REMAINING: ${fmtInr(feeTotals.remaining_amount)}`,
        68,
        bannerY + 19,
        { width: pageWidth - 136, align: 'right' }
      );

    drawKeyValueCard(
      doc,
      'STUDENT & INTERNSHIP DETAILS',
      [
        ['Student Full Name', student.name],
        ['Email / Mobile', `${student.email}  |  ${student.mobile}`],
        ['College & Course', `${student.college} (${student.course})`],
        ['Internship Program', `${student.batch_name || 'General'} (${student.internship_type})`],
        ['Domain / Technology Track', student.domain_name || 'N/A'],
      ],
      bannerY + 60
    );

    drawKeyValueCard(
      doc,
      'PAYMENT & FEE LEDGER SUMMARY',
      [
        ['Installment / Step', payment.installment_label || 'Installment'],
        ['Payment Mode', payment.payment_mode || 'UPI'],
        ['Transaction / Reference No.', payment.transaction_ref || 'N/A'],
        ['This Payment Amount', fmtInr(payment.amount), '#0062E6'],
        ['Total Applicable Fee', fmtInr(feeTotals.total_fee)],
        ['Total Paid Till Date', fmtInr(feeTotals.paid_amount), '#059669'],
        [
          'Remaining Balance',
          fmtInr(feeTotals.remaining_amount),
          feeTotals.remaining_amount <= 0 ? '#059669' : '#DC2626',
        ],
      ],
      doc.y
    );

    if (payment.notes) {
      doc
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .fillColor('#475D7D')
        .text(`Remarks: ${payment.notes}`, 54, doc.y, { width: pageWidth - 108 });
      doc.moveDown(0.5);
    }

    drawReceiptSignatures(doc, settings, { includeStamp, includeSignatures });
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
    const doc = new PDFDocument({ size: 'A4', margin: 54 });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width;
    drawDocumentHeader(doc, settings);

    const titleY = doc.y;
    doc
      .font('Helvetica-Bold')
      .fontSize(8.2)
      .fillColor('#0062E6')
      .text('CONSOLIDATED INSTALLMENT LEDGER', 54, titleY - 4, {
        width: pageWidth - 108,
        align: 'center',
        characterSpacing: 1.3,
      });
    doc
      .font('Helvetica-Bold')
      .fontSize(14.5)
      .fillColor('#07152E')
      .text('STUDENT FEE STATEMENT & RECEIPT HISTORY', 54, titleY + 9, {
        width: pageWidth - 108,
        align: 'center',
      });
    doc
      .moveTo(pageWidth / 2 - 115, titleY + 30)
      .lineTo(pageWidth / 2 + 115, titleY + 30)
      .lineWidth(1.5)
      .strokeColor('#0062E6')
      .stroke();

    const metaY = titleY + 40;
    doc
      .font('Helvetica-Bold')
      .fontSize(9)
      .fillColor('#475D7D')
      .text(`Statement Date: ${formatDateReadable(new Date())}`, 54, metaY, {
        width: pageWidth - 108,
        align: 'right',
      });

    drawKeyValueCard(
      doc,
      'STUDENT & FEE ACCOUNT SUMMARY',
      [
        ['Student Name', student.name],
        ['Email / Mobile', `${student.email}  |  ${student.mobile}`],
        ['College & Course', `${student.college} (${student.course})`],
        ['Internship & Domain', `${student.batch_name || 'Unassigned'}  •  ${student.domain_name || 'N/A'}`],
        ['Total Applicable Fee', fmtInr(feeTotals.total_fee)],
        ['Total Paid', fmtInr(feeTotals.paid_amount), '#059669'],
        [
          'Remaining Balance',
          fmtInr(feeTotals.remaining_amount),
          feeTotals.remaining_amount <= 0 ? '#059669' : '#DC2626',
        ],
      ],
      metaY + 18
    );

    // Installments table
    const tX = 54;
    const tW = pageWidth - 108;
    let tY = doc.y + 4;
    doc.rect(tX, tY, tW, 22).fill('#07152E');
    doc.font('Helvetica-Bold').fontSize(8).fillColor('#FFFFFF');
    doc.text('#', tX + 8, tY + 7, { width: 20 });
    doc.text('Receipt No.', tX + 28, tY + 7, { width: 95 });
    doc.text('Date', tX + 125, tY + 7, { width: 70 });
    doc.text('Installment / Mode', tX + 198, tY + 7, { width: 175 });
    doc.text('Amount', tX + tW - 105, tY + 7, { width: 95, align: 'right' });

    tY += 22;
    if (!payments.length) {
      doc.rect(tX, tY, tW, 28).fillAndStroke('#F8FAFC', '#CBD5E1');
      doc
        .font('Helvetica')
        .fontSize(9)
        .fillColor('#64748B')
        .text('No payments recorded yet.', tX + 10, tY + 9, { width: tW - 20, align: 'center' });
      tY += 28;
    } else {
      for (let i = 0; i < payments.length; i++) {
        const p = payments[i];
        const rowBg = i % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
        doc.rect(tX, tY, tW, 24).fillAndStroke(rowBg, '#E2E8F0');
        doc.font('Helvetica-Bold').fontSize(8.2).fillColor('#475D7D').text(String(i + 1), tX + 8, tY + 8, { width: 20 });
        doc.font('Helvetica-Bold').fontSize(8.2).fillColor('#07152E').text(p.receipt_no, tX + 28, tY + 8, { width: 95 });
        doc.font('Helvetica').fontSize(8.2).fillColor('#334155').text(formatDateReadable(p.payment_date), tX + 125, tY + 8, { width: 70 });
        const modeTxt = p.transaction_ref ? `${p.installment_label} (${p.payment_mode} • ${p.transaction_ref})` : `${p.installment_label} (${p.payment_mode})`;
        doc.font('Helvetica').fontSize(8).fillColor('#334155').text(modeTxt, tX + 198, tY + 8, { width: 175, ellipsis: true });
        doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#0062E6').text(fmtInr(p.amount), tX + tW - 105, tY + 8, { width: 95, align: 'right' });
        tY += 24;
      }
    }

    doc.y = tY + 10;
    drawReceiptSignatures(doc, settings, { includeStamp, includeSignatures });
    doc.end();
  });
}

module.exports = {
  generatePaymentReceiptPDFBuffer,
  generateStudentFeeStatementPDFBuffer,
};

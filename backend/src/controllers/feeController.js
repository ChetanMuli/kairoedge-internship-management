const { query, getPool } = require('../config/db');
const { logAudit, createNotification } = require('../utils/audit');
const { parseTeacherPermissions, sanitizeFilename } = require('../utils/helpers');
const {
  generatePaymentReceiptPDFBuffer,
  generateStudentFeeStatementPDFBuffer,
} = require('../services/feeReceiptService');

async function hasFeeManageAccess(reqUser) {
  if (!reqUser) return false;
  if (reqUser.role === 'super_admin' || reqUser.role === 'admin') return true;
  if (reqUser.role === 'teacher') {
    const rows = await query('SELECT permissions FROM users WHERE id = ?', [reqUser.id]);
    const perms = parseTeacherPermissions(rows[0]?.permissions);
    return Boolean(perms.can_manage_fees);
  }
  return false;
}

function computeStudentFeeStats(row, payments = []) {
  const isFree = Boolean(Number(row.is_free));
  const batchPayable = Number(row.batch_default_fee || 0);
  const batchOriginal = Math.max(batchPayable, Number(row.batch_original_fee || batchPayable));

  const hasCustomFee = row.custom_fee !== null && row.custom_fee !== undefined;
  const hasCustomOriginal = row.custom_original_fee !== null && row.custom_original_fee !== undefined;

  const payableFee = isFree ? 0 : hasCustomFee ? Number(row.custom_fee) : batchPayable;
  const originalFee = isFree
    ? hasCustomOriginal
      ? Number(row.custom_original_fee)
      : batchOriginal
    : Math.max(
        payableFee,
        Number(
          hasCustomOriginal
            ? row.custom_original_fee
            : hasCustomFee
            ? Math.max(batchOriginal, payableFee)
            : batchOriginal
        )
      );

  const discountAmount = isFree
    ? originalFee
    : Math.max(0, Number((originalFee - payableFee).toFixed(2)));
  const paidAmount = payments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const remainingAmount = isFree ? 0 : Math.max(0, Number((payableFee - paidAmount).toFixed(2)));

  let feeStatus = 'Not Set';
  if (isFree) {
    feeStatus = 'Free';
  } else if (payableFee > 0) {
    if (paidAmount >= payableFee) feeStatus = 'Paid';
    else if (paidAmount > 0) feeStatus = 'Partial';
    else feeStatus = 'Unpaid';
  } else if (paidAmount > 0) {
    feeStatus = 'Partial';
  }

  return {
    is_free: isFree,
    fee_note: row.fee_note || null,
    batch_original_fee: Number(batchOriginal.toFixed(2)),
    batch_default_fee: Number(batchPayable.toFixed(2)),
    custom_original_fee: hasCustomOriginal ? Number(Number(row.custom_original_fee).toFixed(2)) : null,
    custom_fee: hasCustomFee ? Number(Number(row.custom_fee).toFixed(2)) : null,
    is_custom_fee: hasCustomFee || hasCustomOriginal || isFree,
    original_fee: Number(originalFee.toFixed(2)),
    discount_amount: Number(discountAmount.toFixed(2)),
    total_fee: Number(payableFee.toFixed(2)),
    paid_amount: Number(paidAmount.toFixed(2)),
    remaining_amount: remainingAmount,
    fee_status: feeStatus,
    installment_count: payments.length,
    last_payment_date: payments.length ? payments[0].payment_date : null,
  };
}

async function fetchStudentWithFeeData(studentId) {
  const rows = await query(
    `SELECT u.id, u.name, u.email, u.mobile, u.status, u.avatar_url,
            sp.college, sp.course, sp.year, sp.internship_type, sp.duration_label, sp.duration_months,
            sp.batch_id, sp.requested_batch_id, sp.domain_id, sp.preferred_domain_id,
            sp.custom_original_fee, sp.custom_fee, sp.is_free, sp.fee_note,
            COALESCE(d.name, pd.name, 'N/A') AS domain_name,
            COALESCE(b.name, rb.name, 'Unassigned') AS batch_name,
            COALESCE(b.original_fee, rb.original_fee, b.default_fee, rb.default_fee, 0) AS batch_original_fee,
            COALESCE(b.default_fee, rb.default_fee, 0) AS batch_default_fee
     FROM users u
     JOIN student_profiles sp ON sp.user_id = u.id
     LEFT JOIN domains d ON d.id = sp.domain_id
     LEFT JOIN domains pd ON pd.id = sp.preferred_domain_id
     LEFT JOIN batches b ON b.id = sp.batch_id
     LEFT JOIN batches rb ON rb.id = sp.requested_batch_id
     WHERE u.id = ? AND u.role = 'student' AND u.deleted_at IS NULL`,
    [studentId]
  );
  if (!rows.length) return null;

  const payments = await query(
    `SELECT fp.*, DATE_FORMAT(fp.payment_date, '%Y-%m-%d') AS payment_date,
            rec.name AS recorded_by_name
     FROM fee_payments fp
     LEFT JOIN users rec ON rec.id = fp.recorded_by
     WHERE fp.student_id = ? AND fp.deleted_at IS NULL
     ORDER BY fp.payment_date DESC, fp.id DESC`,
    [studentId]
  );
  const stats = computeStudentFeeStats(rows[0], payments);
  return { student: { ...rows[0], ...stats }, payments };
}

async function getFeeSummary(req, res) {
  try {
    if (!(await hasFeeManageAccess(req.user))) {
      return res.status(403).json({ error: 'You do not have permission to manage fees & receipts' });
    }

    const [batches, stuRows, payRows] = await Promise.all([
      query(
        `SELECT b.id, b.name, b.type, b.duration_label, b.duration_months, b.original_fee, b.default_fee, b.status,
                (SELECT COUNT(*) FROM student_profiles sp JOIN users u ON u.id = sp.user_id WHERE sp.batch_id = b.id AND u.deleted_at IS NULL) AS student_count
         FROM batches b
         WHERE b.deleted_at IS NULL
         ORDER BY b.created_at DESC`
      ),
      query(
        `SELECT u.id, u.name, u.email, u.mobile, u.status, u.avatar_url,
                sp.college, sp.course, sp.year, sp.internship_type, sp.duration_label, sp.duration_months,
                sp.batch_id, sp.requested_batch_id,
                sp.custom_original_fee, sp.custom_fee, sp.is_free, sp.fee_note,
                COALESCE(d.name, pd.name, 'N/A') AS domain_name,
                COALESCE(b.name, rb.name, 'Unassigned') AS batch_name,
                COALESCE(b.original_fee, rb.original_fee, b.default_fee, rb.default_fee, 0) AS batch_original_fee,
                COALESCE(b.default_fee, rb.default_fee, 0) AS batch_default_fee
         FROM users u
         JOIN student_profiles sp ON sp.user_id = u.id
         LEFT JOIN domains d ON d.id = sp.domain_id
         LEFT JOIN domains pd ON pd.id = sp.preferred_domain_id
         LEFT JOIN batches b ON b.id = sp.batch_id
         LEFT JOIN batches rb ON rb.id = sp.requested_batch_id
         WHERE u.role = 'student' AND u.deleted_at IS NULL
         ORDER BY u.created_at DESC`
      ),
      query(
        `SELECT fp.*, DATE_FORMAT(fp.payment_date, '%Y-%m-%d') AS payment_date,
                u.name AS student_name, u.email AS student_email, u.mobile AS student_mobile,
                COALESCE(b.name, rb.name, 'Unassigned') AS batch_name,
                rec.name AS recorded_by_name
         FROM fee_payments fp
         JOIN users u ON u.id = fp.student_id
         JOIN student_profiles sp ON sp.user_id = u.id
         LEFT JOIN batches b ON b.id = COALESCE(fp.batch_id, sp.batch_id)
         LEFT JOIN batches rb ON rb.id = sp.requested_batch_id
         LEFT JOIN users rec ON rec.id = fp.recorded_by
         WHERE fp.deleted_at IS NULL AND u.deleted_at IS NULL
         ORDER BY fp.payment_date DESC, fp.id DESC`
      ),
    ]);

    const payByStudent = {};
    for (const p of payRows) {
      if (!payByStudent[p.student_id]) payByStudent[p.student_id] = [];
      payByStudent[p.student_id].push(p);
    }

    let totalExpectedFee = 0;
    let totalCollectedFee = 0;
    let totalRemainingFee = 0;
    let paidStudentsCount = 0;
    let partialStudentsCount = 0;
    let unpaidStudentsCount = 0;
    let freeStudentsCount = 0;

    const students = stuRows.map((row) => {
      const stuPayments = payByStudent[row.id] || [];
      const stats = computeStudentFeeStats(row, stuPayments);
      totalExpectedFee += stats.total_fee;
      totalCollectedFee += stats.paid_amount;
      totalRemainingFee += stats.remaining_amount;
      if (stats.fee_status === 'Free') freeStudentsCount++;
      else if (stats.fee_status === 'Paid') paidStudentsCount++;
      else if (stats.fee_status === 'Partial') partialStudentsCount++;
      else if (stats.fee_status === 'Unpaid') unpaidStudentsCount++;
      return {
        ...row,
        ...stats,
        payments: stuPayments,
      };
    });

    res.json({
      metrics: {
        totalExpectedFee: Number(totalExpectedFee.toFixed(2)),
        totalCollectedFee: Number(totalCollectedFee.toFixed(2)),
        totalRemainingFee: Number(totalRemainingFee.toFixed(2)),
        paidStudentsCount,
        partialStudentsCount,
        unpaidStudentsCount,
        freeStudentsCount,
        totalPaymentsCount: payRows.length,
      },
      batches,
      students,
      payments: payRows,
    });
  } catch (err) {
    console.error('getFeeSummary error:', err);
    res.status(500).json({ error: 'Failed to load fees & receipts summary' });
  }
}

async function getMyFees(req, res) {
  try {
    const info = await fetchStudentWithFeeData(req.user.id);
    if (!info) return res.status(404).json({ error: 'Student profile not found' });
    res.json(info);
  } catch (err) {
    console.error('getMyFees error:', err);
    res.status(500).json({ error: 'Failed to load your fee details' });
  }
}

async function setBatchDefaultFee(req, res) {
  try {
    if (!(await hasFeeManageAccess(req.user))) {
      return res.status(403).json({ error: 'You do not have permission to update internship fees' });
    }
    const batchId = Number(req.params.batchId);
    const offerFee = Number(req.body?.offer_fee ?? req.body?.default_fee ?? 0);
    const origFeeRaw = req.body?.original_fee;
    const origFee =
      origFeeRaw !== undefined && origFeeRaw !== '' && origFeeRaw !== null
        ? Math.max(offerFee, Number(origFeeRaw))
        : offerFee;

    if (Number.isNaN(offerFee) || offerFee < 0 || Number.isNaN(origFee) || origFee < 0) {
      return res.status(400).json({ error: 'Valid non-negative internship fee amounts are required' });
    }

    const rows = await query('SELECT id, name FROM batches WHERE id = ? AND deleted_at IS NULL', [batchId]);
    if (!rows.length) return res.status(404).json({ error: 'Internship not found' });

    await query('UPDATE batches SET original_fee = ?, default_fee = ? WHERE id = ?', [
      origFee.toFixed(2),
      offerFee.toFixed(2),
      batchId,
    ]);
    await logAudit({
      user: req.user,
      action: 'SET_BATCH_DEFAULT_FEE',
      entityType: 'batch',
      entityId: batchId,
      details: { name: rows[0].name, original_fee: origFee, default_fee: offerFee },
      req,
    });
    res.json({
      message:
        origFee > offerFee
          ? `Fee updated for ${rows[0].name}: MRP Rs. ${origFee.toLocaleString('en-IN')} → Offer Rs. ${offerFee.toLocaleString('en-IN')}`
          : `Default fee updated to Rs. ${offerFee.toLocaleString('en-IN')} for ${rows[0].name}`,
    });
  } catch (err) {
    console.error('setBatchDefaultFee error:', err);
    res.status(500).json({ error: 'Failed to update internship default fee' });
  }
}

async function setStudentCustomFee(req, res) {
  try {
    if (!(await hasFeeManageAccess(req.user))) {
      return res.status(403).json({ error: 'You do not have permission to set student fees' });
    }
    const studentId = Number(req.params.studentId);
    const isFree = Boolean(req.body?.is_free);
    const clearPayments = Boolean(req.body?.clear_payments);
    const feeNote = req.body?.fee_note ? String(req.body.fee_note).trim().slice(0, 150) : null;

    const rawPayable = req.body?.custom_fee;
    const rawOriginal = req.body?.custom_original_fee;
    const isReset =
      !isFree &&
      (rawPayable === null || rawPayable === undefined || String(rawPayable).trim() === '') &&
      (rawOriginal === null || rawOriginal === undefined || String(rawOriginal).trim() === '');

    let feeVal = null;
    let origVal = null;

    if (isFree) {
      feeVal = '0.00';
      if (rawOriginal !== null && rawOriginal !== undefined && String(rawOriginal).trim() !== '') {
        origVal = Math.max(0, Number(rawOriginal) || 0).toFixed(2);
      }
    } else if (!isReset) {
      const parsed = Number(rawPayable);
      if (Number.isNaN(parsed) || parsed < 0) {
        return res.status(400).json({ error: 'Valid non-negative student fee is required' });
      }
      feeVal = parsed.toFixed(2);
      if (rawOriginal !== null && rawOriginal !== undefined && String(rawOriginal).trim() !== '') {
        const parsedOrig = Number(rawOriginal);
        if (Number.isNaN(parsedOrig) || parsedOrig < 0) {
          return res.status(400).json({ error: 'Valid non-negative MRP / Original fee is required' });
        }
        origVal = Math.max(parsed, parsedOrig).toFixed(2);
      }
    }

    const rows = await query("SELECT id, name FROM users WHERE id = ? AND role = 'student' AND deleted_at IS NULL", [studentId]);
    if (!rows.length) return res.status(404).json({ error: 'Student not found' });

    await query(
      'UPDATE student_profiles SET custom_original_fee = ?, custom_fee = ?, is_free = ?, fee_note = ? WHERE user_id = ?',
      [origVal, feeVal, isFree ? 1 : 0, isReset ? null : feeNote, studentId]
    );

    if (clearPayments) {
      await query('UPDATE fee_payments SET deleted_at = NOW() WHERE student_id = ? AND deleted_at IS NULL', [
        studentId,
      ]);
    }

    await logAudit({
      user: req.user,
      action: 'SET_STUDENT_CUSTOM_FEE',
      entityType: 'user',
      entityId: studentId,
      details: { studentName: rows[0].name, is_free: isFree, custom_original_fee: origVal, custom_fee: feeVal, clearPayments },
      req,
    });
    res.json({
      message: isFree
        ? `${rows[0].name} marked as Free / Fee Exempt`
        : isReset
        ? `${rows[0].name} reset to Internship default fee`
        : `Fee set to Rs. ${Number(feeVal).toLocaleString('en-IN')} for ${rows[0].name}`,
    });
  } catch (err) {
    console.error('setStudentCustomFee error:', err);
    res.status(500).json({ error: 'Failed to update student fee' });
  }
}

async function bulkSetFees(req, res) {
  try {
    if (!(await hasFeeManageAccess(req.user))) {
      return res.status(403).json({ error: 'You do not have permission to bulk update fees' });
    }
    const {
      student_ids,
      batch_id,
      original_fee,
      offer_fee,
      is_free = false,
      fee_note = null,
      reset_to_default = false,
      skip_free = true,
    } = req.body || {};

    let targetIds = Array.isArray(student_ids) ? student_ids.map(Number).filter(Boolean) : [];
    if (!targetIds.length) {
      const sql = batch_id
        ? `SELECT u.id FROM users u JOIN student_profiles sp ON sp.user_id = u.id
           WHERE u.role = 'student' AND u.deleted_at IS NULL AND (sp.batch_id = ? OR sp.requested_batch_id = ?)`
        : `SELECT u.id FROM users u WHERE u.role = 'student' AND u.deleted_at IS NULL`;
      const rows = await query(sql, batch_id ? [Number(batch_id), Number(batch_id)] : []);
      targetIds = rows.map((r) => r.id);
    }

    if (!targetIds.length) {
      return res.status(400).json({ error: 'No matching students selected' });
    }

    const cleanNote = fee_note ? String(fee_note).trim().slice(0, 150) : null;
    const ph = targetIds.map(() => '?').join(',');
    const freeGuard = skip_free && !is_free && !reset_to_default ? ' AND is_free = 0' : '';

    if (reset_to_default) {
      await query(
        `UPDATE student_profiles SET custom_original_fee = NULL, custom_fee = NULL, is_free = 0, fee_note = NULL WHERE user_id IN (${ph})`,
        targetIds
      );
    } else if (is_free) {
      const origNum =
        original_fee !== undefined && original_fee !== '' && original_fee !== null
          ? Math.max(0, Number(original_fee) || 0).toFixed(2)
          : null;
      await query(
        `UPDATE student_profiles SET custom_original_fee = COALESCE(?, custom_original_fee), custom_fee = 0.00, is_free = 1, fee_note = COALESCE(?, fee_note) WHERE user_id IN (${ph})`,
        [origNum, cleanNote, ...targetIds]
      );
    } else {
      const payableNum = Number(offer_fee);
      if (Number.isNaN(payableNum) || payableNum < 0) {
        return res.status(400).json({ error: 'Valid payable/offer fee amount is required' });
      }
      const origNum =
        original_fee !== undefined && original_fee !== '' && original_fee !== null
          ? Math.max(payableNum, Number(original_fee) || 0)
          : payableNum;
      await query(
        `UPDATE student_profiles
         SET custom_original_fee = ?, custom_fee = ?, is_free = 0, fee_note = COALESCE(?, fee_note)
         WHERE user_id IN (${ph})${freeGuard}`,
        [origNum.toFixed(2), payableNum.toFixed(2), cleanNote, ...targetIds]
      );
    }

    await logAudit({
      user: req.user,
      action: 'BULK_SET_FEES',
      entityType: 'fee',
      details: { count: targetIds.length, batch_id: batch_id || null, original_fee, offer_fee, is_free, reset_to_default },
      req,
    });

    res.json({
      message: is_free
        ? `Marked ${targetIds.length} student(s) as Free / Exempt`
        : reset_to_default
        ? `Reset ${targetIds.length} student(s) to Internship default fee`
        : `Updated fee structure for ${targetIds.length} student(s)`,
    });
  } catch (err) {
    console.error('bulkSetFees error:', err);
    res.status(500).json({ error: 'Failed to bulk update fees' });
  }
}

async function recordPayment(req, res) {
  const conn = await getPool().getConnection();
  try {
    if (!(await hasFeeManageAccess(req.user))) {
      return res.status(403).json({ error: 'You do not have permission to record payments' });
    }
    const studentId = Number(req.params.studentId);
    const amountNum = Number(req.body?.amount);
    const paymentDate = String(req.body?.payment_date || new Date().toISOString().slice(0, 10)).slice(0, 10);
    const paymentMode = req.body?.payment_mode || 'UPI';
    const validModes = ['UPI', 'Cash', 'Bank Transfer', 'Card', 'Cheque', 'Online'];
    if (!validModes.includes(paymentMode)) {
      return res.status(400).json({ error: 'Invalid payment mode' });
    }
    if (Number.isNaN(amountNum) || amountNum <= 0) {
      return res.status(400).json({ error: 'Payment amount must be greater than 0' });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(paymentDate)) {
      return res.status(400).json({ error: 'Valid payment date (YYYY-MM-DD) is required' });
    }

    const [stuRows] = await conn.query(
      `SELECT u.id, u.name, sp.batch_id, sp.requested_batch_id
       FROM users u
       JOIN student_profiles sp ON sp.user_id = u.id
       WHERE u.id = ? AND u.role = 'student' AND u.deleted_at IS NULL`,
      [studentId]
    );
    if (!stuRows.length) return res.status(404).json({ error: 'Student not found' });

    const [existingPays] = await conn.query(
      'SELECT COUNT(*) AS cnt FROM fee_payments WHERE student_id = ? AND deleted_at IS NULL',
      [studentId]
    );
    const stepNo = Number(existingPays[0]?.cnt || 0) + 1;
    const defaultLabel =
      stepNo === 1 ? 'Advance / Token' : stepNo === 2 ? '2nd Installment' : stepNo === 3 ? '3rd Installment' : `Installment #${stepNo}`;
    const installmentLabel = String(req.body?.installment_label || defaultLabel).trim().slice(0, 100);
    const transactionRef = req.body?.transaction_ref ? String(req.body.transaction_ref).trim().slice(0, 150) : null;
    const notes = req.body?.notes ? String(req.body.notes).trim() : null;

    await conn.beginTransaction();
    const [seqRows] = await conn.query('SELECT COALESCE(MAX(serial_seq), 0) AS maxSeq FROM fee_payments FOR UPDATE');
    const nextSeq = Number(seqRows[0]?.maxSeq || 0) + 1;
    const year = paymentDate.slice(0, 4) || new Date().getFullYear();
    const receiptNo = `KE/REC/${year}/${String(nextSeq).padStart(4, '0')}`;

    const batchId = stuRows[0].batch_id || stuRows[0].requested_batch_id || null;
    const [insRes] = await conn.query(
      `INSERT INTO fee_payments (
        student_id, batch_id, receipt_no, serial_seq, installment_label, amount,
        payment_date, payment_mode, transaction_ref, notes, recorded_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        studentId,
        batchId,
        receiptNo,
        nextSeq,
        installmentLabel,
        amountNum.toFixed(2),
        paymentDate,
        paymentMode,
        transactionRef,
        notes,
        req.user.id,
      ]
    );
    await conn.commit();

    await createNotification({
      userId: studentId,
      title: `Fee Receipt Ready (${receiptNo})`,
      message: `Payment of Rs. ${amountNum.toLocaleString('en-IN')} (${installmentLabel}) recorded on ${paymentDate}. View your receipt in Fees & Receipts.`,
      type: 'fees',
    });

    await logAudit({
      user: req.user,
      action: 'FEE_PAYMENT_RECORDED',
      entityType: 'fee_payment',
      entityId: insRes.insertId,
      details: { studentId, receiptNo, amount: amountNum, paymentMode, installmentLabel },
      req,
    });

    res.status(201).json({
      id: insRes.insertId,
      receipt_no: receiptNo,
      message: `Payment recorded! Receipt ${receiptNo}`,
    });
  } catch (err) {
    await conn.rollback().catch(() => {});
    console.error('recordPayment error:', err);
    res.status(500).json({ error: 'Failed to record fee payment' });
  } finally {
    conn.release();
  }
}

async function bulkRecordPayments(req, res) {
  const conn = await getPool().getConnection();
  try {
    if (!(await hasFeeManageAccess(req.user))) {
      return res.status(403).json({ error: 'You do not have permission to bulk record payments' });
    }
    const {
      student_ids,
      batch_id,
      amount = 500,
      payment_date,
      payment_mode = 'UPI',
      installment_label = 'Advance / Token',
      transaction_ref = null,
      notes = null,
      skip_if_has_payments = true,
      skip_if_free = true,
    } = req.body || {};

    const amountNum = Number(amount);
    const payDate = String(payment_date || new Date().toISOString().slice(0, 10)).slice(0, 10);
    const validModes = ['UPI', 'Cash', 'Bank Transfer', 'Card', 'Cheque', 'Online'];
    if (!validModes.includes(payment_mode)) {
      return res.status(400).json({ error: 'Invalid payment mode' });
    }
    if (Number.isNaN(amountNum) || amountNum <= 0) {
      return res.status(400).json({ error: 'Payment amount must be greater than 0' });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(payDate)) {
      return res.status(400).json({ error: 'Valid payment date (YYYY-MM-DD) is required' });
    }

    let targetStudents;
    if (Array.isArray(student_ids) && student_ids.length) {
      const ids = student_ids.map(Number).filter(Boolean);
      const ph = ids.map(() => '?').join(',');
      targetStudents = await conn.query(
        `SELECT u.id, u.name, sp.batch_id, sp.requested_batch_id, sp.is_free,
                (SELECT COUNT(*) FROM fee_payments fp WHERE fp.student_id = u.id AND fp.deleted_at IS NULL) AS pay_count
         FROM users u
         JOIN student_profiles sp ON sp.user_id = u.id
         WHERE u.id IN (${ph}) AND u.role = 'student' AND u.deleted_at IS NULL`,
        ids
      );
    } else if (batch_id) {
      targetStudents = await conn.query(
        `SELECT u.id, u.name, sp.batch_id, sp.requested_batch_id, sp.is_free,
                (SELECT COUNT(*) FROM fee_payments fp WHERE fp.student_id = u.id AND fp.deleted_at IS NULL) AS pay_count
         FROM users u
         JOIN student_profiles sp ON sp.user_id = u.id
         WHERE u.role = 'student' AND u.deleted_at IS NULL AND (sp.batch_id = ? OR sp.requested_batch_id = ?)`,
        [Number(batch_id), Number(batch_id)]
      );
    } else {
      targetStudents = await conn.query(
        `SELECT u.id, u.name, sp.batch_id, sp.requested_batch_id, sp.is_free,
                (SELECT COUNT(*) FROM fee_payments fp WHERE fp.student_id = u.id AND fp.deleted_at IS NULL) AS pay_count
         FROM users u
         JOIN student_profiles sp ON sp.user_id = u.id
         WHERE u.role = 'student' AND u.deleted_at IS NULL`
      );
    }

    const candidates = targetStudents[0] || [];
    const eligible = candidates.filter((s) => {
      if (skip_if_free && Number(s.is_free) === 1) return false;
      if (skip_if_has_payments && Number(s.pay_count) > 0) return false;
      return true;
    });
    const skippedCount = candidates.length - eligible.length;

    if (!eligible.length) {
      return res.status(400).json({
        error: 'No eligible students to record payment for (all selected are either Free or already have payments recorded).',
      });
    }

    const cleanLabel = String(installment_label || 'Advance / Token').trim().slice(0, 100);
    const cleanRef = transaction_ref ? String(transaction_ref).trim().slice(0, 150) : null;
    const cleanNotes = notes ? String(notes).trim() : null;
    const year = payDate.slice(0, 4) || new Date().getFullYear();

    await conn.beginTransaction();
    const [seqRows] = await conn.query('SELECT COALESCE(MAX(serial_seq), 0) AS maxSeq FROM fee_payments FOR UPDATE');
    let nextSeq = Number(seqRows[0]?.maxSeq || 0);

    for (const stu of eligible) {
      nextSeq += 1;
      const receiptNo = `KE/REC/${year}/${String(nextSeq).padStart(4, '0')}`;
      const bId = stu.batch_id || stu.requested_batch_id || null;
      await conn.query(
        `INSERT INTO fee_payments (
          student_id, batch_id, receipt_no, serial_seq, installment_label, amount,
          payment_date, payment_mode, transaction_ref, notes, recorded_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          stu.id,
          bId,
          receiptNo,
          nextSeq,
          cleanLabel,
          amountNum.toFixed(2),
          payDate,
          payment_mode,
          cleanRef,
          cleanNotes,
          req.user.id,
        ]
      );
    }
    await conn.commit();

    await logAudit({
      user: req.user,
      action: 'BULK_FEE_PAYMENTS_RECORDED',
      entityType: 'fee_payment',
      details: { createdCount: eligible.length, skippedCount, amount: amountNum, installment_label: cleanLabel },
      req,
    });

    res.status(201).json({
      createdCount: eligible.length,
      skippedCount,
      message: `Recorded Rs. ${amountNum.toLocaleString('en-IN')} (${cleanLabel}) for ${eligible.length} student(s)${
        skippedCount ? ` (${skippedCount} skipped)` : ''
      }.`,
    });
  } catch (err) {
    await conn.rollback().catch(() => {});
    console.error('bulkRecordPayments error:', err);
    res.status(500).json({ error: 'Failed to bulk record fee payments' });
  } finally {
    conn.release();
  }
}

async function deletePayment(req, res) {
  try {
    if (!(await hasFeeManageAccess(req.user))) {
      return res.status(403).json({ error: 'You do not have permission to delete fee entries' });
    }
    const paymentId = Number(req.params.paymentId);
    const rows = await query('SELECT id, receipt_no, student_id, amount FROM fee_payments WHERE id = ? AND deleted_at IS NULL', [paymentId]);
    if (!rows.length) return res.status(404).json({ error: 'Payment record not found' });

    await query('UPDATE fee_payments SET deleted_at = NOW() WHERE id = ?', [paymentId]);
    await logAudit({
      user: req.user,
      action: 'FEE_PAYMENT_DELETED',
      entityType: 'fee_payment',
      entityId: paymentId,
      details: { receipt_no: rows[0].receipt_no, student_id: rows[0].student_id, amount: rows[0].amount },
      req,
    });
    res.json({ message: `Receipt ${rows[0].receipt_no} removed and balance recalculated` });
  } catch (err) {
    console.error('deletePayment error:', err);
    res.status(500).json({ error: 'Failed to remove payment entry' });
  }
}

async function clearPayments(req, res) {
  try {
    if (!(await hasFeeManageAccess(req.user))) {
      return res.status(403).json({ error: 'You do not have permission to clear payment history' });
    }
    const { student_id, payment_ids, batch_id, all } = req.body || {};

    let result;
    if (student_id) {
      result = await query(
        'UPDATE fee_payments SET deleted_at = NOW() WHERE student_id = ? AND deleted_at IS NULL',
        [Number(student_id)]
      );
    } else if (Array.isArray(payment_ids) && payment_ids.length) {
      const ids = payment_ids.map(Number).filter(Boolean);
      if (!ids.length) return res.status(400).json({ error: 'No valid receipt IDs provided' });
      const ph = ids.map(() => '?').join(',');
      result = await query(
        `UPDATE fee_payments SET deleted_at = NOW() WHERE id IN (${ph}) AND deleted_at IS NULL`,
        ids
      );
    } else if (batch_id) {
      result = await query(
        `UPDATE fee_payments fp
         JOIN student_profiles sp ON sp.user_id = fp.student_id
         SET fp.deleted_at = NOW()
         WHERE fp.deleted_at IS NULL AND COALESCE(fp.batch_id, sp.batch_id, sp.requested_batch_id) = ?`,
        [Number(batch_id)]
      );
    } else if (all === true) {
      result = await query('UPDATE fee_payments SET deleted_at = NOW() WHERE deleted_at IS NULL');
    } else {
      return res.status(400).json({ error: 'Specify student, selected receipts, internship, or all to clear' });
    }

    const clearedCount = Number(result?.affectedRows || 0);
    await logAudit({
      user: req.user,
      action: 'CLEAR_FEE_PAYMENTS',
      entityType: 'fee_payment',
      details: { student_id: student_id || null, payment_ids_count: payment_ids?.length || 0, batch_id: batch_id || null, all: Boolean(all), clearedCount },
      req,
    });

    res.json({
      clearedCount,
      message: clearedCount
        ? `Cleared ${clearedCount} payment receipt(s) and updated balances`
        : 'No active payments found to clear',
    });
  } catch (err) {
    console.error('clearPayments error:', err);
    res.status(500).json({ error: 'Failed to clear payment history' });
  }
}

async function downloadPaymentReceipt(req, res) {
  try {
    const paymentId = Number(req.params.paymentId);
    const pRows = await query(
      `SELECT fp.*, DATE_FORMAT(fp.payment_date, '%Y-%m-%d') AS payment_date
       FROM fee_payments fp
       WHERE fp.id = ? AND fp.deleted_at IS NULL`,
      [paymentId]
    );
    if (!pRows.length) return res.status(404).json({ error: 'Receipt not found' });
    const payment = pRows[0];

    const isOwner = req.user.role === 'student' && Number(req.user.id) === Number(payment.student_id);
    if (!isOwner && !(await hasFeeManageAccess(req.user))) {
      return res.status(403).json({ error: 'Access denied to this receipt' });
    }

    const stuData = await fetchStudentWithFeeData(payment.student_id);
    if (!stuData) return res.status(404).json({ error: 'Student not found' });
    const settingsRows = await query('SELECT * FROM company_settings WHERE id = 1');
    const settings = settingsRows[0] || {};

    const manual = req.query.manual === '1' || req.query.manual === 'true';
    const preview = req.query.preview === '1' || req.query.preview === 'true';

    const buf = await generatePaymentReceiptPDFBuffer({
      student: stuData.student,
      payment,
      feeTotals: stuData.student,
      settings,
      includeStamp: !manual,
      includeSignatures: !manual,
    });

    const filename = `${sanitizeFilename(stuData.student.name)}_${sanitizeFilename(payment.receipt_no)}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `${preview ? 'inline' : 'attachment'}; filename="${filename}"`);
    res.send(buf);
  } catch (err) {
    console.error('downloadPaymentReceipt error:', err);
    res.status(500).json({ error: 'Failed to generate receipt PDF' });
  }
}

async function downloadStudentStatement(req, res) {
  try {
    const studentId = Number(req.params.studentId);
    const isOwner = req.user.role === 'student' && Number(req.user.id) === studentId;
    if (!isOwner && !(await hasFeeManageAccess(req.user))) {
      return res.status(403).json({ error: 'Access denied to this fee statement' });
    }

    const stuData = await fetchStudentWithFeeData(studentId);
    if (!stuData) return res.status(404).json({ error: 'Student not found' });
    const settingsRows = await query('SELECT * FROM company_settings WHERE id = 1');
    const settings = settingsRows[0] || {};

    const manual = req.query.manual === '1' || req.query.manual === 'true';
    const preview = req.query.preview === '1' || req.query.preview === 'true';

    const chronological = [...stuData.payments].reverse();
    const buf = await generateStudentFeeStatementPDFBuffer({
      student: stuData.student,
      payments: chronological,
      feeTotals: stuData.student,
      settings,
      includeStamp: !manual,
      includeSignatures: !manual,
    });

    const filename = `${sanitizeFilename(stuData.student.name)}_Fee_Statement.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `${preview ? 'inline' : 'attachment'}; filename="${filename}"`);
    res.send(buf);
  } catch (err) {
    console.error('downloadStudentStatement error:', err);
    res.status(500).json({ error: 'Failed to generate fee statement PDF' });
  }
}

module.exports = {
  getFeeSummary,
  getMyFees,
  setBatchDefaultFee,
  setStudentCustomFee,
  bulkSetFees,
  recordPayment,
  bulkRecordPayments,
  deletePayment,
  clearPayments,
  downloadPaymentReceipt,
  downloadStudentStatement,
};

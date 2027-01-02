const { query } = require('../config/db');
const { logAudit, createNotification } = require('../utils/audit');
const { teacherBatchClause, syncUserBirthday } = require('../utils/helpers');

function computeNextBirthdayStats(dobStr, todayStr) {
  if (!dobStr || !/^\d{4}-\d{2}-\d{2}$/.test(dobStr)) {
    return {
      has_dob: false,
      birth_year: null,
      birth_month: null,
      birth_day: null,
      days_until: null,
      turning_age: null,
      is_today: false,
      is_upcoming_7: false,
      is_this_month: false,
    };
  }

  const [by, bm, bd] = dobStr.split('-').map(Number);
  const [ty, tm, td] = todayStr.split('-').map(Number);
  const todayUtc = Date.UTC(ty, tm - 1, td);

  const safeDay = (year, month, day) => {
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    return Math.min(day, lastDay);
  };

  let targetYear = ty;
  let bdayUtc = Date.UTC(targetYear, bm - 1, safeDay(targetYear, bm, bd));
  if (bdayUtc < todayUtc) {
    targetYear += 1;
    bdayUtc = Date.UTC(targetYear, bm - 1, safeDay(targetYear, bm, bd));
  }

  const daysUntil = Math.round((bdayUtc - todayUtc) / 86400000);
  const turningAge = Math.max(0, targetYear - by);

  return {
    has_dob: true,
    birth_year: by,
    birth_month: bm,
    birth_day: bd,
    days_until: daysUntil,
    turning_age: turningAge,
    is_today: daysUntil === 0,
    is_upcoming_7: daysUntil >= 0 && daysUntil <= 7,
    is_this_month: bm === tm,
  };
}

function buildDefaultBirthdayMessage({ name, batch_name, domain_name }, companyName) {
  const trackText =
    domain_name && domain_name !== 'N/A'
      ? `${domain_name}${batch_name && batch_name !== 'Unassigned' ? ` (${batch_name})` : ''}`
      : batch_name && batch_name !== 'Unassigned'
      ? batch_name
      : 'Internship & OJT Program';

  return [
    `*Warm Birthday Wishes from ${companyName}!*`,
    '',
    `Dear *${name}*,`,
    '',
    `On behalf of the entire team at *${companyName}*, we wish you a very *Happy Birthday*!`,
    '',
    `May this special day mark the beginning of a year filled with good health, continuous learning, innovation, and remarkable success in your *${trackText}* journey. We truly appreciate your dedication and wish you a bright career ahead!`,
    '',
    'Have a wonderful celebration!',
    '',
    'Warm regards,',
    `*Team ${companyName}*`,
    'Pune & Ahilyanagar | www.kairoedge.com',
  ].join('\n');
}

async function listBirthdays(req, res) {
  try {
    const { batch_id, month, filter = 'all', search } = req.query;
    const isTeacher = req.user.role === 'teacher';
    const teacherParams = isTeacher ? [req.user.id, req.user.id] : [];

    const [[dateRow], settingsRows, batchRows] = await Promise.all([
      query("SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS today_str, YEAR(CURDATE()) AS cur_year"),
      query('SELECT company_name FROM company_settings WHERE id = 1'),
      query(
        `SELECT b.id, b.name, b.type
         FROM batches b
         WHERE b.deleted_at IS NULL${isTeacher ? ` AND ${teacherBatchClause('b')}` : ''}
         ORDER BY b.created_at DESC`,
        teacherParams
      ),
    ]);

    const todayStr = dateRow?.today_str || new Date().toISOString().slice(0, 10);
    const curYear = Number(dateRow?.cur_year || todayStr.slice(0, 4));
    const companyName = settingsRows[0]?.company_name || 'KairoEdge Technologies Private Limited';

    let sql = `
      SELECT u.id, u.name, u.email, COALESCE(NULLIF(TRIM(bdy.whatsapp_mobile), ''), u.mobile) AS mobile,
             u.role, u.status, u.avatar_url,
             COALESCE(DATE_FORMAT(bdy.dob, '%Y-%m-%d'), DATE_FORMAT(u.dob, '%Y-%m-%d')) AS dob,
             sp.college, sp.course, sp.year, sp.batch_id, sp.domain_id,
             COALESCE(b.name, rb.name, 'Unassigned') AS batch_name,
             COALESCE(d.name, pd.name, 'N/A') AS domain_name,
             bw_wa.wished_at AS whatsapp_wished_at,
             bw_wa.message_text AS whatsapp_message,
             w1.name AS whatsapp_wished_by_name,
             bw_pt.wished_at AS portal_wished_at,
             w2.name AS portal_wished_by_name
      FROM users u
      JOIN student_profiles sp ON sp.user_id = u.id
      LEFT JOIN birthdays bdy ON bdy.student_id = u.id
      LEFT JOIN batches b ON b.id = sp.batch_id
      LEFT JOIN batches rb ON rb.id = sp.requested_batch_id
      LEFT JOIN domains d ON d.id = sp.domain_id
      LEFT JOIN domains pd ON pd.id = sp.preferred_domain_id
      LEFT JOIN birthday_wishes bw_wa ON bw_wa.student_id = u.id AND bw_wa.wish_year = ? AND bw_wa.channel = 'whatsapp'
      LEFT JOIN users w1 ON w1.id = bw_wa.wished_by
      LEFT JOIN birthday_wishes bw_pt ON bw_pt.student_id = u.id AND bw_pt.wish_year = ? AND bw_pt.channel = 'portal'
      LEFT JOIN users w2 ON w2.id = bw_pt.wished_by
      WHERE u.role = 'student' AND u.deleted_at IS NULL AND u.status IN ('approved','active','completed')
    `;
    const params = [curYear, curYear];

    if (isTeacher) {
      sql += ` AND b.id IS NOT NULL AND ${teacherBatchClause('b')}`;
      params.push(req.user.id, req.user.id);
    }
    if (batch_id) {
      sql += ' AND sp.batch_id = ?';
      params.push(Number(batch_id));
    }

    const rawRows = await query(sql, params);

    const enriched = rawRows.map((r) => {
      const stats = computeNextBirthdayStats(r.dob, todayStr);
      return {
        ...r,
        ...stats,
        wished_whatsapp: Boolean(r.whatsapp_wished_at),
        wished_portal: Boolean(r.portal_wished_at),
        default_message: buildDefaultBirthdayMessage(r, companyName),
      };
    });

    // Global summary before view-specific filters
    const summary = {
      totalStudents: enriched.length,
      dobAddedCount: enriched.filter((x) => x.has_dob).length,
      dobMissingCount: enriched.filter((x) => !x.has_dob).length,
      todayCount: enriched.filter((x) => x.is_today).length,
      upcoming7Count: enriched.filter((x) => x.has_dob && x.days_until > 0 && x.days_until <= 7).length,
      thisMonthCount: enriched.filter((x) => x.is_this_month).length,
      wishedTodayCount: enriched.filter((x) => x.is_today && (x.wished_whatsapp || x.wished_portal)).length,
    };

    const todayBirthdays = enriched
      .filter((x) => x.is_today)
      .sort((a, b) => a.name.localeCompare(b.name));

    let filtered = enriched;
    if (filter === 'with_dob') filtered = filtered.filter((x) => x.has_dob);
    else if (filter === 'today') filtered = filtered.filter((x) => x.is_today);
    else if (filter === 'upcoming') filtered = filtered.filter((x) => x.is_upcoming_7);
    else if (filter === 'this_month') filtered = filtered.filter((x) => x.is_this_month);
    else if (filter === 'missing_dob') filtered = filtered.filter((x) => !x.has_dob);

    if (month) {
      const mNum = Number(month);
      filtered = filtered.filter((x) => x.birth_month === mNum);
    }

    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      const digits = q.replace(/\D/g, '');
      filtered = filtered.filter((x) => {
        const hay = [x.name, x.mobile, x.email, x.college, x.batch_name, x.domain_name]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return hay.includes(q) || (digits && String(x.mobile || '').includes(digits));
      });
    }

    filtered.sort((a, b) => {
      if (a.has_dob && !b.has_dob) return -1;
      if (!a.has_dob && b.has_dob) return 1;
      if (a.has_dob && b.has_dob && a.days_until !== b.days_until) {
        return a.days_until - b.days_until;
      }
      return a.name.localeCompare(b.name);
    });

    res.json({
      todayStr,
      curYear,
      companyName,
      summary,
      batches: batchRows,
      todayBirthdays,
      records: filtered,
    });
  } catch (err) {
    console.error('listBirthdays error:', err);
    res.status(500).json({ error: 'Failed to load birthday directory' });
  }
}

async function sendBirthdayWish(req, res) {
  try {
    const studentId = Number(req.params.studentId);
    const channel = req.body?.channel === 'portal' ? 'portal' : 'whatsapp';
    const customMsg = String(req.body?.message_text || '').trim().slice(0, 2000);

    const rows = await query(
      `SELECT u.id, u.name, u.mobile, DATE_FORMAT(u.dob, '%Y-%m-%d') AS dob,
              sp.batch_id, b.name AS batch_name, COALESCE(d.name, 'N/A') AS domain_name
       FROM users u
       JOIN student_profiles sp ON sp.user_id = u.id
       LEFT JOIN batches b ON b.id = sp.batch_id
       LEFT JOIN domains d ON d.id = sp.domain_id
       WHERE u.id = ? AND u.role = 'student' AND u.deleted_at IS NULL`,
      [studentId]
    );
    if (!rows.length) return res.status(404).json({ error: 'Student not found' });
    const st = rows[0];

    if (req.user.role === 'teacher') {
      const own = await query(
        `SELECT id FROM batches b WHERE id = ? AND ${teacherBatchClause('b')}`,
        [st.batch_id || -1, req.user.id, req.user.id]
      );
      if (!own.length) {
        return res.status(403).json({ error: 'Student does not belong to your assigned internships' });
      }
    }

    const [[dateRow], settingsRows] = await Promise.all([
      query('SELECT YEAR(CURDATE()) AS cur_year'),
      query('SELECT company_name FROM company_settings WHERE id = 1'),
    ]);
    const wishYear = Number(dateRow?.cur_year || new Date().getFullYear());
    const companyName = settingsRows[0]?.company_name || 'KairoEdge Technologies Private Limited';
    const finalMsg = customMsg || buildDefaultBirthdayMessage(st, companyName);

    await query(
      `INSERT INTO birthday_wishes (student_id, wish_year, channel, message_text, wished_by, wished_at)
       VALUES (?, ?, ?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE message_text = VALUES(message_text), wished_by = VALUES(wished_by), wished_at = NOW()`,
      [studentId, wishYear, channel, finalMsg, req.user.id]
    );

    if (channel === 'portal') {
      await createNotification({
        userId: studentId,
        title: `Happy Birthday, ${st.name}!`,
        message: `Warm Birthday Wishes from ${req.user.name} & Team ${companyName}! Wishing you great health and success ahead.`,
        type: 'announcement',
      });
    }

    await logAudit({
      user: req.user,
      action: 'BIRTHDAY_WISH_SENT',
      entityType: 'user',
      entityId: studentId,
      details: { channel, wishYear, studentName: st.name },
      req,
    });

    res.json({
      message: channel === 'whatsapp' ? `WhatsApp birthday wish logged for ${st.name}` : `Birthday notification sent to ${st.name}!`,
      wish_year: wishYear,
      channel,
      message_text: finalMsg,
    });
  } catch (err) {
    console.error('sendBirthdayWish error:', err);
    res.status(500).json({ error: 'Failed to record birthday wish' });
  }
}

async function upsertStudentBirthday(req, res) {
  try {
    const studentId = Number(req.params.studentId);
    const { dob } = req.body || {};
    const cleanDob =
      dob === undefined || dob === null || String(dob).trim() === ''
        ? null
        : /^\d{4}-\d{2}-\d{2}$/.test(String(dob).trim())
        ? String(dob).trim()
        : null;
    if (dob && !cleanDob) {
      return res.status(400).json({ error: 'Invalid Date of Birth format (expected YYYY-MM-DD)' });
    }

    const rows = await query(
      `SELECT u.id, u.name, u.mobile, sp.batch_id
       FROM users u
       JOIN student_profiles sp ON sp.user_id = u.id
       WHERE u.id = ? AND u.role = 'student' AND u.deleted_at IS NULL`,
      [studentId]
    );
    if (!rows.length) return res.status(404).json({ error: 'Student not found' });

    if (req.user.role === 'teacher') {
      const own = await query(
        `SELECT id FROM batches b WHERE id = ? AND ${teacherBatchClause('b')}`,
        [rows[0].batch_id || -1, req.user.id, req.user.id]
      );
      if (!own.length) {
        return res.status(403).json({ error: 'Student does not belong to your assigned internships' });
      }
    }

    await query('UPDATE users SET dob = ? WHERE id = ?', [cleanDob, studentId]);
    await syncUserBirthday(query, {
      studentId,
      dob: cleanDob,
      whatsappMobile: rows[0].mobile,
      updatedBy: req.user.id,
    });

    await logAudit({
      user: req.user,
      action: 'BIRTHDAY_UPDATED',
      entityType: 'user',
      entityId: studentId,
      details: { dob: cleanDob, studentName: rows[0].name },
      req,
    });

    res.json({ message: `Birth date saved for ${rows[0].name}`, dob: cleanDob });
  } catch (err) {
    console.error('upsertStudentBirthday error:', err);
    res.status(500).json({ error: 'Failed to update birth date' });
  }
}

module.exports = {
  listBirthdays,
  upsertStudentBirthday,
  sendBirthdayWish,
};

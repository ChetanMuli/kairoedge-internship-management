const bcrypt = require('bcryptjs');
const { initSchema } = require('./schema');
const { getPool } = require('./db');
const { DEFAULT_TEACHER_PERMISSIONS } = require('../utils/helpers');
const { DEFAULT_COLLEGES } = require('./collegesSeed');

const DEFAULT_DOMAINS = [
  ['Full Stack Development', 'End-to-end web engineering with modern frontend, backend, and SQL/NoSQL databases'],
  ['Frontend (React / Angular)', 'Component-driven UI engineering, state management, and responsive design'],
  ['Backend (Java / Node / Python)', 'REST/GraphQL APIs, authentication, databases, and scalable microservices'],
  ['Cloud Computing (AWS / Azure)', 'Cloud infrastructure, IAM, serverless, networking, and managed deployments'],
  ['DevOps', 'CI/CD pipelines, Docker, Kubernetes, monitoring, and infrastructure automation'],
  ['Data Science / Analytics', 'Data cleaning, visualization, statistical modeling, and BI dashboards'],
  ['AI / Machine Learning', 'Supervised/unsupervised ML, NLP, LLM workflows, and model deployment'],
  ['Cyber Security', 'Application security, vulnerability assessment, IAM, and compliance audits'],
  ['UI/UX Design', 'User research, wireframing, Figma design systems, and clickable prototypes'],
  ['Mobile App Development', 'Cross-platform Android/iOS engineering with React Native or Flutter'],
  ['Software Testing / QA', 'Manual and automated testing, API testing, and CI quality gates'],
  ['Digital Marketing / HR', 'Growth campaigns, SEO/SEM analytics, talent operations, and coordination'],
];

const DEFAULT_TEMPLATES = [
  {
    type: 'offer',
    subject: 'Internship Offer Letter — {domain} ({ref_no})',
    body_html: `Dear {name},

Following our evaluation and selection process, we are pleased to extend an official offer to join {company_name} as an Intern in the {domain} track under our {internship_type} program, commencing on {start_date}.

During your {duration} internship tenure, you will collaborate with our engineering mentors on structured project modules, technical deliverables, daily attendance sessions, and team reviews.

Please sign in to the KairoEdge IMS portal to confirm your onboarding and access your assigned tasks. We look forward to welcoming you to {company_name}.`,
  },
  {
    type: 'joining',
    subject: 'Internship Joining Letter — {domain} ({ref_no})',
    body_html: `Dear {name},

Further to our Offer Letter and your acceptance thereof, we are pleased to formally confirm that you have officially joined {company_name} as an Intern in the {domain} track under our {internship_type} ({duration}) program, effective from {start_date}.

During your engagement with our engineering division, you are expected to maintain regular attendance and sprint deliverable schedules via the KairoEdge IMS Portal, and adhere to corporate confidentiality, intellectual property, and professional conduct standards.

This official joining letter may be submitted to your academic institution and Training & Placement (T&P) Cell for official OJT/internship verification records. We wish you a rewarding and impactful learning experience with us.`,
  },
  {
    type: 'completion',
    subject: 'Official Certificate of Internship Completion — {domain} ({ref_no})',
    body_html: `This is to formally certify that {name}, a bonafide student of {college} ({course}), has successfully completed the {duration} {internship_type} program in the {domain} domain at {company_name}, having commenced on {start_date}.

Throughout this corporate engagement, {name} collaborated closely with our engineering leadership and assigned mentors across production-grade project modules, technical architecture reviews, structured sprint deliverables, and daily attendance evaluations—consistently demonstrating strong technical acumen, problem-solving ownership, and exemplary professional discipline.

We appreciate {name}'s dedicated contribution during their tenure with {company_name} and extend our sincere best wishes for continued success in their academic and software engineering career.`,
  },
];

async function seedDatabase() {
  await initSchema();
  const pool = getPool();

  // Backfill multi-domain & multi-teacher bridge tables from existing batches cleanly
  await pool.query(
    'INSERT IGNORE INTO batch_domains (batch_id, domain_id) SELECT id, domain_id FROM batches WHERE domain_id IS NOT NULL'
  );
  await pool.query(
    'INSERT IGNORE INTO batch_teachers (batch_id, teacher_id) SELECT id, teacher_id FROM batches WHERE teacher_id IS NOT NULL'
  );
  await pool.query(
    `INSERT IGNORE INTO birthdays (student_id, dob, birth_month, birth_day, whatsapp_mobile)
     SELECT id, dob, MONTH(dob), DAY(dob), mobile
     FROM users
     WHERE dob IS NOT NULL AND deleted_at IS NULL`
  );

  // Backfill Pune & Ahilyanagar Colleges directory if empty
  const [[{ clgCount }]] = await pool.query('SELECT COUNT(*) AS clgCount FROM colleges');
  if (clgCount === 0) {
    for (const clg of DEFAULT_COLLEGES) {
      await pool.query(
        'INSERT IGNORE INTO colleges (name, city, active) VALUES (?, ?, 1)',
        [clg.name, clg.city]
      );
    }
  }

  const [[{ userCount }]] = await pool.query('SELECT COUNT(*) AS userCount FROM users');
  if (userCount > 0) {
    // Ensure upgraded columns have sensible defaults on existing DBs
    await pool.query(
      `UPDATE batches SET duration_label = CONCAT(duration_months, ' Months') WHERE duration_label IS NULL OR duration_label = ''`
    );
    await pool.query(
      `UPDATE student_profiles SET duration_label = CONCAT(duration_months, ' Months') WHERE duration_label IS NULL OR duration_label = ''`
    );
    await pool.query(
      `UPDATE users SET permissions = ? WHERE role = 'teacher' AND permissions IS NULL`,
      [JSON.stringify(DEFAULT_TEACHER_PERMISSIONS)]
    );
    await pool.query(
      `UPDATE users SET designation = 'Director & Super Admin', department = 'Executive Engineering' WHERE role = 'super_admin' AND designation IS NULL`
    );
    await pool.query(
      `UPDATE users SET designation = 'Internship Program Manager', department = 'Operations & HR' WHERE role = 'admin' AND designation IS NULL`
    );
    await pool.query(
      `UPDATE users SET designation = 'Senior Technical Mentor', department = 'Engineering & Training' WHERE role = 'teacher' AND designation IS NULL`
    );
    await pool.query(
      `UPDATE company_settings
       SET letterhead_path = COALESCE(NULLIF(letterhead_path, ''), '/uploads/company/kairoedge-letterhead.jpg'),
           signature_path = COALESCE(NULLIF(signature_path, ''), '/uploads/company/director1-signature.png'),
           signature2_path = COALESCE(NULLIF(signature2_path, ''), '/uploads/company/director2-signature.png'),
           stamp_path = COALESCE(NULLIF(stamp_path, ''), '/uploads/company/kairoedge-stamp.png'),
           address = 'Swami Samarth Society, F-14, Sai Chowk, Pashan Sus-road, Pune 411021 | Branch: Ahilyanagar, MH',
           email = 'info@kairoedge.com',
           phone = '+91 7083642355',
           signatory_name = IF(signatory_name IS NULL OR signatory_name = '' OR signatory_name = 'Rajesh Deshmukh', 'Chetan Muli', signatory_name),
           signatory_designation = IF(signatory_designation IS NULL OR signatory_designation = '' OR signatory_designation LIKE '%Engineering & Internship Programs%', 'Director & CEO', signatory_designation),
           signatory2_name = IF(signatory2_name IS NULL OR signatory2_name = '', 'Tejas Walunjkar', signatory2_name),
           signatory2_designation = IF(signatory2_designation IS NULL OR signatory2_designation = '', 'Director & CTO', signatory2_designation),
           default_attendance_window_mins = 10
       WHERE id = 1`
    );
    for (const tpl of DEFAULT_TEMPLATES) {
      await pool.query(
        `UPDATE letter_templates
         SET subject = ?, body_html = ?
         WHERE type = ? AND (body_html LIKE '%Assigned Batch%' OR body_html LIKE '%Expected Completion%' OR body_html LIKE '%Batch Code%' OR body_html LIKE '%to {end_date}%' OR body_html LIKE '%selection review%' OR body_html LIKE '%proudly certify%' OR body_html LIKE '%onboarding formalities%' OR body_html LIKE '%corporate engagement%' OR body_html LIKE '%joining confirmation%')`,
        [tpl.subject, tpl.body_html, tpl.type]
      );
    }
    const [[{ sqCount }]] = await pool.query('SELECT COUNT(*) AS sqCount FROM support_queries');
    if (sqCount === 0) {
      const [rohanRows] = await pool.query("SELECT id FROM users WHERE email = 'rohan.intern@kairoedge.com'");
      if (rohanRows.length) {
        await pool.query(
          `INSERT INTO support_queries (user_id, subject, category, priority, message, status)
           VALUES (?, 'Need clarification on Sprint 2 Demo schedule', 'Tasks', 'Medium', 'Hi Admin, could you confirm whether the Sprint 2 Demo is scheduled for Friday afternoon?', 'Open')`,
          [rohanRows[0].id]
        );
      }
    }
    return { seeded: false, message: 'Database schema & defaults verified' };
  }

  // 1. Seed Domains
  for (const [name, description] of DEFAULT_DOMAINS) {
    await pool.query(
      'INSERT IGNORE INTO domains (name, description, active) VALUES (?, ?, 1)',
      [name, description]
    );
  }
  const [domainRows] = await pool.query('SELECT id, name FROM domains');
  const domainMap = Object.fromEntries(domainRows.map((d) => [d.name, d.id]));

  // 2. Seed Company Settings with official KairoEdge Letterhead, Stamp & Dual Signatures
  await pool.query(
    `INSERT INTO company_settings (
      id, company_name, tagline, address, email, phone, website,
      logo_path, letterhead_path, signature_path, signature2_path, stamp_path,
      signatory_name, signatory_designation,
      signatory2_name, signatory2_designation,
      min_attendance_percent, default_attendance_window_mins, ref_format, qr_verification_enabled
    ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 75, 10, '{PREFIX}/{YEAR}/{SEQ}', 1)`,
    [
      'KairoEdge Technologies Private Limited',
      'Your Business, Our Technology',
      'Swami Samarth Society, F-14, Sai Chowk, Pashan Sus-road, Pune 411021 | Branch: Ahilyanagar, MH',
      'info@kairoedge.com',
      '+91 7083642355',
      'https://kairoedge.com',
      '/uploads/company/kairoedge-logo-wide.jpg',
      '/uploads/company/kairoedge-letterhead.jpg',
      '/uploads/company/director1-signature.png',
      '/uploads/company/director2-signature.png',
      '/uploads/company/kairoedge-stamp.png',
      'Chetan Muli',
      'Director & CEO',
      'Tejas Walunjkar',
      'Director & CTO',
    ]
  );

  // 3. Seed Letter Templates
  for (const tpl of DEFAULT_TEMPLATES) {
    await pool.query(
      'INSERT INTO letter_templates (type, subject, body_html) VALUES (?, ?, ?)',
      [tpl.type, tpl.subject, tpl.body_html]
    );
  }

  // 4. Seed Users (Super Admin, Admin, Teachers, Students)
  const adminHash = await bcrypt.hash('Admin@1234', 10);
  const teacherHash = await bcrypt.hash('Teacher@1234', 10);
  const studentHash = await bcrypt.hash('Student@1234', 10);

  const [superRes] = await pool.query(
    `INSERT INTO users (role, name, email, mobile, password_hash, status, designation, department, bio)
     VALUES ('super_admin', 'Vikram Kulkarni', 'superadmin@kairoedge.com', '9822001001', ?, 'active', 'Director & Super Admin', 'Executive Engineering', 'Overseeing engineering delivery and internship governance at KairoEdge Technologies.')`,
    [adminHash]
  );
  const superAdminId = superRes.insertId;

  const [adminRes] = await pool.query(
    `INSERT INTO users (role, name, email, mobile, password_hash, status, designation, department, bio)
     VALUES ('admin', 'Meera Joshi', 'admin@kairoedge.com', '9822001002', ?, 'active', 'Internship Program Manager', 'Operations & HR', 'Managing intern onboarding, batch allocation, certifications, and academic coordination.')`,
    [adminHash]
  );
  const adminId = adminRes.insertId;

  const permsJson = JSON.stringify(DEFAULT_TEACHER_PERMISSIONS);
  const [t1Res] = await pool.query(
    `INSERT INTO users (role, name, email, mobile, password_hash, status, designation, department, permissions)
     VALUES ('teacher', 'Aarav Patil', 'aarav.mentor@kairoedge.com', '9822002001', ?, 'active', 'Senior Full Stack Mentor', 'Web Engineering', ?)`,
    [teacherHash, permsJson]
  );
  const teacher1Id = t1Res.insertId;

  const [t2Res] = await pool.query(
    `INSERT INTO users (role, name, email, mobile, password_hash, status, designation, department, permissions)
     VALUES ('teacher', 'Priya Sharma', 'priya.mentor@kairoedge.com', '9822002002', ?, 'active', 'Cloud & AI Lead Mentor', 'Cloud & AI', ?)`,
    [teacherHash, permsJson]
  );
  const teacher2Id = t2Res.insertId;

  // 5. Seed Batches (including open registrations with diverse durations: 120 Hours, 45 Days, 3 Months, 6 Months)
  const [b1Res] = await pool.query(
    `INSERT INTO batches (name, domain_id, type, duration_months, duration_label, start_date, end_date, teacher_id, registration_open, description, status)
     VALUES ('FSD-2026-W1', ?, 'OJT', 6, '6 Months', '2026-10-01', '2027-03-31', ?, 1, 'Full Stack React + Node + MySQL OJT Cohort', 'active')`,
    [domainMap['Full Stack Development'], teacher1Id]
  );
  const batch1Id = b1Res.insertId;

  const [b2Res] = await pool.query(
    `INSERT INTO batches (name, domain_id, type, duration_months, duration_label, start_date, end_date, teacher_id, registration_open, description, status)
     VALUES ('CLOUD-2026-B2', ?, 'College Internship', 3, '3 Months', '2026-09-01', '2026-11-30', ?, 0, 'AWS & Cloud Architecture College Cohort', 'completed')`,
    [domainMap['Cloud Computing (AWS / Azure)'], teacher2Id]
  );
  const batch2Id = b2Res.insertId;

  const [b3Res] = await pool.query(
    `INSERT INTO batches (name, domain_id, type, duration_months, duration_label, start_date, end_date, teacher_id, registration_open, description, status)
     VALUES ('AIML-2026-W2', ?, 'OJT', 6, '6 Months', '2026-12-01', '2027-05-31', ?, 1, 'Applied AI & Machine Learning OJT Batch', 'active')`,
    [domainMap['AI / Machine Learning'], teacher2Id]
  );
  const batch3Id = b3Res.insertId;

  await pool.query(
    `INSERT INTO batches (name, domain_id, type, duration_months, duration_label, start_date, end_date, teacher_id, registration_open, description, status)
     VALUES ('UIUX-2026-45D', ?, 'College Internship', 2, '45 Days', '2026-12-20', '2027-02-02', ?, 1, '45 Days Intensive UI/UX & Figma Bootcamp', 'upcoming')`,
    [domainMap['UI/UX Design'], teacher1Id]
  );

  await pool.query(
    `INSERT INTO batches (name, domain_id, type, duration_months, duration_label, start_date, end_date, teacher_id, registration_open, description, status)
     VALUES ('DEVOPS-2026-120H', ?, 'College Internship', 1, '120 Hours', '2026-12-22', '2027-01-11', ?, 1, '120 Hours Practical CI/CD & Docker Track', 'upcoming')`,
    [domainMap['DevOps'], teacher2Id]
  );

  // 6. Seed Students + Profiles
  const sampleStudents = [
    {
      name: 'Rohan Deshpande',
      email: 'rohan.intern@kairoedge.com',
      mobile: '9876543210',
      status: 'active',
      college: 'COEP Technological University, Pune',
      course: 'B.Tech',
      year: 'Final Year',
      type: 'OJT',
      duration: 6,
      domain: 'Full Stack Development',
      batchId: batch1Id,
      start: '2026-10-01',
      end: '2027-03-31',
    },
    {
      name: 'Sneha Gokhale',
      email: 'sneha.intern@kairoedge.com',
      mobile: '9876543211',
      status: 'active',
      college: 'PICT Pune',
      course: 'B.E',
      year: 'Final Year',
      type: 'OJT',
      duration: 6,
      domain: 'Full Stack Development',
      batchId: batch1Id,
      start: '2026-10-01',
      end: '2027-03-31',
    },
    {
      name: 'Aditya Shinde',
      email: 'aditya.intern@kairoedge.com',
      mobile: '9876543212',
      status: 'active',
      college: 'MIT World Peace University, Pune',
      course: 'MCA',
      year: 'Final Year',
      type: 'OJT',
      duration: 6,
      domain: 'Full Stack Development',
      batchId: batch1Id,
      start: '2026-10-01',
      end: '2027-03-31',
    },
    {
      name: 'Vikram Pawar',
      email: 'vikram.intern@kairoedge.com',
      mobile: '9876543213',
      status: 'completed',
      college: 'VIT Pune',
      course: 'B.Tech',
      year: 'Passed out',
      type: 'College Internship',
      duration: 3,
      domain: 'Cloud Computing (AWS / Azure)',
      batchId: batch2Id,
      start: '2026-09-01',
      end: '2026-11-30',
    },
    {
      name: 'Ananya Kulkarni',
      email: 'ananya.intern@kairoedge.com',
      mobile: '9876543214',
      status: 'approved',
      college: 'PCCOE Pune',
      course: 'B.E',
      year: 'Final Year',
      type: 'OJT',
      duration: 6,
      domain: 'AI / Machine Learning',
      batchId: batch3Id,
      start: '2026-12-01',
      end: '2027-05-31',
    },
    {
      name: 'Kabir Shaikh',
      email: 'kabir.intern@kairoedge.com',
      mobile: '9876543215',
      status: 'pending',
      college: 'Ahmednagar College, Ahilyanagar',
      course: 'BCA',
      year: 'TY',
      type: 'College Internship',
      duration: 3,
      domain: 'UI/UX Design',
      batchId: null,
      start: null,
      end: null,
    },
    {
      name: 'Neha More',
      email: 'neha.intern@kairoedge.com',
      mobile: '9876543216',
      status: 'pending',
      college: 'Sinhgad College of Engineering, Pune',
      course: 'B.E',
      year: 'Final Year',
      type: 'OJT',
      duration: 6,
      domain: 'DevOps',
      batchId: null,
      start: null,
      end: null,
    },
  ];

  const studentIds = {};
  for (const s of sampleStudents) {
    const [uRes] = await pool.query(
      `INSERT INTO users (role, name, email, mobile, password_hash, status)
       VALUES ('student', ?, ?, ?, ?, ?)`,
      [s.name, s.email, s.mobile, studentHash, s.status]
    );
    const uid = uRes.insertId;
    studentIds[s.email] = uid;
    const domId = domainMap[s.domain];
    await pool.query(
      `INSERT INTO student_profiles (
        user_id, college, course, year, internship_type, duration_months,
        preferred_domain_id, domain_id, batch_id, start_date, end_date
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        uid,
        s.college,
        s.course,
        s.year,
        s.type,
        s.duration,
        domId,
        s.batchId ? domId : null,
        s.batchId,
        s.start,
        s.end,
      ]
    );
  }

  const rohanId = studentIds['rohan.intern@kairoedge.com'];
  const snehaId = studentIds['sneha.intern@kairoedge.com'];
  const adityaId = studentIds['aditya.intern@kairoedge.com'];
  const vikramId = studentIds['vikram.intern@kairoedge.com'];
  const ananyaId = studentIds['ananya.intern@kairoedge.com'];

  // 7. Seed Tasks & Submissions
  const [task1Res] = await pool.query(
    `INSERT INTO tasks (batch_id, domain_id, created_by, title, description, deadline, max_marks)
     VALUES (?, ?, ?, 'REST API Architecture & JWT Auth Module',
     'Design and build an Express.js REST API with bcrypt password hashing, JWT role guards, and MySQL connection pooling.',
     DATE_ADD(NOW(), INTERVAL 5 DAY), 100)`,
    [batch1Id, domainMap['Full Stack Development'], teacher1Id]
  );
  const [task2Res] = await pool.query(
    `INSERT INTO tasks (batch_id, domain_id, created_by, title, description, deadline, max_marks)
     VALUES (?, ?, ?, 'React Dashboard UI & Analytics Charts',
     'Create a responsive React + Tailwind CSS dashboard featuring KPI tiles, Recharts visualizations, and clean data tables.',
     DATE_ADD(NOW(), INTERVAL 10 DAY), 100)`,
    [batch1Id, domainMap['Full Stack Development'], teacher1Id]
  );
  const [task3Res] = await pool.query(
    `INSERT INTO tasks (batch_id, domain_id, created_by, title, description, deadline, max_marks)
     VALUES (?, ?, ?, 'AWS VPC & EC2 Auto-Scaling Lab',
     'Configure a secure multi-AZ VPC with public/private subnets, ALB, and automated deployment script.',
     DATE_SUB(NOW(), INTERVAL 10 DAY), 100)`,
    [batch2Id, domainMap['Cloud Computing (AWS / Azure)'], teacher2Id]
  );

  await pool.query(
    `INSERT INTO task_submissions (task_id, student_id, submission_link, notes, status, marks, remark, reviewed_by, reviewed_at)
     VALUES (?, ?, 'https://github.com/rohan-dev/kairoedge-auth-api', 'Completed JWT middleware and role guards with Postman tests.', 'Reviewed', 92, 'Clean architecture and thorough validation.', ?, NOW())`,
    [task1Res.insertId, rohanId, teacher1Id]
  );
  await pool.query(
    `INSERT INTO task_submissions (task_id, student_id, submission_link, notes, status)
     VALUES (?, ?, 'https://github.com/sneha-g/jwt-express-starter', 'Implemented auth endpoints and unit smoke tests.', 'Submitted')`,
    [task1Res.insertId, snehaId]
  );
  await pool.query(
    `INSERT INTO task_submissions (task_id, student_id, submission_link, notes, status, marks, remark, reviewed_by, reviewed_at)
     VALUES (?, ?, 'https://github.com/vikram-cloud/aws-vpc-terraform', 'Deployed Terraform stack with ALB health checks.', 'Reviewed', 95, 'Production-ready Terraform scripts!', ?, NOW())`,
    [task3Res.insertId, vikramId, teacher2Id]
  );

  // 8. Seed Attendance Sessions (past 5 days for Batch 1 + active OPEN session today for Batch 1, plus Batch 2 history >= 85%)
  const pastDates = [5, 4, 3, 2, 1];
  for (const daysAgo of pastDates) {
    const [sessRes] = await pool.query(
      `INSERT INTO attendance_sessions (batch_id, teacher_id, session_date, open_from, open_to, topic)
       VALUES (?, ?, DATE_SUB(CURDATE(), INTERVAL ? DAY),
       DATE_SUB(NOW(), INTERVAL ? DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL ? DAY), INTERVAL 1 HOUR), ?)`,
      [batch1Id, teacher1Id, daysAgo, daysAgo, daysAgo, `Sprint Standup & Code Review #${6 - daysAgo}`]
    );
    const sid = sessRes.insertId;
    await pool.query(
      `INSERT INTO attendance_records (session_id, student_id, status, marked_by) VALUES
       (?, ?, 'Present', ?),
       (?, ?, ?, ?),
       (?, ?, 'Present', ?)`,
      [
        sid, rohanId, rohanId,
        sid, snehaId, daysAgo === 3 ? 'Leave' : 'Present', teacher1Id,
        sid, adityaId, adityaId,
      ]
    );
  }

  // Active OPEN attendance session RIGHT NOW for Batch 1 (so Rohan/Sneha/Aditya can immediately test Mark Present!)
  await pool.query(
    `INSERT INTO attendance_sessions (batch_id, teacher_id, session_date, open_from, open_to, topic)
     VALUES (?, ?, CURDATE(), DATE_SUB(NOW(), INTERVAL 15 MINUTE), DATE_ADD(NOW(), INTERVAL 4 HOUR), 'Daily Engineering Standup (Live)')`,
    [batch1Id, teacher1Id]
  );

  // Batch 2 attendance for Vikram (4 Present out of 4 = 100%)
  for (let i = 1; i <= 4; i++) {
    const [s2] = await pool.query(
      `INSERT INTO attendance_sessions (batch_id, teacher_id, session_date, open_from, open_to, topic)
       VALUES (?, ?, DATE_SUB(CURDATE(), INTERVAL ? DAY), DATE_SUB(NOW(), INTERVAL ? DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL ? DAY), INTERVAL 1 HOUR), ?)`,
      [batch2Id, teacher2Id, 20 + i, 20 + i, 20 + i, `Cloud Architecture Module ${i}`]
    );
    await pool.query(
      `INSERT INTO attendance_records (session_id, student_id, status, marked_by) VALUES (?, ?, 'Present', ?)`,
      [s2.insertId, vikramId, vikramId]
    );
  }

  // 9. Seed Demos
  await pool.query(
    `INSERT INTO demos (student_id, batch_id, teacher_id, title, scheduled_at, meeting_link, marks, max_marks, feedback, status)
     VALUES
     (?, ?, ?, 'Sprint 1: Authentication & DB Schema Demo', DATE_SUB(NOW(), INTERVAL 2 DAY), 'https://meet.google.com/kairo-demo-1', 90, 100, 'Well-structured API endpoints and clear demo walkthrough.', 'Evaluated'),
     (?, ?, ?, 'Sprint 2: Full Stack Portal Preview', DATE_ADD(NOW(), INTERVAL 3 DAY), 'https://meet.google.com/kairo-demo-2', NULL, 100, NULL, 'Scheduled'),
     (?, ?, ?, 'Final Capstone Cloud Deployment Demo', DATE_SUB(NOW(), INTERVAL 15 DAY), 'https://meet.google.com/kairo-demo-3', 94, 100, 'Outstanding AWS CI/CD demonstration and cost optimization.', 'Evaluated')`,
    [rohanId, batch1Id, teacher1Id, snehaId, batch1Id, teacher1Id, vikramId, batch2Id, teacher2Id]
  );

  // 10. Seed Letters
  await pool.query(
    `INSERT INTO letters (student_id, type, ref_no, serial_seq, generated_by) VALUES
     (?, 'offer', 'OFR/2026/0001', 1, ?),
     (?, 'joining', 'JOI/2026/0001', 1, ?),
     (?, 'offer', 'OFR/2026/0002', 2, ?),
     (?, 'offer', 'OFR/2026/0003', 3, ?),
     (?, 'joining', 'JOI/2026/0002', 2, ?),
     (?, 'completion', 'CMP/2026/0001', 1, ?)`,
    [rohanId, adminId, rohanId, adminId, ananyaId, adminId, vikramId, adminId, vikramId, adminId, vikramId, adminId]
  );

  // 11. Seed Announcements, Support Queries & Notifications
  await pool.query(
    `INSERT INTO announcements (title, message, target_role, internship_type, created_by) VALUES
     ('Welcome to KairoEdge Winter 2026 Cohort!', 'Please ensure daily attendance is marked during your mentor\\'s live window and submit Sprint 1 deliverables before Friday 6:00 PM IST.', 'all', 'all', ?),
     ('OJT 6-Month Evaluation Guidelines', 'OJT interns must maintain 75% attendance and complete all weekly sprint demos for final completion certification.', 'student', 'OJT', ?)`,
    [adminId, adminId]
  );

  await pool.query(
    `INSERT INTO support_queries (user_id, subject, category, priority, message, status) VALUES
     (?, 'Need clarification on Sprint 2 Demo schedule', 'Tasks', 'Medium', 'Hi Admin, could you confirm whether the Sprint 2 Demo is scheduled for Friday afternoon?', 'Open')`,
    [rohanId]
  );

  await pool.query(
    `INSERT INTO notifications (user_id, title, message, type) VALUES
     (?, 'Live Attendance Window Open', 'Your mentor Aarav Patil opened today\\'s Daily Engineering Standup attendance window.', 'attendance'),
     (?, 'Offer & Joining Letters Available', 'Your Offer Letter (OFR/2026/0001) and Joining Letter (JOI/2026/0001) are ready to download.', 'letter'),
     (?, 'Pending Student Approvals', '2 new student registrations (Kabir Shaikh, Neha More) are awaiting review.', 'approval')`,
    [rohanId, rohanId, adminId]
  );

  // 12. Seed Initial Audit Logs
  await pool.query(
    `INSERT INTO audit_logs (user_id, user_name, user_role, action, entity_type, entity_id, details, ip_address) VALUES
     (?, 'Vikram Kulkarni', 'super_admin', 'SYSTEM_INITIALIZED', 'system', '1', 'Initialized KairoEdge IMS database, branding, and default templates.', '127.0.0.1'),
     (?, 'Meera Joshi', 'admin', 'APPROVE_STUDENT', 'user', ?, 'Approved Rohan Deshpande and assigned to batch FSD-2026-W1.', '127.0.0.1'),
     (?, 'Meera Joshi', 'admin', 'GENERATE_LETTER', 'letter', 'CMP/2026/0001', 'Generated Completion Certificate for Vikram Pawar.', '127.0.0.1')`,
    [superAdminId, adminId, String(rohanId), adminId]
  );

  return { seeded: true, message: 'KairoEdge IMS database seeded successfully' };
}

if (require.main === module) {
  seedDatabase()
    .then((res) => {
      console.log(res);
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seed error:', err);
      process.exit(1);
    });
}

module.exports = { seedDatabase };

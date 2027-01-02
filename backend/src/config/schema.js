const { ensureDatabaseExists, getPool } = require('./db');

const CREATE_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    role ENUM('student','teacher','admin','super_admin') NOT NULL DEFAULT 'student',
    name VARCHAR(150) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    mobile VARCHAR(20) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    status ENUM('pending','approved','active','completed','rejected','disabled') NOT NULL DEFAULT 'pending',
    avatar_url VARCHAR(255) NULL,
    dob DATE NULL DEFAULT NULL,
    designation VARCHAR(150) NULL,
    department VARCHAR(150) NULL,
    bio TEXT NULL,
    permissions TEXT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_users_role_status (role, status)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS domains (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(150) NOT NULL UNIQUE,
    description VARCHAR(255) NULL,
    active TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS batches (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    domain_id INT NOT NULL,
    type ENUM('OJT','College Internship') NOT NULL,
    duration_months INT NOT NULL,
    duration_label VARCHAR(50) NOT NULL DEFAULT '6 Months',
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    teacher_id INT NULL,
    registration_open TINYINT(1) NOT NULL DEFAULT 1,
    original_fee DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    default_fee DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    description TEXT NULL,
    status ENUM('upcoming','active','completed','archived') NOT NULL DEFAULT 'active',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_batches_domain FOREIGN KEY (domain_id) REFERENCES domains(id),
    CONSTRAINT fk_batches_teacher FOREIGN KEY (teacher_id) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_batches_teacher (teacher_id),
    INDEX idx_batches_domain (domain_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS student_profiles (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL UNIQUE,
    college VARCHAR(200) NOT NULL,
    course VARCHAR(100) NOT NULL,
    year VARCHAR(50) NOT NULL,
    internship_type ENUM('OJT','College Internship') NOT NULL,
    duration_months INT NOT NULL,
    duration_label VARCHAR(50) NOT NULL DEFAULT '6 Months',
    preferred_domain_id INT NULL,
    domain_id INT NULL,
    batch_id INT NULL,
    requested_batch_id INT NULL,
    start_date DATE NULL,
    end_date DATE NULL,
    custom_original_fee DECIMAL(10,2) NULL DEFAULT NULL,
    custom_fee DECIMAL(10,2) NULL DEFAULT NULL,
    is_free TINYINT(1) NOT NULL DEFAULT 0,
    fee_note VARCHAR(150) NULL DEFAULT NULL,
    fee_group_id INT NULL DEFAULT NULL,
    rejection_reason VARCHAR(255) NULL,
    aadhaar_path VARCHAR(255) NULL,
    aadhaar_name VARCHAR(255) NULL,
    passport_photo_path VARCHAR(255) NULL,
    passport_photo_name VARCHAR(255) NULL,
    college_id_path VARCHAR(255) NULL,
    college_id_name VARCHAR(255) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_sp_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_sp_pref_domain FOREIGN KEY (preferred_domain_id) REFERENCES domains(id) ON DELETE SET NULL,
    CONSTRAINT fk_sp_domain FOREIGN KEY (domain_id) REFERENCES domains(id) ON DELETE SET NULL,
    CONSTRAINT fk_sp_batch FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE SET NULL,
    INDEX idx_sp_batch (batch_id),
    INDEX idx_sp_domain (domain_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS tasks (
    id INT AUTO_INCREMENT PRIMARY KEY,
    batch_id INT NULL,
    domain_id INT NULL,
    student_id INT NULL,
    created_by INT NOT NULL,
    title VARCHAR(200) NOT NULL,
    description TEXT NULL,
    attachment_path VARCHAR(255) NULL,
    attachment_name VARCHAR(255) NULL,
    deadline DATETIME NULL,
    max_marks INT NOT NULL DEFAULT 100,
    is_assigned TINYINT(1) NOT NULL DEFAULT 1,
    assigned_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_tasks_batch FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE CASCADE,
    CONSTRAINT fk_tasks_domain FOREIGN KEY (domain_id) REFERENCES domains(id) ON DELETE SET NULL,
    CONSTRAINT fk_tasks_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_tasks_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_tasks_batch_domain (batch_id, domain_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS task_submissions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    task_id INT NOT NULL,
    student_id INT NOT NULL,
    submission_link VARCHAR(500) NULL,
    file_path VARCHAR(255) NULL,
    file_name VARCHAR(255) NULL,
    screenshots_json TEXT NULL,
    notes TEXT NULL,
    status ENUM('Submitted','Reviewed') NOT NULL DEFAULT 'Submitted',
    marks INT NULL,
    remark TEXT NULL,
    reviewed_by INT NULL,
    submitted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reviewed_at DATETIME NULL,
    UNIQUE KEY uq_task_student (task_id, student_id),
    CONSTRAINT fk_sub_task FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
    CONSTRAINT fk_sub_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_sub_reviewer FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS attendance_sessions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    batch_id INT NOT NULL,
    teacher_id INT NOT NULL,
    session_date DATE NOT NULL,
    open_from DATETIME NOT NULL,
    open_to DATETIME NOT NULL,
    topic VARCHAR(200) NULL,
    slot_label VARCHAR(40) NOT NULL DEFAULT 'Slot 1',
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_att_sess_batch FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE CASCADE,
    CONSTRAINT fk_att_sess_teacher FOREIGN KEY (teacher_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_att_sess_batch_date (batch_id, session_date)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS attendance_records (
    id INT AUTO_INCREMENT PRIMARY KEY,
    session_id INT NOT NULL,
    student_id INT NOT NULL,
    status ENUM('Present','Absent','Leave') NOT NULL DEFAULT 'Absent',
    mode ENUM('Online','Offline') NOT NULL DEFAULT 'Offline',
    reason VARCHAR(500) NULL,
    marked_by INT NULL,
    marked_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_session_student (session_id, student_id),
    CONSTRAINT fk_att_rec_session FOREIGN KEY (session_id) REFERENCES attendance_sessions(id) ON DELETE CASCADE,
    CONSTRAINT fk_att_rec_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_att_rec_marker FOREIGN KEY (marked_by) REFERENCES users(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS birthdays (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL UNIQUE,
    dob DATE NOT NULL,
    birth_month TINYINT NOT NULL,
    birth_day TINYINT NOT NULL,
    whatsapp_mobile VARCHAR(20) NULL,
    updated_by INT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_bdy_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_bdy_updater FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_bdy_month_day (birth_month, birth_day)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS birthday_wishes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL,
    wish_year INT NOT NULL,
    channel ENUM('whatsapp','portal') NOT NULL DEFAULT 'whatsapp',
    message_text TEXT NULL,
    wished_by INT NOT NULL,
    wished_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_bday_wish (student_id, wish_year, channel),
    CONSTRAINT fk_bw_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_bw_sender FOREIGN KEY (wished_by) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS demos (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL,
    batch_id INT NULL,
    teacher_id INT NOT NULL,
    title VARCHAR(200) NOT NULL,
    scheduled_at DATETIME NOT NULL,
    meeting_link VARCHAR(500) NULL,
    marks INT NULL,
    max_marks INT NOT NULL DEFAULT 100,
    feedback TEXT NULL,
    status ENUM('Scheduled','Evaluated') NOT NULL DEFAULT 'Scheduled',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_demos_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_demos_batch FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE SET NULL,
    CONSTRAINT fk_demos_teacher FOREIGN KEY (teacher_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS letters (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL,
    type ENUM('offer','joining','completion') NOT NULL,
    ref_no VARCHAR(100) NOT NULL UNIQUE,
    serial_seq INT NOT NULL,
    assigned_to_student TINYINT(1) NOT NULL DEFAULT 1,
    generated_by INT NOT NULL,
    generated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    download_count INT NOT NULL DEFAULT 0,
    UNIQUE KEY uq_student_letter_type (student_id, type),
    CONSTRAINT fk_letters_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_letters_gen_by FOREIGN KEY (generated_by) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS announcements (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(200) NOT NULL,
    message TEXT NOT NULL,
    target_role ENUM('all','student','teacher') NOT NULL DEFAULT 'all',
    internship_type VARCHAR(60) NULL DEFAULT 'all',
    batch_id INT NULL,
    domain_id INT NULL,
    created_by INT NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_ann_batch FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE CASCADE,
    CONSTRAINT fk_ann_domain FOREIGN KEY (domain_id) REFERENCES domains(id) ON DELETE CASCADE,
    CONSTRAINT fk_ann_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS support_queries (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    subject VARCHAR(200) NOT NULL,
    category ENUM('Attendance','Tasks','Letters','Batch','Profile','Technical','Other') NOT NULL DEFAULT 'Other',
    priority ENUM('Low','Medium','High') NOT NULL DEFAULT 'Medium',
    message TEXT NOT NULL,
    status ENUM('Open','In Progress','Resolved') NOT NULL DEFAULT 'Open',
    admin_reply TEXT NULL,
    replied_by INT NULL,
    replied_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_sq_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_sq_replier FOREIGN KEY (replied_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_sq_status (status)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS notifications (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    title VARCHAR(200) NOT NULL,
    message TEXT NOT NULL,
    type VARCHAR(50) NOT NULL DEFAULT 'info',
    is_read TINYINT(1) NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_notif_user_read (user_id, is_read)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS company_settings (
    id INT PRIMARY KEY DEFAULT 1,
    company_name VARCHAR(200) NOT NULL,
    tagline VARCHAR(255) NULL,
    address TEXT NOT NULL,
    email VARCHAR(150) NULL,
    phone VARCHAR(100) NULL,
    website VARCHAR(150) NULL,
    logo_path VARCHAR(255) NULL,
    letterhead_path VARCHAR(255) NULL,
    signatory_name VARCHAR(150) NOT NULL,
    signatory_designation VARCHAR(150) NOT NULL,
    signature_path VARCHAR(255) NULL,
    stamp_path VARCHAR(255) NULL,
    min_attendance_percent INT NOT NULL DEFAULT 75,
    default_attendance_window_mins INT NOT NULL DEFAULT 30,
    ref_format VARCHAR(100) NOT NULL DEFAULT '{PREFIX}/{YEAR}/{SEQ}',
    qr_verification_enabled TINYINT(1) NOT NULL DEFAULT 1,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS letter_templates (
    id INT AUTO_INCREMENT PRIMARY KEY,
    type ENUM('offer','joining','completion') NOT NULL UNIQUE,
    subject VARCHAR(255) NOT NULL,
    body_html TEXT NOT NULL,
    updated_by INT NULL,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS audit_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NULL,
    user_name VARCHAR(150) NULL,
    user_role VARCHAR(50) NULL,
    action VARCHAR(100) NOT NULL,
    entity_type VARCHAR(80) NOT NULL,
    entity_id VARCHAR(80) NULL,
    details TEXT NULL,
    ip_address VARCHAR(64) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_audit_created (created_at),
    INDEX idx_audit_action (action)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS backups (
    id INT AUTO_INCREMENT PRIMARY KEY,
    filename VARCHAR(255) NOT NULL,
    size_bytes BIGINT NOT NULL DEFAULT 0,
    created_by INT NULL,
    backup_type ENUM('manual','auto') NOT NULL DEFAULT 'manual',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS batch_domains (
    id INT AUTO_INCREMENT PRIMARY KEY,
    batch_id INT NOT NULL,
    domain_id INT NOT NULL,
    UNIQUE KEY uq_batch_domain (batch_id, domain_id),
    CONSTRAINT fk_bd_batch FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE CASCADE,
    CONSTRAINT fk_bd_domain FOREIGN KEY (domain_id) REFERENCES domains(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS batch_teachers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    batch_id INT NOT NULL,
    teacher_id INT NOT NULL,
    UNIQUE KEY uq_batch_teacher (batch_id, teacher_id),
    CONSTRAINT fk_bt_batch FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE CASCADE,
    CONSTRAINT fk_bt_teacher FOREIGN KEY (teacher_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS colleges (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL UNIQUE,
    city VARCHAR(80) NOT NULL DEFAULT 'Pune',
    active TINYINT(1) NOT NULL DEFAULT 1,
    deleted_at DATETIME NULL DEFAULT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS teams (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(180) NOT NULL,
    batch_id INT NULL,
    description TEXT NULL,
    created_by INT NOT NULL,
    deleted_at DATETIME NULL DEFAULT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_team_batch FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE SET NULL,
    CONSTRAINT fk_team_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS team_members (
    id INT AUTO_INCREMENT PRIMARY KEY,
    team_id INT NOT NULL,
    student_id INT NOT NULL,
    role_title VARCHAR(100) NULL,
    is_leader TINYINT(1) NOT NULL DEFAULT 0,
    UNIQUE KEY uq_team_student (team_id, student_id),
    CONSTRAINT fk_tm_team FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
    CONSTRAINT fk_tm_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS projects (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(200) NOT NULL,
    description TEXT NULL,
    batch_id INT NULL,
    domain_id INT NULL,
    team_id INT NULL,
    created_by INT NOT NULL,
    deadline DATE NULL,
    status ENUM('Planning','In Progress','Completed','On Hold') NOT NULL DEFAULT 'In Progress',
    deleted_at DATETIME NULL DEFAULT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_proj_batch FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE SET NULL,
    CONSTRAINT fk_proj_domain FOREIGN KEY (domain_id) REFERENCES domains(id) ON DELETE SET NULL,
    CONSTRAINT fk_proj_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS project_members (
    id INT AUTO_INCREMENT PRIMARY KEY,
    project_id INT NOT NULL,
    student_id INT NOT NULL,
    role_title VARCHAR(100) NULL,
    is_leader TINYINT(1) NOT NULL DEFAULT 0,
    UNIQUE KEY uq_project_student (project_id, student_id),
    CONSTRAINT fk_pm_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    CONSTRAINT fk_pm_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS fee_payments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL,
    batch_id INT NULL,
    receipt_no VARCHAR(80) NOT NULL UNIQUE,
    serial_seq INT NOT NULL,
    installment_label VARCHAR(100) NOT NULL DEFAULT 'Installment',
    amount DECIMAL(10,2) NOT NULL,
    payment_date DATE NOT NULL,
    payment_mode ENUM('UPI','Cash','Bank Transfer','Card','Cheque','Online') NOT NULL DEFAULT 'UPI',
    transaction_ref VARCHAR(150) NULL,
    notes TEXT NULL,
    recorded_by INT NULL,
    deleted_at DATETIME NULL DEFAULT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_fp_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_fp_batch FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE SET NULL,
    CONSTRAINT fk_fp_rec_by FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_fp_student_del (student_id, deleted_at),
    INDEX idx_fp_date (payment_date)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS fee_groups (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    batch_id INT NULL,
    tier_label VARCHAR(80) NOT NULL DEFAULT '5+ Students Group',
    original_fee DECIMAL(10,2) NOT NULL DEFAULT 5000.00,
    offer_fee DECIMAL(10,2) NOT NULL DEFAULT 2000.00,
    notes VARCHAR(255) NULL,
    created_by INT NULL,
    deleted_at DATETIME NULL DEFAULT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_fg_batch FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE SET NULL,
    CONSTRAINT fk_fg_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_fg_del_batch (deleted_at, batch_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
];

const MIGRATIONS = [
  ['company_settings', 'signatory2_name', "ALTER TABLE company_settings ADD COLUMN signatory2_name VARCHAR(150) NULL DEFAULT 'Tejas Walunjkar'"],
  ['company_settings', 'signatory2_designation', "ALTER TABLE company_settings ADD COLUMN signatory2_designation VARCHAR(150) NULL DEFAULT 'Director & CTO'"],
  ['company_settings', 'signature2_path', 'ALTER TABLE company_settings ADD COLUMN signature2_path VARCHAR(255) NULL'],
  ['projects', 'team_id', 'ALTER TABLE projects ADD COLUMN team_id INT NULL'],
  ['users', 'designation', 'ALTER TABLE users ADD COLUMN designation VARCHAR(150) NULL'],
  ['users', 'department', 'ALTER TABLE users ADD COLUMN department VARCHAR(150) NULL'],
  ['users', 'bio', 'ALTER TABLE users ADD COLUMN bio TEXT NULL'],
  ['users', 'permissions', 'ALTER TABLE users ADD COLUMN permissions TEXT NULL'],
  ['batches', 'duration_label', "ALTER TABLE batches ADD COLUMN duration_label VARCHAR(50) NOT NULL DEFAULT '6 Months'"],
  ['batches', 'registration_open', 'ALTER TABLE batches ADD COLUMN registration_open TINYINT(1) NOT NULL DEFAULT 1'],
  ['batches', 'original_fee', 'ALTER TABLE batches ADD COLUMN original_fee DECIMAL(10,2) NOT NULL DEFAULT 0.00'],
  ['batches', 'default_fee', 'ALTER TABLE batches ADD COLUMN default_fee DECIMAL(10,2) NOT NULL DEFAULT 0.00'],
  ['batches', 'description', 'ALTER TABLE batches ADD COLUMN description TEXT NULL'],
  ['student_profiles', 'duration_label', "ALTER TABLE student_profiles ADD COLUMN duration_label VARCHAR(50) NOT NULL DEFAULT '6 Months'"],
  ['student_profiles', 'requested_batch_id', 'ALTER TABLE student_profiles ADD COLUMN requested_batch_id INT NULL'],
  ['student_profiles', 'custom_original_fee', 'ALTER TABLE student_profiles ADD COLUMN custom_original_fee DECIMAL(10,2) NULL DEFAULT NULL'],
  ['student_profiles', 'custom_fee', 'ALTER TABLE student_profiles ADD COLUMN custom_fee DECIMAL(10,2) NULL DEFAULT NULL'],
  ['student_profiles', 'is_free', 'ALTER TABLE student_profiles ADD COLUMN is_free TINYINT(1) NOT NULL DEFAULT 0'],
  ['student_profiles', 'fee_note', 'ALTER TABLE student_profiles ADD COLUMN fee_note VARCHAR(150) NULL DEFAULT NULL'],
  ['student_profiles', 'fee_group_id', 'ALTER TABLE student_profiles ADD COLUMN fee_group_id INT NULL DEFAULT NULL'],
  ['student_profiles', 'aadhaar_path', 'ALTER TABLE student_profiles ADD COLUMN aadhaar_path VARCHAR(255) NULL'],
  ['student_profiles', 'aadhaar_name', 'ALTER TABLE student_profiles ADD COLUMN aadhaar_name VARCHAR(255) NULL'],
  ['student_profiles', 'passport_photo_path', 'ALTER TABLE student_profiles ADD COLUMN passport_photo_path VARCHAR(255) NULL'],
  ['student_profiles', 'passport_photo_name', 'ALTER TABLE student_profiles ADD COLUMN passport_photo_name VARCHAR(255) NULL'],
  ['student_profiles', 'college_id_path', 'ALTER TABLE student_profiles ADD COLUMN college_id_path VARCHAR(255) NULL'],
  ['student_profiles', 'college_id_name', 'ALTER TABLE student_profiles ADD COLUMN college_id_name VARCHAR(255) NULL'],
  ['letters', 'assigned_to_student', 'ALTER TABLE letters ADD COLUMN assigned_to_student TINYINT(1) NOT NULL DEFAULT 1'],
  ['announcements', 'internship_type', "ALTER TABLE announcements ADD COLUMN internship_type VARCHAR(60) NULL DEFAULT 'all'"],
  ['tasks', 'student_id', 'ALTER TABLE tasks ADD COLUMN student_id INT NULL'],
  ['tasks', 'is_assigned', 'ALTER TABLE tasks ADD COLUMN is_assigned TINYINT(1) NOT NULL DEFAULT 1'],
  ['tasks', 'assigned_at', 'ALTER TABLE tasks ADD COLUMN assigned_at DATETIME NULL'],
  ['attendance_sessions', 'is_active', 'ALTER TABLE attendance_sessions ADD COLUMN is_active TINYINT(1) NOT NULL DEFAULT 1'],
  ['task_submissions', 'screenshots_json', 'ALTER TABLE task_submissions ADD COLUMN screenshots_json TEXT NULL'],
  ['users', 'deleted_at', 'ALTER TABLE users ADD COLUMN deleted_at DATETIME NULL DEFAULT NULL'],
  ['batches', 'deleted_at', 'ALTER TABLE batches ADD COLUMN deleted_at DATETIME NULL DEFAULT NULL'],
  ['domains', 'deleted_at', 'ALTER TABLE domains ADD COLUMN deleted_at DATETIME NULL DEFAULT NULL'],
  ['tasks', 'deleted_at', 'ALTER TABLE tasks ADD COLUMN deleted_at DATETIME NULL DEFAULT NULL'],
  ['announcements', 'deleted_at', 'ALTER TABLE announcements ADD COLUMN deleted_at DATETIME NULL DEFAULT NULL'],
  ['letters', 'deleted_at', 'ALTER TABLE letters ADD COLUMN deleted_at DATETIME NULL DEFAULT NULL'],
  ['support_queries', 'deleted_at', 'ALTER TABLE support_queries ADD COLUMN deleted_at DATETIME NULL DEFAULT NULL'],
  ['attendance_records', 'mode', "ALTER TABLE attendance_records ADD COLUMN mode ENUM('Online','Offline') NOT NULL DEFAULT 'Offline'"],
  ['attendance_records', 'reason', 'ALTER TABLE attendance_records ADD COLUMN reason VARCHAR(500) NULL'],
  ['attendance_sessions', 'slot_label', "ALTER TABLE attendance_sessions ADD COLUMN slot_label VARCHAR(40) NOT NULL DEFAULT 'Slot 1'"],
  ['users', 'dob', 'ALTER TABLE users ADD COLUMN dob DATE NULL DEFAULT NULL'],
];

const INDEX_MIGRATIONS = [
  ['users', 'idx_users_del_role_status', 'CREATE INDEX idx_users_del_role_status ON users (deleted_at, role, status)'],
  ['users', 'idx_users_created', 'CREATE INDEX idx_users_created ON users (created_at)'],
  ['domains', 'idx_domains_active_del', 'CREATE INDEX idx_domains_active_del ON domains (active, deleted_at)'],
  ['batches', 'idx_batches_reg_open', 'CREATE INDEX idx_batches_reg_open ON batches (registration_open, status, deleted_at, start_date)'],
  ['colleges', 'idx_colleges_active_del', 'CREATE INDEX idx_colleges_active_del ON colleges (active, deleted_at, city)'],
  ['student_profiles', 'idx_sp_req_batch', 'CREATE INDEX idx_sp_req_batch ON student_profiles (requested_batch_id)'],
  ['student_profiles', 'idx_sp_pref_domain', 'CREATE INDEX idx_sp_pref_domain ON student_profiles (preferred_domain_id)'],
  ['student_profiles', 'idx_sp_college', 'CREATE INDEX idx_sp_college ON student_profiles (college(100))'],
  ['letters', 'idx_letters_student_del', 'CREATE INDEX idx_letters_student_del ON letters (student_id, deleted_at)'],
  ['notifications', 'idx_notif_user_created', 'CREATE INDEX idx_notif_user_created ON notifications (user_id, created_at)'],
  ['attendance_sessions', 'idx_att_sess_live', 'CREATE INDEX idx_att_sess_live ON attendance_sessions (batch_id, is_active, open_from, open_to)'],
  ['tasks', 'idx_tasks_del', 'CREATE INDEX idx_tasks_del ON tasks (deleted_at, batch_id, domain_id)'],
  ['announcements', 'idx_ann_del_created', 'CREATE INDEX idx_ann_del_created ON announcements (deleted_at, created_at)'],
  ['support_queries', 'idx_sq_del_status', 'CREATE INDEX idx_sq_del_status ON support_queries (deleted_at, status)'],
  ['teams', 'idx_teams_del_batch', 'CREATE INDEX idx_teams_del_batch ON teams (deleted_at, batch_id)'],
  ['projects', 'idx_proj_del_team', 'CREATE INDEX idx_proj_del_team ON projects (deleted_at, team_id, batch_id)'],
];

async function initSchema() {
  await ensureDatabaseExists();
  const pool = getPool();
  for (const sql of CREATE_STATEMENTS) {
    await pool.query(sql);
  }
  for (const [table, column, alterSql] of MIGRATIONS) {
    const [cols] = await pool.query(`SHOW COLUMNS FROM \`${table}\` LIKE ?`, [column]);
    if (!cols.length) {
      await pool.query(alterSql);
    }
  }
  await pool.query('ALTER TABLE tasks MODIFY COLUMN deadline DATETIME NULL').catch(() => {});
  await pool.query("UPDATE users SET status = 'approved' WHERE role = 'student' AND status = 'active'").catch(() => {});
  await pool
    .query(
      `UPDATE users u
       LEFT JOIN student_profiles sp ON sp.user_id = u.id
       LEFT JOIN batches b ON b.id = sp.batch_id
       SET u.status = 'approved'
       WHERE u.role = 'student'
         AND u.status = 'completed'
         AND u.deleted_at IS NULL
         AND EXISTS (
           SELECT 1 FROM letters l
           WHERE l.student_id = u.id AND l.type = 'completion' AND l.deleted_at IS NOT NULL
         )
         AND NOT EXISTS (
           SELECT 1 FROM letters l
           WHERE l.student_id = u.id AND l.type = 'completion' AND l.deleted_at IS NULL AND l.assigned_to_student = 1
         )
         AND (b.id IS NULL OR b.status != 'completed')`
    )
    .catch(() => {});
  for (const [table, idxName, createIdxSql] of INDEX_MIGRATIONS) {
    const [idxs] = await pool.query(`SHOW INDEX FROM \`${table}\` WHERE Key_name = ?`, [idxName]);
    if (!idxs.length) {
      await pool.query(createIdxSql).catch(() => {});
    }
  }
}

module.exports = { initSchema };

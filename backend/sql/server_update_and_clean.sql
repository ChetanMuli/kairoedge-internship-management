-- ============================================================================
-- KairoEdge Internship Management System (IMS)
-- Complete Server Migration, Data Cleanup & Production Super Admin Setup
-- Compatible with MySQL 5.7+, MySQL 8.0+, and MariaDB (phpMyAdmin / CLI)
-- ============================================================================
-- USAGE ON LIVE SERVER:
--   mysql -u YOUR_DB_USER -p YOUR_DB_NAME < server_update_and_clean.sql
-- OR paste into phpMyAdmin / MySQL Workbench after selecting your IMS database.
-- ============================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- ============================================================================
-- PART 1: ENSURE ALL TABLES & LATEST FEATURE COLUMNS EXIST (IDEMPOTENT)
-- Covers every schema update implemented up to commit 0dd83f4+
-- ============================================================================

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  role ENUM('student','teacher','admin','super_admin') NOT NULL DEFAULT 'student',
  name VARCHAR(150) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  mobile VARCHAR(20) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  status ENUM('pending','approved','active','completed','rejected','disabled') NOT NULL DEFAULT 'pending',
  avatar_url VARCHAR(255) NULL,
  designation VARCHAR(150) NULL,
  department VARCHAR(150) NULL,
  bio TEXT NULL,
  permissions TEXT NULL,
  deleted_at DATETIME NULL DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_users_role_status (role, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS domains (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL UNIQUE,
  description VARCHAR(255) NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  deleted_at DATETIME NULL DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS batches (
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
  description TEXT NULL,
  status ENUM('upcoming','active','completed','archived') NOT NULL DEFAULT 'active',
  deleted_at DATETIME NULL DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_batches_domain FOREIGN KEY (domain_id) REFERENCES domains(id),
  CONSTRAINT fk_batches_teacher FOREIGN KEY (teacher_id) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_batches_teacher (teacher_id),
  INDEX idx_batches_domain (domain_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS batch_domains (
  id INT AUTO_INCREMENT PRIMARY KEY,
  batch_id INT NOT NULL,
  domain_id INT NOT NULL,
  UNIQUE KEY uq_batch_domain (batch_id, domain_id),
  CONSTRAINT fk_bd_batch FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE CASCADE,
  CONSTRAINT fk_bd_domain FOREIGN KEY (domain_id) REFERENCES domains(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS student_profiles (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS tasks (
  id INT AUTO_INCREMENT PRIMARY KEY,
  batch_id INT NULL,
  domain_id INT NULL,
  student_id INT NULL,
  created_by INT NOT NULL,
  title VARCHAR(200) NOT NULL,
  description TEXT NULL,
  attachment_path VARCHAR(255) NULL,
  attachment_name VARCHAR(255) NULL,
  deadline DATETIME NOT NULL,
  max_marks INT NOT NULL DEFAULT 100,
  deleted_at DATETIME NULL DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_tasks_batch FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE CASCADE,
  CONSTRAINT fk_tasks_domain FOREIGN KEY (domain_id) REFERENCES domains(id) ON DELETE SET NULL,
  CONSTRAINT fk_tasks_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_tasks_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_tasks_batch_domain (batch_id, domain_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS task_submissions (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS attendance_sessions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  batch_id INT NOT NULL,
  teacher_id INT NOT NULL,
  session_date DATE NOT NULL,
  open_from DATETIME NOT NULL,
  open_to DATETIME NOT NULL,
  topic VARCHAR(200) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_att_sess_batch FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE CASCADE,
  CONSTRAINT fk_att_sess_teacher FOREIGN KEY (teacher_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_att_sess_batch_date (batch_id, session_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS attendance_records (
  id INT AUTO_INCREMENT PRIMARY KEY,
  session_id INT NOT NULL,
  student_id INT NOT NULL,
  status ENUM('Present','Absent','Leave') NOT NULL DEFAULT 'Absent',
  mode ENUM('Online','Offline') NOT NULL DEFAULT 'Offline',
  marked_by INT NULL,
  marked_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_session_student (session_id, student_id),
  CONSTRAINT fk_att_rec_session FOREIGN KEY (session_id) REFERENCES attendance_sessions(id) ON DELETE CASCADE,
  CONSTRAINT fk_att_rec_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_att_rec_marker FOREIGN KEY (marked_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS demos (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS letters (
  id INT AUTO_INCREMENT PRIMARY KEY,
  student_id INT NOT NULL,
  type ENUM('offer','joining','completion') NOT NULL,
  ref_no VARCHAR(100) NOT NULL UNIQUE,
  serial_seq INT NOT NULL,
  assigned_to_student TINYINT(1) NOT NULL DEFAULT 1,
  generated_by INT NOT NULL,
  generated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  download_count INT NOT NULL DEFAULT 0,
  deleted_at DATETIME NULL DEFAULT NULL,
  UNIQUE KEY uq_student_letter_type (student_id, type),
  CONSTRAINT fk_letters_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_letters_gen_by FOREIGN KEY (generated_by) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS announcements (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  message TEXT NOT NULL,
  target_role ENUM('all','student','teacher') NOT NULL DEFAULT 'all',
  internship_type VARCHAR(60) NULL DEFAULT 'all',
  batch_id INT NULL,
  domain_id INT NULL,
  created_by INT NOT NULL,
  deleted_at DATETIME NULL DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_ann_batch FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE CASCADE,
  CONSTRAINT fk_ann_domain FOREIGN KEY (domain_id) REFERENCES domains(id) ON DELETE CASCADE,
  CONSTRAINT fk_ann_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS support_queries (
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
  deleted_at DATETIME NULL DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_sq_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_sq_replier FOREIGN KEY (replied_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_sq_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  title VARCHAR(200) NOT NULL,
  message TEXT NOT NULL,
  type VARCHAR(50) NOT NULL DEFAULT 'info',
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_notif_user_read (user_id, is_read)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS company_settings (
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
  signatory2_name VARCHAR(150) NULL DEFAULT 'Tejas Walunjkar',
  signatory2_designation VARCHAR(150) NULL DEFAULT 'Director & CTO',
  signature2_path VARCHAR(255) NULL,
  stamp_path VARCHAR(255) NULL,
  min_attendance_percent INT NOT NULL DEFAULT 75,
  default_attendance_window_mins INT NOT NULL DEFAULT 10,
  ref_format VARCHAR(100) NOT NULL DEFAULT '{PREFIX}/{YEAR}/{SEQ}',
  qr_verification_enabled TINYINT(1) NOT NULL DEFAULT 1,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS letter_templates (
  id INT AUTO_INCREMENT PRIMARY KEY,
  type ENUM('offer','joining','completion') NOT NULL UNIQUE,
  subject VARCHAR(255) NOT NULL,
  body_html TEXT NOT NULL,
  updated_by INT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_logs (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS backups (
  id INT AUTO_INCREMENT PRIMARY KEY,
  filename VARCHAR(255) NOT NULL,
  size_bytes BIGINT NOT NULL DEFAULT 0,
  created_by INT NULL,
  backup_type ENUM('manual','auto') NOT NULL DEFAULT 'manual',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS colleges (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL UNIQUE,
  city VARCHAR(80) NOT NULL DEFAULT 'Pune',
  active TINYINT(1) NOT NULL DEFAULT 1,
  deleted_at DATETIME NULL DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS teams (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(180) NOT NULL,
  batch_id INT NULL,
  description TEXT NULL,
  created_by INT NOT NULL,
  deleted_at DATETIME NULL DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_team_batch FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE SET NULL,
  CONSTRAINT fk_team_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS team_members (
  id INT AUTO_INCREMENT PRIMARY KEY,
  team_id INT NOT NULL,
  student_id INT NOT NULL,
  role_title VARCHAR(100) NULL,
  is_leader TINYINT(1) NOT NULL DEFAULT 0,
  UNIQUE KEY uq_team_student (team_id, student_id),
  CONSTRAINT fk_tm_team FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
  CONSTRAINT fk_tm_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS projects (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS project_members (
  id INT AUTO_INCREMENT PRIMARY KEY,
  project_id INT NOT NULL,
  student_id INT NOT NULL,
  role_title VARCHAR(100) NULL,
  is_leader TINYINT(1) NOT NULL DEFAULT 0,
  UNIQUE KEY uq_project_student (project_id, student_id),
  CONSTRAINT fk_pm_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  CONSTRAINT fk_pm_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Safe Column Additions for Existing Databases (Pure SQL — works on MySQL 5.7/8.0, MariaDB CLI & phpMyAdmin without DELIMITER or SUPER)
SET @ddl = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'designation') = 0, 'ALTER TABLE `users` ADD COLUMN `designation` VARCHAR(150) NULL', 'DO 0');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'department') = 0, 'ALTER TABLE `users` ADD COLUMN `department` VARCHAR(150) NULL', 'DO 0');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'bio') = 0, 'ALTER TABLE `users` ADD COLUMN `bio` TEXT NULL', 'DO 0');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'permissions') = 0, 'ALTER TABLE `users` ADD COLUMN `permissions` TEXT NULL', 'DO 0');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'deleted_at') = 0, 'ALTER TABLE `users` ADD COLUMN `deleted_at` DATETIME NULL DEFAULT NULL', 'DO 0');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'domains' AND COLUMN_NAME = 'deleted_at') = 0, 'ALTER TABLE `domains` ADD COLUMN `deleted_at` DATETIME NULL DEFAULT NULL', 'DO 0');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'batches' AND COLUMN_NAME = 'duration_label') = 0, 'ALTER TABLE `batches` ADD COLUMN `duration_label` VARCHAR(50) NOT NULL DEFAULT ''6 Months''', 'DO 0');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'batches' AND COLUMN_NAME = 'registration_open') = 0, 'ALTER TABLE `batches` ADD COLUMN `registration_open` TINYINT(1) NOT NULL DEFAULT 1', 'DO 0');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'batches' AND COLUMN_NAME = 'description') = 0, 'ALTER TABLE `batches` ADD COLUMN `description` TEXT NULL', 'DO 0');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'batches' AND COLUMN_NAME = 'deleted_at') = 0, 'ALTER TABLE `batches` ADD COLUMN `deleted_at` DATETIME NULL DEFAULT NULL', 'DO 0');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'student_profiles' AND COLUMN_NAME = 'duration_label') = 0, 'ALTER TABLE `student_profiles` ADD COLUMN `duration_label` VARCHAR(50) NOT NULL DEFAULT ''6 Months''', 'DO 0');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'student_profiles' AND COLUMN_NAME = 'requested_batch_id') = 0, 'ALTER TABLE `student_profiles` ADD COLUMN `requested_batch_id` INT NULL', 'DO 0');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'student_profiles' AND COLUMN_NAME = 'aadhaar_path') = 0, 'ALTER TABLE `student_profiles` ADD COLUMN `aadhaar_path` VARCHAR(255) NULL', 'DO 0');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'student_profiles' AND COLUMN_NAME = 'aadhaar_name') = 0, 'ALTER TABLE `student_profiles` ADD COLUMN `aadhaar_name` VARCHAR(255) NULL', 'DO 0');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'student_profiles' AND COLUMN_NAME = 'passport_photo_path') = 0, 'ALTER TABLE `student_profiles` ADD COLUMN `passport_photo_path` VARCHAR(255) NULL', 'DO 0');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'student_profiles' AND COLUMN_NAME = 'passport_photo_name') = 0, 'ALTER TABLE `student_profiles` ADD COLUMN `passport_photo_name` VARCHAR(255) NULL', 'DO 0');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'student_profiles' AND COLUMN_NAME = 'college_id_path') = 0, 'ALTER TABLE `student_profiles` ADD COLUMN `college_id_path` VARCHAR(255) NULL', 'DO 0');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'student_profiles' AND COLUMN_NAME = 'college_id_name') = 0, 'ALTER TABLE `student_profiles` ADD COLUMN `college_id_name` VARCHAR(255) NULL', 'DO 0');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tasks' AND COLUMN_NAME = 'student_id') = 0, 'ALTER TABLE `tasks` ADD COLUMN `student_id` INT NULL', 'DO 0');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tasks' AND COLUMN_NAME = 'deleted_at') = 0, 'ALTER TABLE `tasks` ADD COLUMN `deleted_at` DATETIME NULL DEFAULT NULL', 'DO 0');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'task_submissions' AND COLUMN_NAME = 'screenshots_json') = 0, 'ALTER TABLE `task_submissions` ADD COLUMN `screenshots_json` TEXT NULL', 'DO 0');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'attendance_sessions' AND COLUMN_NAME = 'is_active') = 0, 'ALTER TABLE `attendance_sessions` ADD COLUMN `is_active` TINYINT(1) NOT NULL DEFAULT 1', 'DO 0');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'attendance_records' AND COLUMN_NAME = 'mode') = 0, 'ALTER TABLE `attendance_records` ADD COLUMN `mode` ENUM(''Online'',''Offline'') NOT NULL DEFAULT ''Offline''', 'DO 0');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'letters' AND COLUMN_NAME = 'assigned_to_student') = 0, 'ALTER TABLE `letters` ADD COLUMN `assigned_to_student` TINYINT(1) NOT NULL DEFAULT 1', 'DO 0');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'letters' AND COLUMN_NAME = 'deleted_at') = 0, 'ALTER TABLE `letters` ADD COLUMN `deleted_at` DATETIME NULL DEFAULT NULL', 'DO 0');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND COLUMN_NAME = 'internship_type') = 0, 'ALTER TABLE `announcements` ADD COLUMN `internship_type` VARCHAR(60) NULL DEFAULT ''all''', 'DO 0');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND COLUMN_NAME = 'deleted_at') = 0, 'ALTER TABLE `announcements` ADD COLUMN `deleted_at` DATETIME NULL DEFAULT NULL', 'DO 0');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'support_queries' AND COLUMN_NAME = 'deleted_at') = 0, 'ALTER TABLE `support_queries` ADD COLUMN `deleted_at` DATETIME NULL DEFAULT NULL', 'DO 0');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'company_settings' AND COLUMN_NAME = 'signatory2_name') = 0, 'ALTER TABLE `company_settings` ADD COLUMN `signatory2_name` VARCHAR(150) NULL DEFAULT ''Tejas Walunjkar''', 'DO 0');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'company_settings' AND COLUMN_NAME = 'signatory2_designation') = 0, 'ALTER TABLE `company_settings` ADD COLUMN `signatory2_designation` VARCHAR(150) NULL DEFAULT ''Director & CTO''', 'DO 0');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'company_settings' AND COLUMN_NAME = 'signature2_path') = 0, 'ALTER TABLE `company_settings` ADD COLUMN `signature2_path` VARCHAR(255) NULL', 'DO 0');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'colleges' AND COLUMN_NAME = 'deleted_at') = 0, 'ALTER TABLE `colleges` ADD COLUMN `deleted_at` DATETIME NULL DEFAULT NULL', 'DO 0');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'teams' AND COLUMN_NAME = 'deleted_at') = 0, 'ALTER TABLE `teams` ADD COLUMN `deleted_at` DATETIME NULL DEFAULT NULL', 'DO 0');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'projects' AND COLUMN_NAME = 'team_id') = 0, 'ALTER TABLE `projects` ADD COLUMN `team_id` INT NULL', 'DO 0');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'projects' AND COLUMN_NAME = 'deleted_at') = 0, 'ALTER TABLE `projects` ADD COLUMN `deleted_at` DATETIME NULL DEFAULT NULL', 'DO 0');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Ensure users.status ENUM includes 'disabled' for admin student toggle
ALTER TABLE users
  MODIFY COLUMN status ENUM('pending','approved','active','completed','rejected','disabled') NOT NULL DEFAULT 'pending';

-- High-Concurrency Performance Indexes (MySQL CLI & phpMyAdmin safe, idempotent)
SET @idx = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND INDEX_NAME = 'idx_users_del_role_status') = 0, 'CREATE INDEX idx_users_del_role_status ON users (deleted_at, role, status)', 'DO 0');
PREPARE stmt FROM @idx; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND INDEX_NAME = 'idx_users_created') = 0, 'CREATE INDEX idx_users_created ON users (created_at)', 'DO 0');
PREPARE stmt FROM @idx; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'domains' AND INDEX_NAME = 'idx_domains_active_del') = 0, 'CREATE INDEX idx_domains_active_del ON domains (active, deleted_at)', 'DO 0');
PREPARE stmt FROM @idx; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'batches' AND INDEX_NAME = 'idx_batches_reg_open') = 0, 'CREATE INDEX idx_batches_reg_open ON batches (registration_open, status, deleted_at, start_date)', 'DO 0');
PREPARE stmt FROM @idx; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'colleges' AND INDEX_NAME = 'idx_colleges_active_del') = 0, 'CREATE INDEX idx_colleges_active_del ON colleges (active, deleted_at, city)', 'DO 0');
PREPARE stmt FROM @idx; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'student_profiles' AND INDEX_NAME = 'idx_sp_req_batch') = 0, 'CREATE INDEX idx_sp_req_batch ON student_profiles (requested_batch_id)', 'DO 0');
PREPARE stmt FROM @idx; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'student_profiles' AND INDEX_NAME = 'idx_sp_pref_domain') = 0, 'CREATE INDEX idx_sp_pref_domain ON student_profiles (preferred_domain_id)', 'DO 0');
PREPARE stmt FROM @idx; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'student_profiles' AND INDEX_NAME = 'idx_sp_college') = 0, 'CREATE INDEX idx_sp_college ON student_profiles (college(100))', 'DO 0');
PREPARE stmt FROM @idx; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'letters' AND INDEX_NAME = 'idx_letters_student_del') = 0, 'CREATE INDEX idx_letters_student_del ON letters (student_id, deleted_at)', 'DO 0');
PREPARE stmt FROM @idx; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'notifications' AND INDEX_NAME = 'idx_notif_user_created') = 0, 'CREATE INDEX idx_notif_user_created ON notifications (user_id, created_at)', 'DO 0');
PREPARE stmt FROM @idx; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'attendance_sessions' AND INDEX_NAME = 'idx_att_sess_live') = 0, 'CREATE INDEX idx_att_sess_live ON attendance_sessions (batch_id, is_active, open_from, open_to)', 'DO 0');
PREPARE stmt FROM @idx; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tasks' AND INDEX_NAME = 'idx_tasks_del') = 0, 'CREATE INDEX idx_tasks_del ON tasks (deleted_at, batch_id, domain_id)', 'DO 0');
PREPARE stmt FROM @idx; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND INDEX_NAME = 'idx_ann_del_created') = 0, 'CREATE INDEX idx_ann_del_created ON announcements (deleted_at, created_at)', 'DO 0');
PREPARE stmt FROM @idx; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'support_queries' AND INDEX_NAME = 'idx_sq_del_status') = 0, 'CREATE INDEX idx_sq_del_status ON support_queries (deleted_at, status)', 'DO 0');
PREPARE stmt FROM @idx; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'teams' AND INDEX_NAME = 'idx_teams_del_batch') = 0, 'CREATE INDEX idx_teams_del_batch ON teams (deleted_at, batch_id)', 'DO 0');
PREPARE stmt FROM @idx; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx = IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'projects' AND INDEX_NAME = 'idx_proj_del_team') = 0, 'CREATE INDEX idx_proj_del_team ON projects (deleted_at, team_id, batch_id)', 'DO 0');
PREPARE stmt FROM @idx; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ============================================================================
-- PART 2: UPDATE OFFICIAL COMPANY BRANDING, DUAL DIRECTORS & LETTER TEMPLATES
-- ============================================================================

INSERT INTO company_settings (
  id, company_name, tagline, address, email, phone, website,
  logo_path, letterhead_path, signature_path, signature2_path, stamp_path,
  signatory_name, signatory_designation,
  signatory2_name, signatory2_designation,
  min_attendance_percent, default_attendance_window_mins, ref_format, qr_verification_enabled
) VALUES (
  1,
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
  75,
  10,
  '{PREFIX}/{YEAR}/{SEQ}',
  1
)
ON DUPLICATE KEY UPDATE
  company_name = COALESCE(NULLIF(company_name, ''), VALUES(company_name)),
  tagline = COALESCE(NULLIF(tagline, ''), VALUES(tagline)),
  address = 'Swami Samarth Society, F-14, Sai Chowk, Pashan Sus-road, Pune 411021 | Branch: Ahilyanagar, MH',
  email = 'info@kairoedge.com',
  phone = '+91 7083642355',
  website = COALESCE(NULLIF(website, ''), 'https://kairoedge.com'),
  logo_path = COALESCE(NULLIF(logo_path, ''), '/uploads/company/kairoedge-logo-wide.jpg'),
  letterhead_path = COALESCE(NULLIF(letterhead_path, ''), '/uploads/company/kairoedge-letterhead.jpg'),
  signature_path = COALESCE(NULLIF(signature_path, ''), '/uploads/company/director1-signature.png'),
  signature2_path = COALESCE(NULLIF(signature2_path, ''), '/uploads/company/director2-signature.png'),
  stamp_path = COALESCE(NULLIF(stamp_path, ''), '/uploads/company/kairoedge-stamp.png'),
  signatory_name = COALESCE(NULLIF(signatory_name, ''), 'Chetan Muli'),
  signatory_designation = COALESCE(NULLIF(signatory_designation, ''), 'Director & CEO'),
  signatory2_name = COALESCE(NULLIF(signatory2_name, ''), 'Tejas Walunjkar'),
  signatory2_designation = COALESCE(NULLIF(signatory2_designation, ''), 'Director & CTO'),
  default_attendance_window_mins = 10;

INSERT IGNORE INTO letter_templates (type, subject, body_html) VALUES
('offer', 'Internship Offer Letter — {domain} ({ref_no})',
'Dear {name},\n\nFollowing our evaluation and selection process, we are pleased to extend an official offer to join {company_name} as an Intern in the {domain} track under our {internship_type} program, commencing on {start_date}.\n\nDuring your {duration} internship tenure, you will collaborate with our engineering mentors on structured project modules, technical deliverables, daily attendance sessions, and team reviews.\n\nPlease sign in to the KairoEdge IMS portal to confirm your onboarding and access your assigned tasks. We look forward to welcoming you to {company_name}.'),
('joining', 'Internship Joining Confirmation Letter ({ref_no})',
'To Whomsoever It May Concern,\n\nThis is to formally confirm that {name}, a student of {college} ({course}), has officially joined {company_name} for our {duration} {internship_type} program in the {domain} domain, starting on {start_date}.\n\nThe intern has completed all onboarding formalities and is actively participating in mentor-guided project sprints, deliverables, and regular attendance tracking at our organization.\n\nThis letter is issued upon request for official academic and institutional record purposes.'),
('completion', 'Certificate of Internship Completion — {domain} ({ref_no})',
'This is to formally certify that {name}, a student of {college} ({course}), has successfully completed the {duration} {internship_type} program in the {domain} domain at {company_name}, having commenced on {start_date}.\n\nDuring this corporate engagement, {name} worked closely with our engineering leadership and technical mentors across production-oriented project sprints, architecture reviews, collaborative team deliverables, and structured attendance evaluations, consistently demonstrating technical proficiency, accountability, and professional conduct.\n\nWe commend {name} on their dedicated contribution and extend our best wishes for continued excellence and success in all future career and academic endeavors.');

-- Update existing templates if they still contain old placeholders (Assigned Batch / Expected Completion / end_date)
UPDATE letter_templates
SET subject = 'Internship Offer Letter — {domain} ({ref_no})',
    body_html = 'Dear {name},\n\nFollowing our evaluation and selection process, we are pleased to extend an official offer to join {company_name} as an Intern in the {domain} track under our {internship_type} program, commencing on {start_date}.\n\nDuring your {duration} internship tenure, you will collaborate with our engineering mentors on structured project modules, technical deliverables, daily attendance sessions, and team reviews.\n\nPlease sign in to the KairoEdge IMS portal to confirm your onboarding and access your assigned tasks. We look forward to welcoming you to {company_name}.'
WHERE type = 'offer'
  AND (body_html LIKE '%Assigned Batch%' OR body_html LIKE '%Expected Completion%' OR body_html LIKE '%Batch Code%' OR body_html LIKE '%to {end_date}%' OR body_html LIKE '%selection review%');

UPDATE letter_templates
SET subject = 'Internship Joining Confirmation Letter ({ref_no})',
    body_html = 'To Whomsoever It May Concern,\n\nThis is to formally confirm that {name}, a student of {college} ({course}), has officially joined {company_name} for our {duration} {internship_type} program in the {domain} domain, starting on {start_date}.\n\nThe intern has completed all onboarding formalities and is actively participating in mentor-guided project sprints, deliverables, and regular attendance tracking at our organization.\n\nThis letter is issued upon request for official academic and institutional record purposes.'
WHERE type = 'joining'
  AND (body_html LIKE '%Assigned Batch%' OR body_html LIKE '%Expected Completion%' OR body_html LIKE '%Batch Code%' OR body_html LIKE '%to {end_date}%');

UPDATE letter_templates
SET subject = 'Certificate of Internship Completion — {domain} ({ref_no})',
    body_html = 'This is to formally certify that {name}, a student of {college} ({course}), has successfully completed the {duration} {internship_type} program in the {domain} domain at {company_name}, having commenced on {start_date}.\n\nDuring this corporate engagement, {name} worked closely with our engineering leadership and technical mentors across production-oriented project sprints, architecture reviews, collaborative team deliverables, and structured attendance evaluations, consistently demonstrating technical proficiency, accountability, and professional conduct.\n\nWe commend {name} on their dedicated contribution and extend our best wishes for continued excellence and success in all future career and academic endeavors.'
WHERE type = 'completion'
  AND (body_html LIKE '%Assigned Batch%' OR body_html LIKE '%Expected Completion%' OR body_html LIKE '%Batch Code%' OR body_html LIKE '%to {end_date}%' OR body_html LIKE '%proudly certify%');

-- Ensure the 12 core technology domains exist
INSERT IGNORE INTO domains (name, description, active) VALUES
('Full Stack Development', 'End-to-end web engineering with modern frontend, backend, and SQL/NoSQL databases', 1),
('Frontend (React / Angular)', 'Component-driven UI engineering, state management, and responsive design', 1),
('Backend (Java / Node / Python)', 'REST/GraphQL APIs, authentication, databases, and scalable microservices', 1),
('Cloud Computing (AWS / Azure)', 'Cloud infrastructure, IAM, serverless, networking, and managed deployments', 1),
('DevOps', 'CI/CD pipelines, Docker, Kubernetes, monitoring, and infrastructure automation', 1),
('Data Science / Analytics', 'Data cleaning, visualization, statistical modeling, and BI dashboards', 1),
('AI / Machine Learning', 'Supervised/unsupervised ML, NLP, LLM workflows, and model deployment', 1),
('Cyber Security', 'Application security, vulnerability assessment, IAM, and compliance audits', 1),
('UI/UX Design', 'User research, wireframing, Figma design systems, and clickable prototypes', 1),
('Mobile App Development', 'Cross-platform Android/iOS engineering with React Native or Flutter', 1),
('Software Testing / QA', 'Manual and automated testing, API testing, and CI quality gates', 1),
('Digital Marketing / HR', 'Growth campaigns, SEO/SEM analytics, talent operations, and coordination', 1);

-- ============================================================================
-- PART 3: CLEAN ALL DEMO / STUDENT / INTERNSHIP / TRANSACTIONAL DATA
-- Note: Preserves master setup (domains, colleges, company_settings, letter_templates)
-- ============================================================================

TRUNCATE TABLE project_members;
TRUNCATE TABLE projects;
TRUNCATE TABLE team_members;
TRUNCATE TABLE teams;
TRUNCATE TABLE attendance_records;
TRUNCATE TABLE attendance_sessions;
TRUNCATE TABLE task_submissions;
TRUNCATE TABLE tasks;
TRUNCATE TABLE demos;
TRUNCATE TABLE letters;
TRUNCATE TABLE announcements;
TRUNCATE TABLE support_queries;
TRUNCATE TABLE notifications;
TRUNCATE TABLE audit_logs;
TRUNCATE TABLE backups;
TRUNCATE TABLE batch_domains;
TRUNCATE TABLE batches;
TRUNCATE TABLE student_profiles;

-- Remove all demo students, demo teachers, and old/demo admins, keeping ONLY the production Super Admin
DELETE FROM users WHERE email <> 'kairoedgetechnologies@gmail.com';

-- ============================================================================
-- PART 4: CREATE / UPDATE PRODUCTION SUPER ADMIN ACCOUNT
-- Email:    kairoedgetechnologies@gmail.com
-- Password: Kairoedge$123
-- Hash:     $2a$10$Zbc4jevMvs7taOtR3f0Vzu.8F34oR7df.wvKs4b./Iq6ZWGm9fYRe
-- (You can create additional Admins and Teachers from Super Admin / Admin UI)
-- ============================================================================

INSERT INTO users (
  role, name, email, mobile, password_hash, status, designation, department, bio, deleted_at
) VALUES (
  'super_admin',
  'KairoEdge Super Admin',
  'kairoedgetechnologies@gmail.com',
  '+917083642355',
  '$2a$10$Zbc4jevMvs7taOtR3f0Vzu.8F34oR7df.wvKs4b./Iq6ZWGm9fYRe',
  'active',
  'Director & Super Admin',
  'Executive Engineering',
  'Primary Super Administrator account for KairoEdge Technologies Private Limited.',
  NULL
)
ON DUPLICATE KEY UPDATE
  role = 'super_admin',
  password_hash = '$2a$10$Zbc4jevMvs7taOtR3f0Vzu.8F34oR7df.wvKs4b./Iq6ZWGm9fYRe',
  status = 'active',
  deleted_at = NULL;

SET FOREIGN_KEY_CHECKS = 1;

-- ============================================================================
-- PART 5: POST-CLEANUP VERIFICATION QUERIES
-- ============================================================================

SELECT id, role, name, email, mobile, status FROM users;

SELECT
  (SELECT COUNT(*) FROM users) AS total_users,
  (SELECT COUNT(*) FROM student_profiles) AS total_students,
  (SELECT COUNT(*) FROM batches) AS total_internships,
  (SELECT COUNT(*) FROM tasks) AS total_tasks,
  (SELECT COUNT(*) FROM attendance_sessions) AS total_attendance_sessions,
  (SELECT COUNT(*) FROM letters) AS total_letters,
  (SELECT COUNT(*) FROM teams) AS total_teams,
  (SELECT COUNT(*) FROM projects) AS total_projects,
  (SELECT COUNT(*) FROM domains) AS preserved_domains,
  (SELECT COUNT(*) FROM colleges) AS preserved_colleges;

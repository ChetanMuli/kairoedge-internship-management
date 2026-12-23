-- Fees & Receipts Module Migration (idempotent; also auto-executed by backend schema.js on startup)
SET @db := DATABASE();

SET @q1 := (SELECT IF(
  EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='batches' AND COLUMN_NAME='original_fee'),
  'SELECT 1',
  'ALTER TABLE batches ADD COLUMN original_fee DECIMAL(10,2) NOT NULL DEFAULT 0.00'
));
PREPARE s1 FROM @q1; EXECUTE s1; DEALLOCATE PREPARE s1;

SET @q2 := (SELECT IF(
  EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='batches' AND COLUMN_NAME='default_fee'),
  'SELECT 1',
  'ALTER TABLE batches ADD COLUMN default_fee DECIMAL(10,2) NOT NULL DEFAULT 0.00'
));
PREPARE s2 FROM @q2; EXECUTE s2; DEALLOCATE PREPARE s2;

SET @q3 := (SELECT IF(
  EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='student_profiles' AND COLUMN_NAME='custom_original_fee'),
  'SELECT 1',
  'ALTER TABLE student_profiles ADD COLUMN custom_original_fee DECIMAL(10,2) NULL DEFAULT NULL'
));
PREPARE s3 FROM @q3; EXECUTE s3; DEALLOCATE PREPARE s3;

SET @q4 := (SELECT IF(
  EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='student_profiles' AND COLUMN_NAME='custom_fee'),
  'SELECT 1',
  'ALTER TABLE student_profiles ADD COLUMN custom_fee DECIMAL(10,2) NULL DEFAULT NULL'
));
PREPARE s4 FROM @q4; EXECUTE s4; DEALLOCATE PREPARE s4;

SET @q5 := (SELECT IF(
  EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='student_profiles' AND COLUMN_NAME='is_free'),
  'SELECT 1',
  'ALTER TABLE student_profiles ADD COLUMN is_free TINYINT(1) NOT NULL DEFAULT 0'
));
PREPARE s5 FROM @q5; EXECUTE s5; DEALLOCATE PREPARE s5;

SET @q6 := (SELECT IF(
  EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='student_profiles' AND COLUMN_NAME='fee_note'),
  'SELECT 1',
  'ALTER TABLE student_profiles ADD COLUMN fee_note VARCHAR(150) NULL DEFAULT NULL'
));
PREPARE s6 FROM @q6; EXECUTE s6; DEALLOCATE PREPARE s6;

SET @q7 := (SELECT IF(
  EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='student_profiles' AND COLUMN_NAME='fee_group_id'),
  'SELECT 1',
  'ALTER TABLE student_profiles ADD COLUMN fee_group_id INT NULL DEFAULT NULL'
));
PREPARE s7 FROM @q7; EXECUTE s7; DEALLOCATE PREPARE s7;

CREATE TABLE IF NOT EXISTS fee_groups (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS fee_payments (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Fees & Receipts Module Migration (idempotent; also auto-executed by backend schema.js on startup)
SET @db := DATABASE();

SET @q1 := (SELECT IF(
  EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='batches' AND COLUMN_NAME='default_fee'),
  'SELECT 1',
  'ALTER TABLE batches ADD COLUMN default_fee DECIMAL(10,2) NOT NULL DEFAULT 0.00'
));
PREPARE s1 FROM @q1; EXECUTE s1; DEALLOCATE PREPARE s1;

SET @q2 := (SELECT IF(
  EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='student_profiles' AND COLUMN_NAME='custom_fee'),
  'SELECT 1',
  'ALTER TABLE student_profiles ADD COLUMN custom_fee DECIMAL(10,2) NULL DEFAULT NULL'
));
PREPARE s2 FROM @q2; EXECUTE s2; DEALLOCATE PREPARE s2;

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

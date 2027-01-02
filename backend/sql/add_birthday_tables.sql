-- Birthdays Module Migration (idempotent; also auto-executed on backend startup via schema.js & seed.js)
SET @db := DATABASE();

-- 1. Add optional dob column on users if not already present
SET @q1 := (SELECT IF(
  EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='users' AND COLUMN_NAME='dob'),
  'SELECT 1',
  'ALTER TABLE users ADD COLUMN dob DATE NULL DEFAULT NULL'
));
PREPARE s1 FROM @q1; EXECUTE s1; DEALLOCATE PREPARE s1;

-- 2. Dedicated Birthdays Directory table
CREATE TABLE IF NOT EXISTS birthdays (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Dedicated Birthday Wishes Log table (WhatsApp & In-App Portal)
CREATE TABLE IF NOT EXISTS birthday_wishes (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Backfill birthdays table from any existing users.dob values
INSERT IGNORE INTO birthdays (student_id, dob, birth_month, birth_day, whatsapp_mobile)
SELECT id, dob, MONTH(dob), DAY(dob), mobile
FROM users
WHERE dob IS NOT NULL AND deleted_at IS NULL;

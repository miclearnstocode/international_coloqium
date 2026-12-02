-- Allow both values while migrating existing accounts.
ALTER TABLE users
  MODIFY COLUMN role ENUM('user', 'staff', 'admin', 'evaluator', 'master') NOT NULL DEFAULT 'user';

UPDATE users SET role = 'master' WHERE role = 'staff';

ALTER TABLE users
  MODIFY COLUMN role ENUM('user', 'master', 'admin', 'evaluator') NOT NULL DEFAULT 'user';

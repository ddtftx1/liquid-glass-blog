-- 老库升级：users 加邮箱 / 第三方登录字段，新建邮箱验证码表
-- npx wrangler d1 execute blog-comments --remote --file=db/migrate-2026-12-email.sql

ALTER TABLE users ADD COLUMN email TEXT;
ALTER TABLE users ADD COLUMN email_key TEXT;
ALTER TABLE users ADD COLUMN provider TEXT NOT NULL DEFAULT 'email';
ALTER TABLE users ADD COLUMN provider_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users(email_key);

CREATE TABLE IF NOT EXISTS email_codes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email_key TEXT NOT NULL,
  code TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  used INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_email_codes_key ON email_codes(email_key, id);

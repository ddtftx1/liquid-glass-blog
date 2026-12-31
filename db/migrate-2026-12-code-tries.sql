-- 邮箱验证码加尝试次数：同一条验证码错 5 次就作废（防 6 位数字被穷举）
-- npx wrangler d1 execute blog-comments --remote --file=db/migrate-2026-12-code-tries.sql

ALTER TABLE email_codes ADD COLUMN tries INTEGER NOT NULL DEFAULT 0;

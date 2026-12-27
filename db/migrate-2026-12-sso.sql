-- 跨域名登录同步（一次性票据，一次性使用，2 分钟过期）
-- npx wrangler d1 execute blog-comments --remote --file=db/migrate-2026-12-sso.sql

CREATE TABLE IF NOT EXISTS sso_tickets (
  ticket TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  used INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

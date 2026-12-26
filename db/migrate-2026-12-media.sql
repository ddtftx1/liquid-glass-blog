-- 后台封面图（D1 media 表）：/admin 上传的封面 base64 存这
-- npx wrangler d1 execute blog-comments --remote --file=db/migrate-2026-12-media.sql

CREATE TABLE IF NOT EXISTS media (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT '',
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  data TEXT NOT NULL,
  created_at TEXT NOT NULL
);

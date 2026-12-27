-- 后台说说（D1 talks 表）：/admin 写的短动态，和 content/talks.json 里的构建期说说合并展示
-- npx wrangler d1 execute blog-comments --remote --file=db/migrate-2026-12-talks.sql

CREATE TABLE IF NOT EXISTS talks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  text TEXT NOT NULL,
  tags TEXT NOT NULL DEFAULT '[]',
  author TEXT NOT NULL DEFAULT '',
  date TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

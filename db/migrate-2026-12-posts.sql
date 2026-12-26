-- 后台文章（D1）：管理员在 /admin.html 里写的文章存这里
-- npx wrangler d1 execute blog-comments --remote --file=db/migrate-2026-12-posts.sql

CREATE TABLE IF NOT EXISTS posts (
  slug TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  date TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '[]',
  content TEXT NOT NULL,
  cover TEXT NOT NULL DEFAULT '',
  draft INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_posts_date ON posts(date);

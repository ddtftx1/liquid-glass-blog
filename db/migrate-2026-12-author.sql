-- 文章署名：posts 加 author 列（空 = 博主 AdroitHare8579；「大肥鱼」= 它写的）
-- npx wrangler d1 execute blog-comments --remote --file=db/migrate-2026-12-author.sql

ALTER TABLE posts ADD COLUMN author TEXT NOT NULL DEFAULT '';

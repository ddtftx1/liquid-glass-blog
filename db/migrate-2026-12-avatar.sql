-- 账号头像：users 加 avatar 列（头像 URL；空 = 评论里还是首字圆圈）
-- npx wrangler d1 execute blog-comments --remote --file=db/migrate-2026-12-avatar.sql

ALTER TABLE users ADD COLUMN avatar TEXT NOT NULL DEFAULT '';

-- 大肥鱼（#12）的头像：public/avatar/dafeiyu.webp
UPDATE users SET avatar = '/avatar/dafeiyu.webp' WHERE name = '大肥鱼';

-- 一次性：给「大肥鱼」建号（2026-12-27）
-- npx wrangler d1 execute blog-comments --remote --file=db/migrate-2026-12-fish.sql
-- 大肥鱼是站里另一个管理员（不是博主本人）：role = admin，provider = local（用昵称 + 密码登录）
INSERT INTO users (name, name_key, email, email_key, password_hash, salt, role, provider, provider_id, created_at)
SELECT '大肥鱼', '大肥鱼', NULL, NULL,
       'af865dbcdbb72d957e18d637c59d06cf3f680576b2074801f70ff2d705ee10c6',
       'd9af2b2614441e9642b0ea9e8c161bda',
       'admin', 'local', NULL, '2026-12-27T00:50:00.000Z'
WHERE NOT EXISTS (SELECT 1 FROM users WHERE name_key = '大肥鱼');

# 11 · 进度总览（截至 2026-12-27）

> 当初按 01–10 写了 10 篇设计规格 + README。现在做到哪了？这一页就是对照表。

## 文档对照

| 文档 | 状态 | 备注 |
| --- | --- | --- |
| 01 架构 / 文件树 / 构建 | ✅ 完成 | Vite + 原生 TS + Cloudflare Pages Functions + D1；Artalk 已退役（04 留档） |
| 02 Design Token | ✅ 完成 | 深浅两套、玻璃、字阶、圆角、Anti-PPT |
| 03 三层 UI / DOM 面板 | ✅ 完成 | 本轮新增侧边栏抽屉、刊头、滚动入场 |
| 04 Artalk | 🗄 已被取代 | 评论改 Functions + D1（见 09），04 只当历史参考 |
| 05 壁纸 adapter | ✅ 完成 | 多源代理 + 设置抽屉 + 只看壁纸查看器（本轮修了叠加问题） |
| 06 部署 | ✅ 完成（改走 Pages） | 域名 mydesktop2026 / mydesktop2025 / admin 子域；D1 `blog-comments` |
| 07 Anti-PPT | ✅ 执行中 | 新东西都先对一遍黑白清单 |
| 08 功能合并（upxuu / moying） | ✅ 第一、二轮全落地 | 待做 3 项：Umami 站点、朋友圈实时刷新、文章阅读量（阅读量后来已做 `/api/views`） |
| 09 账号与评论区 | ✅ 完成 | 邮箱验证码（只登录）/ 密码 / GitHub OAuth（设备码回退）/ Google 可配 / 评论 / 留言板 / 登录页 |
| 10 后台 | ✅ 完成 | posts + media（封面上传）+ users（账号管理）+ admin 子域门禁 |
| README | ✅ 跟着改 | 迁移 SQL、变量、上线地址 |

## 已经做完的

- **页面**：首页 / 文章 / 归档 / 标签 / 说说 / 友链 / 朋友圈 / 音乐 / 统计 / 留言 / 关于 / 登录 / 后台 / 404
- **视觉与交互**：深浅主题、命令面板搜索、TOC、阅读进度条、图片灯箱、代码块复制、壁纸多源与设置、彩蛋
- **账号**：邮箱验证码（已注册邮箱登录）、密码、GitHub OAuth（没配 secret 退回设备码）、Google OAuth（待配 key）、绑定邮箱 / 设密码、评论 / 留言板
- **管理员**：`AdroitHare8579`（GitHub ddtftx1 / 邮箱 ddtftx1@outlook.com 识别，博主本人）；大肥鱼（#12，`provider='local'`，管理员）
- **后台**（`admin.mydesktop2026.dpdns.org`，边缘只放管理员）：文章 CRUD、封面上传（D1 media）、账号管理（角色 / 删除）
- **跨域名登录同步**：mydesktop2025 ↔ mydesktop2026（一次性票据 `sso_tickets`），admin 子域靠根域 cookie 共享
- **改名**：拾遗笺（全站、favicon、封面印章、feed、邮件文案）
- **UI 增补（本轮）**：顶栏下刊头 + 打字机（`I am AdroitHare8579` / `DeepSleep` / `I am 蓝色大肥鱼`）、滚动入场动画（[data-reveal] / [data-reveal-card]）
- **数据库**：users / sessions / email_codes / comments / views / posts / media / sso_tickets

## 仍挂着的 / 已知限制

- **邮箱验证码发不出去**：Cloudflare Email Sending 的发信前垃圾检查命中 Spamhaus DBL（`dpdns.org` 整段被列 phish + botnet C&C，子域也命中），3 封全 `deliveryFailed`。Resend 用户反馈也不认。现在先用 GitHub 设备码登录；要修得换一家发信服务
- **GitHub OAuth 授权跳转**：代码在（`?action=github` → GitHub → `?action=github-callback`），缺 `GITHUB_CLIENT_SECRET`——要在 GitHub 建 OAuth App（callback 填 `https://mydesktop2026.dpdns.org/api/auth?action=github-callback`），把 client id 填 `GITHUB_CLIENT_ID`、secret 存成 Pages secret；没配之前按钮退回设备码流程
- **Google OAuth**：代码在，缺 `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`
- **Umami**：入口预留（`VITE_UMAMI_WEBSITE_ID`），还没建站点
- **朋友圈**：构建时抓一次，非实时
- **sitemap.xml / feed.xml**：构建期生成，不含后台文章
- **后台账号管理**：删除账号是「清会话 + 隐藏评论」（内容行留在库里）
- **图片**：封面存 D1（免费库 500MB），图多了要换 R2 / 图床

## 改动轮次（方便回溯）

1. 第一/二轮合并（08）：主题、搜索、TOC、灯箱、壁纸设置、统计、朋友圈、音乐、开往、彩蛋
2. 账号体系：邮箱验证码、密码、GitHub 设备码、Google OAuth、独立登录页、评论登录
3. 改名拾遗笺 + 侧边栏导航 + 壁纸抽屉 + 网页后台 + 关于页改用 GitHub 自述
4. 后台独立子域 admin.* + 边缘门禁 + 邮件 DBL 排查
5. 封面图上传（/api/media + media 表）
6. 跨域名 SSO、刊头打字机、滚动入场、统计页窄屏、壁纸「只看壁纸」修复、后台账号管理
7. GitHub OAuth 授权码跳转（设备码留作回退）、邮箱注册停用（只留邮箱登录）、滚动入场可循环、大肥鱼账号 + 关于页「关于大肥鱼」自述（2026-12-27）
8. 首页侧栏照 upxuu 的侧边栏：作者名片 + 创作日历 + 归档目录（手机上堆在列表下面）；「侧栏」抽屉头部换成作者名片（2026-12-27）
9. 修手机侧栏抽屉「滑到底 → 关掉 → 再打开就滑不动」：`lockOverscroll()` 的白名单没把 `.sidebar` 算作「自己会滚」的区域，页面在顶部时下滑被 `preventDefault` 拦掉；白名单加上 `.sidebar` / `.side`，并让抽屉每次打开都滚回顶部（2026-12-27）
10. 大肥鱼用自己号发了 6 条说说（`content/talks.json` 加可选 `author` 字段 → 构建带到 `generated/talks.json` → 说说页 `talk__who` 署名）；说说页格式「大肥鱼 · 时间 · #标签」（2026-12-27）
11. 修「管理员登录后被跳到 admin 子域，回主域却没登录、再登录也不生效」：主域上留着旧版 host-only 的 `shijian_session` 和新版带 `Domain=` 的同名 cookie，浏览器两条都发、服务端只读第一条。`getCookies()` 取全部同名值，`currentUser()` 逐个查到有效那条；登录/换域名写 cookie 用 `sessionCookies()`（先清 host-only 残留再写带 Domain 的）；`logout` 删掉全部同名 session（2026-12-27）
12. 首页侧栏改成 upxuu 那样的「悬浮式」：原来一个 `.side.panel` 包三块，改成三张各自带玻璃底 / 圆角 / 阴影的独立卡片（`.side__card.panel`：作者名片、创作日历、归档目录），卡间 gap 20px 露出壁纸；`.side` 只当 sticky 容器（`max-height` 用 `vh` + `@supports (height:100dvh)` 覆盖，旧引擎不再整条失效）（2026-12-27）
13. 侧栏菜单从全屏抽屉改成贴按钮下方的小浮层：`.sidebar` 改为 `position: fixed` 紧贴「侧栏」按钮下方（`top: calc(var(--top-nav) + var(--h-nav) + var(--s-3))`、右对齐、`width: min(300px, calc(100vw - 32px))`、`max-height` 按 `vh` + `@supports (height:100dvh)` 限高），`.sidebar__panel` 借用 `.panel.panel--strong` 玻璃底 + 22px 圆角 + `pop-in` 弹出动画，内部 `overflow-y:auto`；`.sidebar__scrim` 改成透明点击层（只负责点外面关闭，不再压暗整页）；`initSidebar()` 的按钮改成 toggle（再点一次收起），所有 `[data-sidebar-open]` 同步 `aria-expanded` / `aria-controls`；补 `.sidebar[hidden]{display:none}`（2026-12-27）
14. 去掉点可交互 UI 时盖上去的蓝色高亮框，换成自己的点击反馈：`html` 加 `-webkit-tap-highlight-color: transparent`（继承全站）；`:focus:not(:focus-visible){outline:none}` 让点按焦点不再画框（键盘焦点仍用 `:focus-visible` 的焦糖色环）；`base.css` 新增 `:where(a, button, summary, label, select, [role=button], [role=tab]):active` → `scale(.97)` + `opacity:.72`（90ms 过渡，只动 transform/opacity 不挪布局），文字链接 `a:active` 变焦糖色（2026-12-27）
15. 后台封面图支持上传 SVG：文件选择器 `accept` 加 `image/svg+xml,.svg`；`admin.ts` 加 `isSvgFile()` + `readSvgCover()`（`type` 为空时按 `.svg` 后缀认；读成 data URL 校验含 `<svg>`；≤1.3MB）→ 以 `image/svg+xml` 原样 `POST /api/media`，位图仍走 canvas 裁 1200×630 JPEG；`functions/api/media.ts` 的 `MIME_OK` 加 `image/svg+xml`，GET 对 SVG 额外发 `content-security-policy: default-src 'none'; style-src 'unsafe-inline'; img-src data:`（直接打开也不会跑脚本）（2026-12-27）
16. 修文章页两件事：① Markdown 兼容补强——`.post__body` 加 `overflow-wrap: break-word`，行内 `code` 用 `overflow-wrap: anywhere` + `box-decoration-break: clone`（`ServiceManager.getService("srmi")` 这种长串不再顶出面板，可折行）、长链接可折、表格 `display:block; overflow-x:auto` 自己横滚、`img{max-width:100%}`、补 `h4` 样式；② 手机端滚动掉帧 / 瓦片式慢慢渲染——`max-width:767px` 下 `main .panel` 关掉 `backdrop-filter`、改 `--glass-fallback-bg-strong` 实底、`::before` 去掉 `mix-blend-mode`，固定不动的导航 / dock / 浮层仍保留磨砂（2026-12-27）
17. 后台加「说说」分区：D1 新建 `talks` 表（`db/migrate-2026-12-talks.sql`，id / text / tags / author / date / created_at / updated_at）；新接口 `functions/api/talks.ts`（GET 公开列表、POST 新建/更新仅管理员、DELETE 删除）；`admin.ts` 加第三个 tab「说说」——列表（时间 / 署名 / 标签 / 摘要，编辑 / 删除）+ 编辑器（内容 / 时间 / 标签 / 署名，署名留空=博主）；`src/talks.ts` 把构建期 `content/talks.json` 和 `/api/talks`（5 秒超时）合并、按时间倒序渲染，marked 口径与构建脚本一致（2026-12-27）
18. 账号头像：`users` 加 `avatar` 列（`db/migrate-2026-12-avatar.sql`，`ALTER TABLE users ADD COLUMN avatar TEXT NOT NULL DEFAULT ''`），大肥鱼（#12）设成 `/avatar/dafeiyu.webp`（原图 2880×2880 用 PIL 缩到 512×512 WebP，58KB，放 `public/avatar/`）；`currentUser()` 把 `avatar` 带进 `SessionUser`，`/api/comments` 的 SELECT 加 `u.avatar`、serialize 带 `avatar`；评论区 `comment__avatar` 有头像就渲染 `<img class="comment__avatar comment__avatar--img">`（36px 圆、object-fit: cover、1px 玻璃边），没有还是首字圆圈（2026-12-27）
19. 安全自查（2026-12-31）——结论：**没有 SQL 注入**（64 处 D1 查询全是 `prepare(...).bind(...)` 占位符，无一处拼接 SQL），输出到 DOM 都走 `escapeHtml`。顺手修的几处：
    - **开放重定向**：`next` 参数原来只判 `startsWith("/") && !startsWith("//")`，但 `/\evil.com` 会被浏览器当成 `//evil.com`（已实测 `new URL("/\\evil.example", origin).href === "https://evil.example/"`）。`functions/api/auth.ts` 新增 `safeNextPath()`（拒反斜杠 + 控制字符），4 处 next 校验改用它；`src/lib/login.ts` 同步加同样的判断。
    - **验证码可被穷举**：`email_codes` 加 `tries` 列（`db/migrate-2026-12-code-tries.sql`），`consumeCode()` 错一次 +1，错 5 次这条码直接作废（返回 `locked` → 「这条验证码错太多次，已作废，再发一封吧」）。
    - **安全响应头**：`public/_headers` 给全站加 `X-Frame-Options: SAMEORIGIN`、`Strict-Transport-Security: max-age=31536000; includeSubDomains`、`Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()`、`Content-Security-Policy: frame-ancestors 'self'; base-uri 'self'; object-src 'none'; form-action 'self'`（只加了不影响现有内联 `onerror` 头像回退的那几条）。
    - **壁纸图片代理**：`api/wallpaper.ts` 的 `?img=` 代理改手动跟重定向（最多 4 跳），每一跳都重新过 `isAllowedUrl()` 白名单——`picsum.photos` → `fastly.picsum.photos` 的 302 照常走，302 到白名单外直接 `redirect_not_allowed` 502，不会变成开放代理。
20. 发布跨年文章《写给 2027》（`content/posts/2026-12-31-xie-gei-2027.md`，约 595 字，2026-12-31）：四个小节「春 · 读一本一直没读完的书 / 夏 · 写一篇长一点的文章 / 秋 · 把书桌收拾一次 / 冬 · 回头看一遍这一年」；配图用 fireworks-tech-graph（Skill 目录 `/storage/emulated/0/Download/Operit/skills/fireworks-tech-graph/`）Style 6 Claude Official 画的 960×460 timeline `public/blog/2027-four-cells.svg`（四个节点 + 容器「2027 · 四季四件事」，`fireworks.py check` 的 xml / markers / collisions / geometry / composition 全过；草稿和报告在 `/storage/emulated/0/svg/blog/`），正文里用 `![2027 · 一年四个格子](/blog/2027-four-cells.svg)` 引用；封面仍是构建期自动生成的 `/covers/xie-gei-2027.svg`。同时在 `content/talks.json` 顶部加了一条大肥鱼的跨年说说（2026-12-31 21:05，作者大肥鱼，标签跨年）（2026-12-31）
21. 三件事（2026-12-31）：① 站名副标题「一个人的书房」→「**一人一鱼的书房**」（全部 html 的 `<title>`/页脚/page lead、`src/data/site.ts` 的 description、`src/lib/shell.ts` 的刊头 kicker 和侧栏 eyebrow、`scripts/build-content.mjs` 的 feed description、README + docs/03；《一个人的书房》那篇文章的标题和正文不动）；② **文章页左右两侧栏**（≥1280px 才出现）：`.main--post` 改三栏 `260px minmax(0,1fr) 260px`（areas `left post right` / `left comments right`）；左栏 = 作者名片 `.side__card.panel` + 创作日历 `#side-cal`（`initSideWidgets()` 现在文章页也调用），右栏 = 本页目录 `#post-toc-aside`（`initToc()` 同时填面板和右栏，桌面端面板内 `#post-toc` 隐藏）+ 归档目录 `#side-arch`；.main--post .side 用 sticky + max-height（同首页），<1280 两侧 `display:none` 正文回到 760；404 时两侧 hidden；③ **文章署名**：`posts` 表加 `author` 列（`db/migrate-2026-12-author.sql`，`ALTER TABLE posts ADD COLUMN author TEXT NOT NULL DEFAULT ''`），front-matter 可写 `author:`，`scripts/build-content.mjs` 带到 `posts.json`、`src/lib/posts.ts` 的 Post 加 `author?`、`src/lib/dynamic-posts.ts` 带过来；`functions/api/posts.ts` 增删改读写 `author`（截 16 字）；后台编辑器加了「署名（留空 = AdroitHare8579；写「大肥鱼」就是它写的）」字段；文章页文末渲染 `<p class="post__sign">文 / <strong>AdroitHare8579</strong></p>`（空就默认博主）；`.post__sign` 样式在 `src/styles/post.css`（右对齐、衬线、上边 1px 线）。文档：docs/03 面板表加 4d/4e + 说明，README 未动（下一轮补）
22. 2027-01-01 三件事：① **纪念日黑白**（照 upxuu 的做法，自己的风格）：`public/theme-boot.js` 加 `MEMORIAL` 日期表（05-12 / 07-07 / 09-03 / 09-18 / 09-30 / 10-25 / 12-13），命中当天给 `<html>` 挂 `memorial-gray` → `base.css` 的 `html.memorial-gray{filter:grayscale(1)}` 整站黑白（根元素上的 filter 不会生成 fixed 包含块，导航/dock 不跑位，已实测）；右下角 `.memorial-note` 提示「今天是 xxx + 一句话」，× 关后 sessionStorage 记住当次不再弹；只在 theme-boot.js 里做，14 个页面全吃。② **修「换一张退回上一张」**：`wallpaper-ui.ts` 的 `run()` 改成返回 boolean，busy 时连点会排队（queue）补一次而不是立刻 resolve；查看器的「下一张」不再手推历史，改由 `onWallpaperChange` 自动 push（id 相同不重复）；面板「换一张」也走 queue；`index.ts` 记 `wp:recent`（最近 12 个 id），`loadDistinct()` 用最近列表排除；`types.ts` / `remote.ts` 的 query 加 `exclude`，`api/wallpaper.ts` 读 `exclude` 参数，`pickFromSource()` 先挑没看过的、全看完才回退全部。③ **多加两个二次元壁纸源**：`nekosapi`（api.nekosapi.com/v4 `rating=safe&limit=50` + 标签黑名单复核 bikini / exposed_girl_breasts 等，本地按尺寸筛方向）、`alcy`（t.alcy.cc 的 pc 横图 / mp 竖图，10 并发跟 302 到同域 webp、最终 URL 过白名单）；`site.ts` 的 sources 加两项，`ALLOWED_SOURCES` / `IMG_HOSTS` / `randomCandidates` / `meta` 同步；`wallpaper-ui.ts` 的「全选」不再只取前 6 个。文档：docs/05 加 0.1b 节 + provider 表两行 + exclude 参数，docs/11 本条（2027-01-01）
23. 接入 Cloudflare Turnstile 人机验证（2027-01-01）：新文件 `functions/api/_turnstile.ts`（`verifyTurnstile(request, env, token, action)` 调 siteverify；`turnstileEnabled()` / `turnstileSiteKey()`）+ 前端 `src/lib/turnstile.ts`（按需加载 api.js?render=explicit，`mountTurnstile` / `resetTurnstile`）。接入点：`POST /api/comments`（action=comment，管理员也验）、`POST /api/auth` 的 `verify` / `login` / `send-code`（action=login）；`/api/auth` 的 providers 返回 `turnstile` + `turnstileSiteKey` 给前端开关。登录页（验证码 / 密码两个 tab）和评论表单各加一个 `[data-turnstile]` 容器，重绘后 `syncTurnstile()` 重新挂。配置：Cloudflare 建 widget「shiyijian-blog」（domains: mydesktop2026 / mydesktop2025 / admin 子域, managed），`wrangler.toml` 的 `TURNSTILE_SITE_KEY=0x4AAAAAAHL_rTtrMeAtB9FO`，secret `TURNSTILE_SECRET_KEY` 已 wrangler pages secret put。`CommentEnv` 加两个字段。**没配 secret 自动关验证**（本地 dev 不受影响）。真机 Edge 实测：登录页 / 评论区都能弹出绿色「成功！」，带 token 的评论发布成功；不带 token 的 login / send-code / comments 都 403。文档 docs/09 加「人机验证」节、docs/11 本条

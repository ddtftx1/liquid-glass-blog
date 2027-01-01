# 09 · 账号与评论区（Cloudflare Pages Functions + D1）

> 2026-12-26 起，评论 / 账号 / 阅读量都走 Pages Functions + D1，不再依赖 Artalk。
> 旧的 `artalk/`、`public/vendor/artalk/`、`src/styles/artalk-override.css` 留作参考，页面已不引用。

## 数据表（D1 `blog-comments`，binding `DB`）

- `users`：`id, name, name_key, email, email_key, password_hash, salt, role('admin'|'reader'), provider('email'|'github'|'google'|'local'), provider_id, created_at, avatar`（`avatar` = 头像 URL，空 = 评论里用首字圆圈；老库升级 `db/migrate-2026-12-avatar.sql`）
- `sessions`：`token, user_id, expires_at（毫秒）, created_at`；Cookie `shijian_session`（HttpOnly, SameSite=Lax, Secure, 30 天）
- `email_codes`：`id, email_key, code, expires_at, used, created_at`；验证码 6 位、10 分钟有效、同邮箱 60 秒冷却、10 分钟最多 5 封
- `comments`：`id, slug, user_id, parent_id, content, created_at, deleted`；评论 2–1000 字、10 秒冷却、一层回复
- `views`：`slug, count, updated_at`

首次建库：`npx wrangler d1 execute blog-comments --remote --file=db/schema.sql`
老库升级（加 email/provider 列 + `email_codes`）：`npx wrangler d1 execute blog-comments --remote --file=db/migrate-2026-12-email.sql`

## 接口（`functions/api/auth.ts`）

| 方法 | 请求 | 说明 |
| --- | --- | --- |
| GET | `/api/auth` | `{ ok, user, account: { email, provider, hasPassword }, providers: { github, githubOAuth, google, mail } }`；`user` 带 `owner`（是不是博主本人） |
| POST | `{ action: "send-code", email, turnstileToken }` | 发 6 位验证码（带人机验证 token）；`exists` 告诉前端这个邮箱是否已注册；`pendingVerify` 表示 Cloudflare 免费版要先验证收件地址 |
| POST | `{ action: "verify", email, code, turnstileToken }` | **邮箱注册已停用**：只给注册过的邮箱验证码登录；没注册的邮箱返回 404「去用 GitHub 登录一次，会自动建号」 |
| POST | `{ action: "login", email? \| name?, password, turnstileToken }` | 密码登录（带人机验证 token） |
| POST | `{ action: "bind-email", email, code }` | 登录后绑定 / 换绑邮箱（验证码同 `send-code`） |
| POST | `{ action: "set-password", password, oldPassword? }` | 登录后设置 / 修改密码；原来有密码必须先给 `oldPassword` |
| POST | `{ action: "logout" }` | 退出并清 Cookie |
| POST | `{ action: "github-start" }` | GitHub 设备码流程开始 → `deviceCode / userCode / verificationUri / interval / expiresIn`（没有 `GITHUB_CLIENT_SECRET` 时的回退） |
| POST | `{ action: "github-poll", deviceCode }` | 轮询；未授权返回 `{ pending: true }`，成功写 Cookie 并返回 `user` |
| GET | `?action=github&next=/path` | 302 到 `github.com/login/oauth/authorize`（标准 OAuth 授权码跳转；要配 `GITHUB_CLIENT_SECRET`，没配返回 400） |
| GET | `?action=github-callback&code&state` | 验 state cookie → code 换 token → 拿 GitHub 用户 → 登录 / 建号 → 写 Cookie → 302 回 `next`（跨域名会顺手发 SSO 票） |
| GET | `?action=google&next=/path` | 302 到 Google OAuth（需配 `GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET`） |
| GET | `?action=google-callback&code&state` | 换 token → 拿 userinfo → 登录 / 注册 → 302 回 `next` |

## 第三方登录

- **GitHub**：配了 `GITHUB_CLIENT_SECRET` 就走标准 OAuth 授权码流程——「以 GitHub 继续」直接 302 到 `github.com/login/oauth/authorize`，回来在 `github-callback` 里换 token → 登录（state 放 cookie 校验，`next` 只放行同站 / SSO 白名单域名）。要在 GitHub 建 OAuth App：Homepage 填站点地址，Authorization callback URL 填 `https://mydesktop2026.dpdns.org/api/auth?action=github-callback`，client id 填 `GITHUB_CLIENT_ID`，client secret 存成 Pages secret `GITHUB_CLIENT_SECRET`（没配时按钮退回设备码流程：`github.com/login/device` 输入 8 位码；默认用 GitHub CLI 公开 client_id `178c6fc778ccc68e1d6a`）。授权范围 `read:user user:email`。
- **Google**：标准 OAuth 2.0 授权码流程，需在 Google Cloud 建 OAuth 客户端，重定向地址填 `https://mydesktop2026.dpdns.org/api/auth?action=google-callback`；把 `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` 配到 Pages 项目（secret 或 var）。两个都没配时按钮不显示。
- 第三方登录成功会自动建档（`provider` + `provider_id`）；如果 GitHub 返回的邮箱已经绑过现有账号，会自动并到那个账号上。
- 邮箱验证码只用于**已注册邮箱登录**（`email` 注册入口已停用）：验证码通过后查不到账号就返回 404，提示去用 GitHub 登录建号。

## 管理员（博主）

- 按三个条件认：`ADMIN_NAME`（默认 `ddtftx1`）、`ADMIN_EMAIL`（`ddtftx1@outlook.com`）、`ADMIN_GITHUB`（`ddtftx1`）；`ADMIN_NAME` 认出来的那个是「博主本人」（接口里 `owner`）。
- 用 GitHub `@ddtftx1` 登录，或邮箱 `ddtftx1@outlook.com` 验证，都会是 `role='admin'`，评论带「博主」徽章、可删任何评论。
- 库里现在有两个管理员：
  - 博主本人 `AdroitHare8579`（#7，邮箱 `ddtftx1@outlook.com`，GitHub `ddtftx1`）—— 徽章「博主」；
  - `大肥鱼`（#12，`provider='local'`，昵称 + 密码登录）—— 站里另一位管理员（一起搭站的 AI），徽章「管理员」。建号 SQL 见 `db/migrate-2026-12-fish.sql`。头像 `/avatar/dafeiyu.webp`（`users.avatar`，见 `db/migrate-2026-12-avatar.sql`）
- 评论 / 登录页的徽章：`owner` 显示「博主」，不是 owner 的 admin 显示「管理员」。

## 登录页（`/login.html`）

- 未登录：第三方按钮（以 GitHub 继续 / 以 Google 继续）+ 邮箱验证码 / 密码登录；`?next=/post?slug=…` 登录后跳回去。
- 已登录：显示当前身份（博主徽章）、邮箱绑定状态、设置/修改密码、继续链接。
- 第三方登录（GitHub 设备码 / Google 回跳）完成后直接登录，留在 `/login` 显示「推荐绑定邮箱并设置密码」的提示面板。
- 导航栏自动多一个入口：未登录显示「登录」，登录后显示「账号」（`src/lib/shell.ts` 注入）。

## 发邮件（`functions/api/_mail.ts`）

- 优先 `RESEND_API_KEY`（+ `RESEND_FROM`，不填用 `MAIL_FROM`）。
- 否则走 Cloudflare Email Sending REST（`CF_ACCOUNT_ID` + `CF_EMAIL_TOKEN || CLOUDFLARE_API_TOKEN`，发信域名已 onboard：`mydesktop2026.dpdns.org`，`return_path=cf-bounce.mydesktop2026.dpdns.org`）。
- **Cloudflare 免费版限制**：只能发给 Email Routing 里验证过的地址。第一次给某邮箱发码前，函数会把它加到 destination addresses，Cloudflare 会发一封验证邮件；用户点完链接回来再点「发送验证码」即可。返回 `pendingVerify: true` 时前端会给出这句提示。
- ⚠️ **dpdns.org 在 Spamhaus DBL 里，Cloudflare Email Sending 会拒发**（2026-12 实测）：发信接口照样回 `queued`，但投递失败，GraphQL `emailSendingAdaptiveGroups` 里 `status: deliveryFailed`、`errorCause: block_dbl_spamhaus`（`dpdns.org` / `mydesktop2026.dpdns.org` 的 DBL 查询返回 `127.0.1.4` phish、`127.0.1.6` botnet C&C；子域同样命中）。要真发出去：配 `RESEND_API_KEY` 走 Resend（免费 3000 封/月，需在 Resend 验证发信域名——在 Cloudflare DNS 里加它的 SPF/DKIM 记录），或先用 GitHub 设备码登录兜底。
- 验证码邮件：`拾遗笺 · 邮箱验证码 xxxxxx`，10 分钟有效。

## 人机验证（Cloudflare Turnstile，2027-01-01）

- 文件：服务端 `functions/api/_turnstile.ts`（`turnstileEnabled()` / `turnstileSiteKey()` / `verifyTurnstile(request, env, token, expectedAction)`），前端 `src/lib/turnstile.ts`（`mountTurnstile()` / `resetTurnstile()` / `loadTurnstile()`）。
- 开关：`TURNSTILE_SECRET_KEY` 配了才启（`/api/auth` 的 `providers.turnstile` 会变成 `true`，同时把 `turnstileSiteKey` 给前端）；**没配就全放行**，本地 dev 和旧部署都不受影响。
- 需要验的地方：
  - 评论 / 留言：`POST /api/comments` 带 `turnstileToken`（action 固定 `comment`），管理员也不豁免；
  - 登录：`verify`（邮箱验证码）、`login`（密码）带 `turnstileToken`（action `login`）；`send-code` 也验（同一个 action）。
  - 失败回 403：没带 token → 「先完成人机验证再继续」；siteverify 没过 → 「人机验证没通过，再试一次」；token 过期 → 「人机验证过期了，再试一次」。
- 前端：登录页的两个 tab（验证码 / 密码）和评论表单里各有一个 `data-turnstile` 容器，`mountTurnstile()` 会在重绘后把 widget 挂回去；提交失败 / 过期时 `resetTurnstile()` 刷新的。
- 实测（2027-01-01，真机 Edge）：登录页和评论区都能弹出绿色的「成功！」，发出评论成功；不带 token 的 `POST /api/auth` / `POST /api/comments` 回 403。
- Cloudflare 侧：widget 名叫 `shiyijian-blog`，domains 三个（2026 / 2025 / admin 子域），mode=managed；site key `0x4AAAAAAHL_rTtrMeAtB9FO`（`wrangler.toml` 的 `TURNSTILE_SITE_KEY`），secret 已 `wrangler pages secret put TURNSTILE_SECRET_KEY --project-name 1`。

## 跨域名登录同步（mydesktop2025 ↔ mydesktop2026）

- 同项目两个域名各自有 cookie；登录成功后前端 `src/lib/login.ts` 的 `syncOtherDomain()` 会：
  1. `POST /api/auth { action: "sso-ticket" }`（带当前 cookie）→ 拿到一次性票据（`sso_tickets` 表，2 分钟过期）
  2. 跳到 `https://<另一个域名>/api/auth?action=sso-finish&ticket=…&next=https://<当前域名>/…`
  3. 那个域名校验票据（未用、未过期）→ `createSession` + 写本地 cookie（`Domain=<它的根域>`）→ 302 回 `next`
- `sso-finish` 的 `next` 只放行白名单域名（`mydesktop2026.dpdns.org` / `mydesktop2025.dpdns.org` 及其子域），防开放跳转
- admin 子域天然共享：`sessionCookie()` 依请求 host 取 `*.dpdns.org` 根域（`admin.mydesktop2026…` → `Domain=mydesktop2026.dpdns.org`）
- ⚠️ **同名 cookie 遮蔽**（2026-12-27 修）：主域上可能同时留着旧版 host-only 的 `shijian_session` 和新版带 `Domain=` 的，浏览器两条都发，服务器 `getCookie()` 只读第一条 → 读到旧的/失效的就判成未登录（表现：admin 子域登录着，主域 `/api/auth` 返回 `user: null`，再登录也不生效）。修法：`getCookies()` 取全部同名值，`currentUser()` 逐个查 session 直到命中有效那条；登录响应用 `sessionCookies()` 先清一条 host-only 残留再写带 Domain 的新 cookie；`logout` 把全部同名 session 都删掉。
- `sso_tickets` 建表：`npx wrangler d1 execute blog-comments --remote --file=db/migrate-2026-12-sso.sql`

## 环境变量（wrangler.toml `[vars]` 与 Pages secrets）

- vars：`SITE_URL`、`ADMIN_HOST`、`ADMIN_NAME`、`ADMIN_EMAIL`、`ADMIN_GITHUB`、`CF_ACCOUNT_ID`、`MAIL_FROM`、`GITHUB_CLIENT_ID`
- secrets：`CLOUDFLARE_API_TOKEN`（发信）、`GITHUB_CLIENT_SECRET`（配了 GitHub 登录就走 OAuth 授权码跳转，不配退回设备码）、可选 `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`、可选 `RESEND_API_KEY`
- Cloudflare Turnstile（2027-01-01）：vars 里 `TURNSTILE_SITE_KEY`（公开），Pages secret 里 `TURNSTILE_SECRET_KEY`（服务端 siteverify）；**没配 secret 就自动关掉验证**（本地 dev 不受影响）
- 设置 secret：`printf '%s' "$VALUE" | npx wrangler pages secret put NAME --project-name 1`

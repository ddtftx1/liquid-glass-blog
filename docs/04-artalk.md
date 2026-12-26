# 04 · Artalk 评论系统配置

> 版本基线：Artalk **2.11.0**（npm latest 与 GitHub Release 同步；Docker 镜像 `artalk/artalk-go`）。
> 本文所有环境变量名、行为结论都来自官方文档 `env.md` / `config.md` 与源码 `server/handler/comment_create.go`、`internal/entity/user.go`（2026-12 拉取核对）。

## 1. 目标状态

| 要求 | 实现方式 | 状态 |
| --- | --- | --- |
| 强制登录，禁止匿名 | `ATK_AUTH_ANONYMOUS=false` + `ATK_AUTH_ENABLED=true` | ✅ 内置 |
| 至少两种登录方式 | GitHub + Google（+ 邮箱密码作为兜底） | ✅ 内置 |
| OAuth Secret 只在服务端 | Railway 环境变量，前端不出现 | ✅ |
| 管理员自动通过 | 源码保证：管理员跳过 `PendingDefault` 与反垃圾 | ✅ 内置 |
| 管理员徽章 | `ATK_ADMIN_USERS_0_BADGE_NAME` / `_BADGE_COLOR` | ✅ 内置 |
| 管理员置顶 / 删除 / 审核 | Artalk 控制中心侧边栏 | ✅ 内置 |
| 首次评论待审核 | `ATK_MODERATOR_PENDING_DEFAULT=true` | ✅ 内置 |
| 频率 / 长度 / 链接数限制 | **Artalk 没有这些配置项** → 见第 7 节三种方案 | ⚠️ 需外置 |
| 数据持久化 | `ATK_DB_FILE=/data/artalk.db` + Railway Volume `/data` | ✅ |

## 2. 环境变量表（`.env.example` 只放占位符）

### 2.1 基础

| 变量 | 值 / 占位符 | 说明 |
| --- | --- | --- |
| `ATK_SITE_DEFAULT` | `拾遗笺` | 站点名（与前端 `site` 参数一致！） |
| `ATK_SITE_URL` | `https://blog.example.com` | 博客主站地址 |
| `ATK_TRUSTED_DOMAINS` | `https://blog.example.com` | 可信来源；多个用空格分隔 |
| `ATK_TIMEZONE` | `Asia/Shanghai` | 应用时区（改后需完整重启容器） |
| `ATK_LOCALE` | `zh-CN` | 界面语言 |
| `ATK_APP_KEY` | `<32字节随机串>` | JWT 签名密钥，生成：`openssl rand -hex 32` |
| `ATK_PORT` | `23366` | 容器内端口（Railway 用 `$PORT` 映射） |
| `ATK_HOST` | `0.0.0.0` | 监听地址 |

### 2.2 数据库

| 变量 | 值 | 说明 |
| --- | --- | --- |
| `ATK_DB_TYPE` | `sqlite` | 单实例够用；要横向扩展再换 MySQL/PG |
| `ATK_DB_FILE` | `/data/artalk.db` | **必须落在 Volume 挂载点 `/data` 内** |

### 2.3 强制登录 & 社交登录

| 变量 | 值 | 说明 |
| --- | --- | --- |
| `ATK_AUTH_ENABLED` | `true` | 开启登录体系 |
| `ATK_AUTH_ANONYMOUS` | `false` | **禁止匿名评论**（核心） |
| `ATK_AUTH_CALLBACK` | `https://comments.example.com` | 回调基址，Artalk 会拼 `/api/v2/auth/{provider}/callback` |
| `ATK_AUTH_GITHUB_ENABLED` | `true` | |
| `ATK_AUTH_GITHUB_CLIENT_ID` | `<GitHub OAuth App Client ID>` | |
| `ATK_AUTH_GITHUB_CLIENT_SECRET` | `<GitHub OAuth App Client Secret>` | 仅服务端 |
| `ATK_AUTH_GOOGLE_ENABLED` | `true` | |
| `ATK_AUTH_GOOGLE_CLIENT_ID` | `<Google OAuth Client ID>` | |
| `ATK_AUTH_GOOGLE_CLIENT_SECRET` | `<Google OAuth Client Secret>` | 仅服务端 |
| `ATK_AUTH_EMAIL_ENABLED` | `true` | 邮箱密码登录（第三种方式，兜底） |
| `ATK_AUTH_EMAIL_VERIFY_SUBJECT` | `您的验证码是 - {{code}}` | 默认值，可改 |
| `ATK_AUTH_EMAIL_VERIFY_TPL` | `default` | 默认模板 |

> `ATK_AUTH_CALLBACK` 不填时默认是 `http://localhost:23366/api/v2/auth/{provider}/callback` —— 线上必须显式设置，否则 OAuth 跳回 localhost。

### 2.4 管理员

| 变量 | 值 | 说明 |
| --- | --- | --- |
| `ATK_ADMIN_USERS_0_NAME` | `ddtftx1` | 管理员昵称（评论里显示的名字） |
| `ATK_ADMIN_USERS_0_EMAIL` | `admin@example.com` | 管理员邮箱（登录账号） |
| `ATK_ADMIN_USERS_0_PASSWORD` | `(bcrypt)$2a$10$...` | **见 2.5 的三种写法** |
| `ATK_ADMIN_USERS_0_BADGE_NAME` | `博主` | 徽章文字 |
| `ATK_ADMIN_USERS_0_BADGE_COLOR` | `#C8A27A` | 与全站点缀色一致 |

可加多个管理员：`ATK_ADMIN_USERS_1_NAME`、`_1_EMAIL` …

### 2.5 管理员密码的三种写法（源码 `internal/entity/user.go` 的 `CheckPassword`）

| 写法 | 示例 | 判断方式 |
| --- | --- | --- |
| 明文 | `mySecretPass` | `password == input` |
| MD5 前缀 | `(md5)e10adc3949ba59abbe56e057f20f883e` | 大小写不敏感比对 |
| bcrypt 前缀（**推荐**） | `(bcrypt)$2y$10$ti4vZY...` | `bcrypt.CompareHashAndPassword` |

生成 bcrypt（任选其一）：

```bash
# 用 Python
python3 -c "import bcrypt;print('(bcrypt)'+bcrypt.hashpw(b'你的密码',bcrypt.gensalt()).decode())"
# 用 htpasswd
htpasswd -bnBC 10 "" '你的密码' | tr -d ':\n' | sed 's/^/$2y$10$/; s/^/(bcrypt)/'
```

> 注意：**不要**把 bcrypt 串里的 `$` 留在 `.env` 的 shell 展开位置（用单引号或写入 Railway 面板，不要把 `.env` 拿去 `source` 后直接拼命令）。

### 2.6 审核与反垃圾

| 变量 | 值 | 说明 |
| --- | --- | --- |
| `ATK_MODERATOR_PENDING_DEFAULT` | `true` | 新评论默认待审（**管理员不受影响**） |
| `ATK_MODERATOR_KEYWORDS_ENABLED` | `true` | 关键词过滤 |
| `ATK_MODERATOR_KEYWORDS_FILES` | `/data/词库_1.txt` | 词库文件（放 Volume 里） |
| `ATK_MODERATOR_KEYWORDS_PENDING` | `true` | 命中关键词 → 待审 |
| `ATK_MODERATOR_KEYWORDS_REPLACE_TO` | `x` | 命中后替换字符 |
| `ATK_CAPTCHA_ENABLED` | `true` | 启用验证码（默认 `image` 图片验证码，无需 key） |
| `ATK_CAPTCHA_ACTION_LIMIT` | `3` | **同一 IP 操作 3 次后触发验证码** → 这就是内置的"频率限制" |
| `ATK_CAPTCHA_ACTION_RESET` | `60` | 60 秒后重置计数 |

### 2.7 前端

| 变量 | 值 | 说明 |
| --- | --- | --- |
| `ATK_FRONTEND_PLACEHOLDER` | `登录后可以留下你的想法` | 评论框占位 |
| `ATK_FRONTEND_SENDBTN` | `发送` | |
| `ATK_FRONTEND_GRAVATAR_MIRROR` | `https://weavatar.com/avatar/` | 默认值；国内可用 |
| `ATK_FRONTEND_EMOTICONS` | `""` | **留空**，默认指向 `cdn.jsdelivr.net`（本机网络不通） |
| `ATK_FRONTEND_VERSIONCHECK` | `false` | 关掉版本检测提示（会请求 GitHub） |
| `ATK_FRONTEND_DARKMODE` | `auto` | 官方可选值只有 `inherit` / `auto`（没有 `true`）。博客是纯深色 → 更直接的做法是不设这个变量，在 `Artalk.init({ darkMode: true })` 里写死（见第 4 节） |
| `ATK_FRONTEND_FLATMODE` | `false` | 用嵌套结构（有回复层级更好看） |
| `ATK_FRONTEND_NESTMAX` | `2` | 最多嵌套 2 层 |
| `ATK_FRONTEND_PAGINATION_PAGESIZE` | `20` | |
| `ATK_FRONTEND_VOTE` | `true` | 赞同投票 |
| `ATK_FRONTEND_VOTEDOWN` | `false` | 不要反对票（纯正向） |
| `ATK_FRONTEND_PREVIEW` | `true` | Markdown 实时预览 |
| `ATK_PAGE_TITLE_AUTO_FETCH` | `false` | 关闭自动抓取页面标题（安全） |

### 2.8 邮件（可选，但邮箱验证码登录需要）

| 变量 | 值 | 说明 |
| --- | --- | --- |
| `ATK_EMAIL_ENABLED` | `true` | 开启邮件通知 |
| `ATK_EMAIL_SEND_TYPE` | `smtp` | |
| `ATK_EMAIL_SMTP_HOST` | `smtp.qq.com` | 示例 |
| `ATK_EMAIL_SMTP_PORT` | `587` | |
| `ATK_EMAIL_SMTP_USERNAME` | `you@example.com` | |
| `ATK_EMAIL_SMTP_PASSWORD` | `<SMTP 授权码>` | 不是邮箱登录密码 |
| `ATK_EMAIL_SEND_ADDR` | `you@example.com` | 发信人地址 |
| `ATK_EMAIL_SEND_NAME` | `{{reply_nick}}` | 默认值 |

> 不用邮箱密码登录时可以只开 `ATK_AUTH_GOOGLE_ENABLED` + `ATK_AUTH_GITHUB_ENABLED`，并把 `ATK_AUTH_EMAIL_ENABLED=false`。

## 3. OAuth 回调地址与创建步骤

### 3.1 回调地址（`ATK_AUTH_CALLBACK` 决定前缀）

假设评论域名 `comments.example.com`：

| 提供商 | Authorization callback URL |
| --- | --- |
| GitHub | `https://comments.example.com/api/v2/auth/github/callback` |
| Google | `https://comments.example.com/api/v2/auth/google/callback` |
| 通用 | `https://comments.example.com/api/v2/auth/{provider}/callback` |

格式来自源码 `internal/auth/providers.go`：`origin + "/api/v2/auth/{provider}/callback"`，`origin` 取 `ATK_AUTH_CALLBACK` 的 scheme+host。

### 3.2 GitHub OAuth App

1. GitHub → Settings → Developer settings → **OAuth Apps** → New OAuth App（不要选 GitHub App，Artalk 用的是 OAuth App 流程）。
2. Homepage URL：`https://blog.example.com`
3. Authorization callback URL：`https://comments.example.com/api/v2/auth/github/callback`
4. 拿到 Client ID → `ATK_AUTH_GITHUB_CLIENT_ID`；Generate new client secret → `ATK_AUTH_GITHUB_CLIENT_SECRET`。
5. 若你自己就是 GitHub App 架构，也可用 **GitHub App** 的 `Client ID` + `Client Secret`，但回调 URL 同样要填上面的地址。

### 3.3 Google OAuth

1. Google Cloud Console → APIs & Services → Credentials → **Create Credentials → OAuth client ID → Web application**。
2. Authorized JavaScript origins：`https://blog.example.com`
3. Authorized redirect URIs：`https://comments.example.com/api/v2/auth/google/callback`
4. 首次使用需要在 **OAuth consent screen** 里加测试用户（未发布前仅测试用户可登录）。
5. 若站点有中国大陆用户，Google 登录不可达 → 所以必须保留 GitHub（+ 邮箱密码）作为可达路径。

### 3.4 邮箱密码登录（第三种方式）

- 需 `ATK_AUTH_EMAIL_ENABLED=true` 且 SMTP 配好，**否则验证码邮件发不出去，用户无法注册**。
- 用户用邮箱+密码注册，验证码 10 分钟有效，60 秒一次发送限制（Artalk 内置）。
- 这个方式天然"必须有邮箱"，对纯国内用户最友好。

## 4. 前端初始化（`src/lib/comments.ts`）

```ts
import { site } from "../data/site";

export function mountComments(container: string, slug: string, title: string) {
  const w = window as any;
  if (!w.Artalk) return; // 脚本未加载成功时安静失败
  w.Artalk.init({
    el: container,
    server: site.commentsServer,      // https://comments.example.com
    site: site.commentsSite,          // 必须与 ATK_SITE_DEFAULT 一致
    pageKey: `/post.html?slug=${encodeURIComponent(slug)}`,  // 相对路径
    pageTitle: title,
    darkMode: true,
    locale: "zh-CN",
  });
}
```

### 关键约定

- **`pageKey` 必须是相对路径**（`/post.html?slug=xxx`）：将来从 `blog.example.com` 换到别的域名，历史评论还在同一 page 下。
- **`site` 必须等于 `ATK_SITE_DEFAULT`**，否则评论挂到另一个站点下，前台看不到。
- `Artalk.js` 与 `Artalk.css` 从 `public/vendor/artalk/` 引入（自托管，不用 jsDelivr）。
- 动态加载：
  ```ts
  await loadCss("/vendor/artalk/Artalk.css");
  await loadCss("/styles/artalk-override.css");  // 必须在 Artalk.css 之后
  await loadScript("/vendor/artalk/Artalk.js");
  mountComments("#artalk-comments", slug, title);
  ```
- 评论区懒加载：`IntersectionObserver` 监听 `#comments`，滚到附近再加载脚本（首屏不付 230KB 的代价）。

## 5. 管理员能力（控制中心）

登录管理员账号后，评论框右下角 / 侧边栏入口 → 控制中心：

| 能力 | 入口 | 备注 |
| --- | --- | --- |
| 审核待审评论 | 侧边栏 → 评论列表 → 「待审」筛选 | 通过 / 拒绝 |
| 删除评论 | 每条评论的 ⋯ 菜单 | 硬删除不可恢复 → 先备份 |
| 置顶 | 评论 ⋯ → 置顶 | 置顶显示为胶囊（见第 8 节样式） |
| 管理员徽章 | 发评论时自动带 | 文字/颜色来自 `ATK_ADMIN_USERS_0_BADGE_*` |
| 页面管理 | 侧边栏 → 页面 | 看浏览量、跳转页面 |
| 站点设置 | 侧边栏 → 设置 | 会写 DB；建议**只读**，配置统一走环境变量 |

**为什么管理员跳过审核**（写进 README 的"信任说明"）：
`server/handler/comment_create.go`：
```go
// 第 152–155 行
if !isAdmin && app.Conf().Moderator.PendingDefault {
    comment.IsPending = true
}
// 第 307–308 行
if !args.IsAdmin { // if the user is an admin, skip the anti-spam check
    antiSpamService.CheckAndBlock(...)
}
```
→ 管理员评论 `IsPending=false`、不跑关键词拦截。这就是"管理员自动通过"的实现依据，不需要额外调参。

## 6. 部署（Railway，常驻容器）

### 6.1 `Dockerfile`（Artalk 官方镜像已有，直接用镜像）

```yaml
# docker-compose.yml（本地/自建 VPS 用）
services:
  artalk:
    image: artalk/artalk-go:2.11.0
    restart: unless-stopped
    ports:
      - "23366:23366"
    env_file:
      - .env
    volumes:
      - ./data:/data
```

### 6.2 Railway 步骤

1. New Project → **Empty Project** → 添加一个 Service → Deploy from Docker Image → `artalk/artalk-go:2.11.0`（或连 GitHub 仓库，仓库里放 `Dockerfile`：`FROM artalk/artalk-go:2.11.0`）。
2. Service → **Settings → Networking → Generate Domain**（得到 `xxx.up.railway.app`）；再 Custom Domain 填 `comments.example.com`，按提示加 CNAME。
3. Service → **Variables** 逐个填第 2 节的环境变量。**Railway 会给 `PORT`**：Artalk 用 `ATK_PORT` 而不是 `PORT`，所以设 `ATK_PORT=23366` 后在 Railway 的 Networking 里把目标端口改成 **23366**（或加 `ATK_PORT=$PORT` 的变量映射——取决于面板是否支持引用；最稳是固定 23366）。
4. Service → **Volumes** → Add Volume → Mount path 填 `/data`。
5. 部署后用 `https://comments.example.com/api/v2/conf` 检查返回 JSON 即服务活着。
6. 注意：**Railway 免费额度会休眠/限流**，评论服务是常驻的，建议付费计划或 Fly.io / 自建 VPS。

### 6.3 自托管 VPS 反代（Nginx）

```nginx
server {
  listen 443 ssl http2;
  server_name comments.example.com;
  ssl_certificate     /etc/letsencrypt/live/comments.example.com/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/comments.example.com/privkey.pem;

  location / {
    proxy_pass http://127.0.0.1:23366;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```

配合 `ATK_HTTP_PROXY_HEADER=X-Forwarded-For`（env 名叫 `ATK_HTTP_PROXY_HEADER`，对应 `http.proxy_header`），否则所有请求 IP 都是反代 IP，限流/验证码会误伤。

## 7. 频率 / 长度 / 链接数限制（Artalk 没有内置 → 三种方案）

**核实结论**：`env.md` 与 `config.md` 里**没有**评论长度上限、评论间隔、链接数量这些配置项。`ATK_CAPTCHA_ACTION_LIMIT`（默认 3）是唯一的内置"频率"机制。可选：

> **已实现（前端那一半）**：`src/lib/comment-limits.ts` 在 `Artalk.init` 后挂上——给 `.atk-textarea` 设 `maxlength=1000`，在其后插一行计数（`xxx / 1000 字`，链接 >2 时追加「含 n 个链接，会先进审核」并标 `is-warn`），点发送时少于 2 字在捕获阶段 `preventDefault` 拦下。**服务端**真正的拦截（超链接 → 待审）仍要下面 B/C 方案。

| 方案 | 做法 | 优点 | 缺点 |
| --- | --- | --- | --- |
| **A. 验证码触发（内置，推荐先做）** | `ATK_CAPTCHA_ENABLED=true`、`ATK_CAPTCHA_ACTION_LIMIT=2`、`ATK_CAPTCHA_ACTION_RESET=120` | 零代码，官方内置 | 只能限制"同 IP 单位时间操作数"，管不住单条长度/链接数 |
| **B. 反代层 WAF / 中间件（推荐补充）** | Cloudflare WAF 规则、或自己的 Nginx `limit_req_zone` + `map $request_body`、或 Cloudflare Worker | 能按 body 长度、链接数拒绝 | Cloudflare 在国内访问慢；Worker 要额外部署 |
| **C. Artalk 插件** | 写一个 Artalk 前端/后端插件，在 `comment:created` 事件里检查 `content.length` 与链接计数 → 调 API 设为待审 | 逻辑在业务层 | 要维护插件；**本轮不实现**，留到阶段二视需要 |

### 具体阈值（前端已按此实现，服务端拦截留给 B/C 方案）

| 规则 | 值 | 实现层 |
| --- | --- | --- |
| 单条字数上限 | 1000 字（约 0.9 屏） | ✅ 前端 `maxlength` + 计数（`comment-limits.ts`）；服务端 B/C |
| 单条字数下限 | 2 字 | ✅ 前端校验（发送时拦截） |
| 链接数上限 | 2 个 | 前端只提示「会先进审核」；真拦截靠 B/C 方案（超过 → 待审） |
| 同 IP 最短间隔 | 30 秒 | A 方案（验证码）|
| 同 IP 每分钟条数 | 3 条 | B 方案 `limit_req` |
| 新用户首评 | 一律待审 | `ATK_MODERATOR_PENDING_DEFAULT=true` |

### Nginx 限流参考

```nginx
limit_req_zone $binary_remote_addr zone=artalk_comment:10m rate=3r/m;
# 仅对创建评论接口限流
location = /api/v2/comment {
  limit_req zone=artalk_comment burst=2 nodelay;
  proxy_pass http://127.0.0.1:23366;
  client_max_body_size 64k;   # 评论体限制 64KB
  ...
}
```

## 8. 评论区液态玻璃样式（`src/styles/artalk-override.css`）

### 8.1 选择器策略

- **顶层容器**：`.artalk` 本身就是外层，我们在外层已经在 `.comments.panel` 里，所以 `.artalk` **不要再加玻璃**——只做透明背景 + 继承文字色。
- **只用稳定类名**：`.atk-list`、`.atk-comment`、`.atk-main-editor`、`.atk-textarea`、`.atk-send-btn`、`.atk-badge`、`.atk-pinned-badge`、`.atk-comment-count`、`.atk-list-header`、`.atk-input`、`.atk-avatar`。
  （我用 2.11.0 的 `Artalk.css` 扫了全量 133 个 `.atk-*` 类，上面这些是本次用到的。）
- 不写 `:nth-child` 精确匹配、不写 `[style*="..."]` 属性选择器、不依赖 `!important` 堆叠（最多在覆盖内联样式时用一次）。
- **颜色全部走 CSS 变量**：覆盖 Artalk 自己的 `--at-color-*`，再补几条自己的规则。

### 8.2 必写的变量覆盖

```css
.artalk, .atk-layer-wrap {
  --at-color-font: var(--text-1);
  --at-color-deep: var(--text-1);
  --at-color-sub: var(--text-2);
  --at-color-grey: var(--text-3);
  --at-color-meta: var(--text-2);
  --at-color-border: var(--glass-border-weak);
  --at-color-bg: transparent;
  --at-color-bg-transl: transparent;
  --at-color-bg-grey: var(--surface-input);
  --at-color-bg-grey-transl: var(--surface-input);
  --at-color-main: var(--accent);          /* 主色 = 焦糖棕，不要蓝 */
  --at-color-light: var(--accent);
  --at-color-gradient: linear-gradient(180deg, transparent, rgba(15,17,21,.9));
  --at-color-red: var(--danger);
}
```

> **这一步比任何覆盖都重要**：Artalk 默认 `--at-color-main:#0083ff`（亮蓝），不覆盖就会在焦糖棕的页面里突然跳出一片蓝按钮。

### 8.3 评论内卡片（**不加 backdrop-filter**）

```css
.artalk .atk-comment-wrap {          /* 单条评论 */
  background: var(--surface-input);
  border: var(--glass-border-weak);
  border-radius: var(--r-input);
  padding: var(--s-3) var(--s-4);
  backdrop-filter: none;
}
.artalk .atk-comment-children { margin-left: var(--s-6); }  /* 层级用缩进，不再套面板 */
.artalk .atk-header { border-bottom: 1px solid var(--line-weak); }
.artalk .atk-nick { color: var(--text-1); font-weight: 500; }
.artalk .atk-meta, .artalk .atk-text-wrap time { color: var(--text-2); font-size: var(--fs-small); }
```

### 8.4 输入框、按钮、徽章（胶囊玻璃，无 blur）

```css
.artalk .atk-textarea {
  background: var(--surface-input);
  border: var(--glass-border-weak);
  border-radius: var(--r-input);
  color: var(--text-1);
  font: inherit;
  padding: var(--s-3);
}
.artalk .atk-textarea:focus {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
  border-color: transparent;
}
.artalk .atk-send-btn {
  background: var(--accent-weak);
  color: var(--accent);
  border: 1px solid var(--accent);
  border-radius: var(--r-pill);
  padding: 8px 20px;
  font-weight: 500;
  backdrop-filter: none;
}
.artalk .atk-send-btn:hover { background: var(--accent); color: var(--accent-ink); }
.artalk .atk-badge {
  background: var(--accent-weak);
  color: var(--accent);
  border-radius: var(--r-pill);
  padding: 1px 8px;
  font-size: var(--fs-caption);
  font-weight: 500;
}
.artalk .atk-pinned-badge {
  background: var(--accent-weak);
  color: var(--accent);
  border: 1px solid var(--accent);
  border-radius: var(--r-pill);
  padding: 1px 8px;
}
.artalk .atk-avatar { border-radius: 50%; border: 1px solid var(--glass-border-weak); }
.artalk .atk-list-no-comment { color: var(--text-2); text-align: center; padding: var(--s-8) 0; }
```

### 8.5 管理员徽章（焦糖棕）+ 置顶（胶囊）

- 管理员徽章由 Artalk 渲染为 `.atk-badge`，其文字/颜色来自 `ATK_ADMIN_USERS_0_BADGE_COLOR`。若要精确到"只有管理员徽章是焦糖棕、其他徽章（邮箱已验证/UA/属地）是中性灰"，需要看 Artalk 输出的 class 后缀（`atk-badge-<name>` 形式不稳定）→ **不硬 hack**，改用统一规则：`.atk-badge` 一律 `--accent-weak` 底 + `--accent` 字，这样管理员徽章自然就是焦糖棕，其他徽章也是同一色系不显杂乱。
- 置顶评论：`.atk-pinned-badge` 胶囊 + 焦糖棕，已写。

### 8.6 深色模式

- 博客本身就是深色，Artalk 侧只需 `darkMode: true`（init 参数） + 上面的变量覆盖。
- 不写 `.atk-dark-mode` 的单独样式；如果日后做了浅色主题，再补 `.artalk.atk-dark-mode { ... }` 与 `.artalk:not(.atk-dark-mode) { ... }` 两套变量。

## 9. 数据备份

### 9.1 备份什么

| 文件 | 位置 | 说明 |
| --- | --- | --- |
| `artalk.db` | `/data/artalk.db` | SQLite 全部数据（网站/页面/评论/用户） |
| 词库 | `/data/词库_1.txt` 等 | 关键词过滤配置 |
| 附件 | `/data/` 下上传的图片（若开了图床上传） | |

### 9.2 备份命令（自建 VPS / 能进容器）

```bash
# SQLite 在线安全备份（不要直接 cp 正在写的 db）
docker exec artalk sh -c "sqlite3 /data/artalk.db '.backup /data/backup-$(date +%F).db'" 2>/dev/null \
  || docker cp artalk:/data/artalk.db ./backup-$(date +%F).db
tar czf artalk-data-$(date +%F).tar.gz ./data/
```

### 9.3 Railway 备份

- Railway 无内置定时导出 → 在本地定时 `curl` 调 `https://comments.example.com/api/v2/transfer/export`（需要管理员 token），或用 Railway CLI 拉 Volume 快照。
- **最简可靠**：每周手动从 Railway Volume 面板下载（或挂一个 GitHub Actions cron 调 export 接口存到仓库外的私有位置）。

### 9.4 恢复

```bash
docker compose down
cp backup-2026-12-26.db ./data/artalk.db
docker compose up -d
```

## 10. 常见问题（写进 README 的 FAQ）

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| 评论区显示「评论加载失败」 | 前端 `server` 填错，或 CORS | 检查 `server` 是 `https://comments.<域名>`；`ATK_TRUSTED_DOMAINS` 包含博客域名 |
| 登录后发评论还是要求登录 | `ATK_SITE_DEFAULT` 与前端 `site` 不一致 | 两边改成同一个字符串 |
| 管理员评论也进了待审 | 登录用的账号 `email` 与 `ATK_ADMIN_USERS_0_EMAIL` 不一致；或改完变量没重启 | 统一邮箱；重启容器 |
| OAuth 回调 404 / 跳 localhost | `ATK_AUTH_CALLBACK` 没设或少了 `https://` | 设为 `https://comments.<域名>`，重启 |
| 所有评论共享同一个 IP、频繁弹验证码 | 反代没传真实 IP | 设 `ATK_HTTP_PROXY_HEADER=X-Forwarded-For`，Nginx 加 `X-Forwarded-For` |
| 表情包不显示 | 默认表情包在 `cdn.jsdelivr.net`（不通） | `ATK_FRONTEND_EMOTICONS` 留空，或自托管一个 json |
| 重启后评论丢了 | 没挂 Volume，DB 写在容器层 | 确认 `/data` 挂载；`ATK_DB_FILE=/data/artalk.db` |
| 升级后登录失效 | `ATK_APP_KEY` 变了 | 固定 `ATK_APP_KEY`，不要每次部署重新生成 |

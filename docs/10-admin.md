# 10 · 后台（admin.mydesktop2026.dpdns.org）：博主写文章

> 只有 `role='admin'` 能进；页面 `admin.html`（`src/admin.ts` + `src/lib/admin.ts` + `src/styles/admin.css`），数据存 D1 `posts` 表（说说在 `talks` 表），接口 `functions/api/posts.ts` / `functions/api/talks.ts`。
>
> **入口是独立子域**：`https://admin.mydesktop2026.dpdns.org/`（同一个 Pages 项目加的自定义域，CNAME → `1-1y1.pages.dev`）。

## 入口与门禁（`functions/_middleware.ts`）

| 请求 | 结果 |
| --- | --- |
| `admin.mydesktop2026.dpdns.org/` 未登录 | 302 → 子域 `/login?next=%2Fadmin.html`（登录页就在子域里） |
| `admin.mydesktop2026.dpdns.org/` 登录了但不是 admin | **403** 静态页「这里只有博主能进」（显示当前账号名，附回博客 / 换账号链接），不返回后台 HTML |
| `admin.mydesktop2026.dpdns.org/` 管理员 | 返回 `admin.html`（`cache-control: no-store`、`x-robots-tag: noindex`） |
| 子域 `/admin.html`、`/admin` | 302 收成 `/` |
| 子域其他路径（`/assets/*`、`/api/*`、登录页…） | 照常放行 |
| 主域 `/admin`、`/admin.html` | 302 → `admin.mydesktop2026.dpdns.org/` |

- 登录态跨子域：`sessionCookie()`（`functions/api/_utils.ts`）在 `mydesktop2026.dpdns.org` 及 `*.mydesktop2026.dpdns.org` 下发的 cookie 带 `Domain=mydesktop2026.dpdns.org`，所以主域 `/login` 登录后子域也认。子域自带的 `/login` 同样能用（同项目页面）
- 子域由 `wrangler.toml` 的 `[vars] ADMIN_HOST` 指定；换子域只改这里 + Pages 自定义域 / DNS CNAME
- 主站侧边栏「后台」链接仍写 `/admin.html`，靠中间件 302 到子域，不用改前端

## 数据表

```sql
CREATE TABLE posts (
  slug TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  date TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '[]',   -- JSON 数组字符串
  content TEXT NOT NULL,             -- Markdown 原文
  cover TEXT NOT NULL DEFAULT '',    -- 留空 = 前端现场生成 SVG 封面（data URL）
  draft INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
```

建表：`npx wrangler d1 execute blog-comments --remote --file=db/migrate-2026-12-posts.sql`

## 接口（`/api/posts`）

| 方法 | 请求 | 说明 |
| --- | --- | --- |
| GET | `/api/posts` | 已发布文章列表（含内容） |
| GET | `/api/posts?all=1` | 管理员：连草稿一起 |
| GET | `/api/posts?slug=xxx` | 单篇；草稿仅管理员可读 |
| POST | `{ oldSlug?, slug?, title, date, summary?, tags?, content, cover?, draft? }` | 新建 / 更新（`oldSlug` != `slug` 时改 slug）；仅管理员 |
| DELETE | `?slug=xxx` | 删除；仅管理员 |

- 权限：`currentUser()` 后 `role === 'admin'`，否则 401 / 403
- `slug` 留空自动按标题转成 `a-z0-9-`（中文标题会退化成 `post-xxxx`，后台里可以自己填）
- `summary` 留空取正文纯文本前 80 字；`tags` 支持数组或 `a,b,c`
- 写接口不校验“和构建期文章重名”，同名时前端优先用后台文章

## 封面图上传（`/api/media` + D1 `media` 表）

```sql
CREATE TABLE media (
  id TEXT PRIMARY KEY,           -- 16 位 hex（randomHex(8)）
  name TEXT NOT NULL DEFAULT '', -- 原始文件名（只做记录）
  mime TEXT NOT NULL,            -- image/jpeg | png | webp | gif | avif | svg+xml
  size INTEGER NOT NULL,         -- 解码后的字节数
  data TEXT NOT NULL,            -- base64
  created_at TEXT NOT NULL
);
```

建表：`npx wrangler d1 execute blog-comments --remote --file=db/migrate-2026-12-media.sql`

| 方法 | 请求 | 说明 |
| --- | --- | --- |
| POST | `{ name?, type, data }` | `data` 传 base64 或 data URL；仅管理员；只收 JPG / PNG / WebP / GIF / AVIF / SVG；解码后 ≤ 1.4MB → `{ ok, id, url: "/api/media?id=…", size, mime }` |
| GET | `?id=xxxxxxxxxxxxxxxx` | 图片字节；`content-type` 为存的 mime、`cache-control: public, max-age=31536000, immutable` + ETag（`If-None-Match` 304）；SVG 会额外带 `content-security-policy: default-src 'none'; …` 防脚本；id 不存在 404 |
| DELETE | `?id=xxx` | 删除（仅管理员） |

- 为什么存 D1 而不是 R2：不用额外开服务；D1 单行上限 2MB，base64 存 ≤ 1.4MB 的图没问题（免费库 500MB）
- 编辑器上传时浏览器端先压：`createImageBitmap` → canvas 居中裁成 1200×630（纸色 `#f6f2e9` 打底）→ JPEG（质量从 0.86 起按需降，直到 ≤1MB）→ data URL → `POST /api/media`；**SVG 封面走另一条路**：`isSvgFile()` 识别（`type === image/svg+xml` 或文件名为 `.svg`）→ `readSvgCover()` 读成 data URL、确认内容里有 `<svg>` → 以 `image/svg+xml` 原样 `POST /api/media`（≤1.3MB，矢量不糊；封面 `<img>` 有 `aspect-ratio: 1200/630; object-fit: cover`，尺寸不合也会被居中裁好）
- 上传成功后 `cover` 写成 `/api/media?id=…`，再照常点保存（`POST /api/posts`）；`cover` 仍是普通字符串字段，手填 `/covers/*.svg` 或外链照旧
- 换封面重新上传即可；旧图不会自动删（可 `DELETE /api/media?id=`）

## 前端合并

`src/lib/dynamic-posts.ts`（只在首页 / 归档 / 标签 / 文章页按需加载，`marked` 也在这块 chunk 里：

- `fetchRemotePosts()`：`/api/posts` → `Post[]`（Markdown 用 `marked` 渲染，外链加 `target`/`rel`）
- `fetchRemotePost(slug)`：单篇回退（静态没有就去 D1 找）
- `getAllPosts()`：构建期 `src/generated/posts.json` + 后台文章合并、去重、按日期倒序
- 后台文章没填封面 → `coverDataUrl()` 现场拼一张 1200×630 SVG（纸色底 + 标题 + 拾遗笺印章）
- 字数 / 阅读时间：按纯文本中文字符 + 英文单词数估算（和构建脚本同口径）

## 后台界面

- 未登录 → 「后台需要先登录」+ 去登录（`/login?next=/admin.html`）——现在通常被中间件先一步 302 到登录页了，这是兜底
- 已登录但不是管理员 → 提示当前账号 + 切换账号（同样被中间件的 403 页面兜在前面）
- 管理员：文章列表（日期、标题、slug、标签、草稿标记、编辑 / 删除）+「新建文章」按钮
  - 列表下方注明构建期文章（只读，发布走 `npm run publish`）
  - 编辑器：标题、slug、日期、摘要、标签、封面、草稿开关、Markdown 正文
  - 保存 → `POST /api/posts` → 回列表并提示；删除 → `DELETE /api/posts?slug=`
- 说说列表 / 编辑器：时间 + 署名 + 标签 + 正文摘要，编辑 / 删除；「写一条说说」→ 内容 / 时间 / 标签 / 署名 → `POST /api/talks`
- 入口：侧边栏「功能 · 后台」（管理员才显示）、`/login` 账号面板「后台」按钮——都写 `/admin.html`，中间件 302 到 admin 子域

## 说说管理（`/api/talks`，后台「说说」分区）

后台第三个 tab，写短动态（说说），和 `content/talks.json` 那些构建期说说**合并**显示在 `/talks.html`（按时间倒序）。

```sql
CREATE TABLE talks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  text TEXT NOT NULL,                 -- 内容（Markdown：链接 / 行内代码 / **加粗**，前端用 marked 渲染）
  tags TEXT NOT NULL DEFAULT '[]',    -- JSON 数组字符串
  author TEXT NOT NULL DEFAULT '',    -- 留空 = 博主本人；写「大肥鱼」就是它的号发的
  date TEXT NOT NULL,                 -- "YYYY-MM-DD HH:MM"
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
```

建表：`npx wrangler d1 execute blog-comments --remote --file=db/migrate-2026-12-talks.sql`

| 方法 | 请求 | 说明 |
| --- | --- | --- |
| GET | `/api/talks` | 全部说说（公开，按 `date DESC, id DESC`） |
| POST | `{ id?, text, tags?, author?, date? }` | 新建 / 更新（带 `id` 就是改）；仅管理员；`text` 1–1000 字；`date` 不传用东八区当前时间 |
| DELETE | `?id=123` | 删除；仅管理员 |

- 前端 `src/talks.ts` 先拿构建期 `src/generated/talks.json`，再 `fetch('/api/talks')`（5 秒超时，失败就当没有）合并、按 `date` 倒序渲染；渲染口径和构建脚本一致（`marked` + 外链 `target="_blank" rel="noopener noreferrer"`）
- 后台「说说」列表显示时间、署名、标签、正文摘要，可新建 / 编辑 / 删除；列表下方注明构建期说说数量（只读）
- 编辑器字段：内容、时间（`datetime-local` → 存 `YYYY-MM-DD HH:MM`）、标签（逗号分隔）、署名（留空 = 博主）

## 账号管理（`/api/users`，后台「账号」分区）

| 方法 | 请求 | 说明 |
| --- | --- | --- |
| GET | `/api/users` | 全部账号：`id / name / email / role / provider / createdAt / comments / owner`（仅管理员） |
| POST | `{ id, role }` | 改角色（`admin` / `reader`）；不能改自己；博主（owner）不能降级 |
| DELETE | `?id=xxx` | 删账号：清 sessions + 评论软删（`deleted=1`）+ 删 users 行；不能删自己 / 博主 |

- 后台顶部「文章 / 说说 / 账号」三个 tab（`data-action="tab"`）；账号列表显示「博主 / 管理员 / 读者」徽章、邮箱、来源、注册日期、评论数
- 前端不给改自己 / 博主的按钮（disabled），服务端也再校验一遍

## 限制

- `sitemap.xml` / `feed.xml` 仍是构建期生成的静态文件，不含后台文章（要进 feed/sitemap 就把文章写成 `content/posts/*.md` 再 `npm run publish`）
- 统计页 / 页脚字数只算构建期文章
- 封面图存 D1 `media`（免费库 500MB）；图多了会占空间，到时可以改成 R2/外部图床

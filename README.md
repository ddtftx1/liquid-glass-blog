# Liquid Glass 个人博客 · 拾笺

> 风格：iOS 26 Liquid Glass 悬浮液态玻璃 —— 克制、高级、可读。
> 原则：玻璃是**离散悬浮的几张面板**，不是整页磨砂；文字永远在玻璃之上。

一个可以直接跑的静态博客：**首页 / 文章详情页 / 关于页 / Artalk 评论区**，Vite + 原生 TypeScript，零框架运行时；壁纸接「本地默认图 + 可切换远程源」，远程源统一走一个可替换的 `/api/wallpaper` adapter；Artalk 的液态玻璃覆盖样式已随项目自带。

## 功能

- **多页入口**：`index.html` / `post.html?slug=xxx` / `archive.html` / `tags.html` / `talks.html` / `friends.html` / `moments.html` / `music.html` / `stats.html` / `about.html` / `404.html`，纯静态托管零配置
- **阅读体验**：深浅色双主题（首次跟随系统、切换后记住）、命令面板搜索（Ctrl/⌘+K 或 `/`）、本页目录、阅读进度条、图片灯箱、代码块复制
- **其它页面**：归档（按年）、标签、说说（`content/talks.json`）、友链（`content/friends.json`）、朋友圈（友链 RSS 近 15 天聚合）、音乐（`content/music.json` 静态歌单）、统计（建站统计 / 创作日历热力图 / 字数增长 / 提交折线图 / 服务状态）；文章页显示 git 修改次数；页脚累计字数（见 `docs/08-merge-plan.md`）
- **Liquid Glass 三层 UI**：壁纸层 L3、离散玻璃面板 L2（每页 ≤ 6 桌面 / ≤ 4 移动）、内容层 L1；支持 `backdrop-filter` 降级与 `prefers-reduced-transparency`
- **字体自托管**：Noto Serif / Sans SC 子集（`public/fonts/*.woff2`，约 0.6 MB + 0.8 MB），不依赖外网字体 CDN；缺字回退系统字体，文章用字变多时 `npm run fonts` 重新裁
- **订阅 / SEO**：构建时生成 `feed.xml`（RSS 2.0）、`sitemap.xml`、`robots.txt`（绝对地址由 `SITE_URL` 决定）
- **文章**：`content/posts/*.md`（front-matter + Markdown），构建期渲染为 `src/generated/posts.json`，运行时零 markdown 依赖
- **评论区**：自托管 Artalk 2.11 客户端（`public/vendor/artalk/`，不依赖 CDN），`IntersectionObserver` 懒加载，`pageKey` 用相对路径（换域名不丢评论）；前端限制 1000 字上限（实时计数）、少于 2 字不发、超过 2 个链接提示会进审核
- **Artalk 自定义样式**：`src/styles/artalk-override.css` 覆盖全部 `--at-color-*` 变量、评论卡片无 blur、焦糖棕徽章/置顶胶囊/按钮
- **壁纸**：**多选提供商**（本地 / 必应每日 / 摄影随机 / 二次元 / Wallhaven / Unsplash）+ **横屏 · 竖屏 · 任意**方向开关，勾选多个时每次随机挑一个；弹层里还有模糊 / 压暗滑杆、缓慢缩放（Ken Burns）、每 5/15/30/60 分钟自动换、纯渐变模式（偏好存 `localStorage.wp:prefs`）。后端 `api/wallpaper.ts` 统一超时/缓存/SFW 过滤，浏览器直连不了图时自动走同源图片代理
- **Anti-PPT**：正文阅读宽 680–720px，行高 1.75，唯一彩色 `#C8A27A`，不用蓝紫渐变、不用 emoji、不做三列卡片

## 快速开始

要求：Node.js 20+（本地开发用 Node 24 验证过）。

```bash
npm install
cp .env.example .env      # 不填也能跑：评论区会显示“服务还没接上”的提示
npm run dev               # 先构建内容，再起 Vite（http://localhost:5173）
npm run build             # 构建内容 + 打包到 dist/
npm run preview           # 预览 dist/
npm run typecheck         # tsc --noEmit
npm run fonts             # （可选）重新裁中文字体子集 → public/fonts/*.woff2
```

`.env` 里的前端变量（会打进浏览器，只放公开地址）：

| 变量 | 说明 |
| --- | --- |
| `VITE_COMMENTS_SERVER` | Artalk 服务地址，如 `https://comments.example.com`；留空 = 评论区显示提示文字 |
| `VITE_COMMENTS_SITE` | 站点名，**必须与 Artalk 的 `ATK_SITE_DEFAULT` 完全一致**（默认 `拾笺`） |
| `VITE_WALLPAPER_ENDPOINT` | 壁纸代理地址，默认同源 `/api/wallpaper` |

本地 `npm run dev` 时，`vite.config.ts` 里的中间件会把 `/api/wallpaper` 交给同一个 `api/wallpaper.ts` 处理，不装 Vercel CLI 也能测壁纸。

## 写文章

在 `content/posts/` 新建 `YYYY-MM-DD-slug.md`：

```markdown
---
title: 雨天的书房
date: 2026-12-24
slug: yu-pian-ji
summary: 列表页和首篇卡片显示的摘要。
tags: [读书, 书房]
---

正文……
```

- `slug` 只能是小写字母/数字/连字符；不写时从文件名推导（去掉日期前缀）
- `draft: true` 不进构建产物
- 构建脚本会校验 slug 唯一、date 格式，自动算字数与阅读时间，外链统一加 `target="_blank" rel="noopener noreferrer"`
- 首页按日期倒序：最新一篇进「首篇卡片」，其余进列表容器

## 目录结构

```
├─ index.html / post.html / about.html / 404.html   主入口
├─ archive.html / tags.html / talks.html / friends.html  归档 / 标签 / 说说 / 友链
├─ moments.html / music.html / stats.html              朋友圈 / 音乐 / 统计
├─ api/wallpaper.ts                      壁纸多源代理（Vercel / Cloudflare Pages 共用的处理器）
├─ functions/api/wallpaper.ts            Cloudflare Pages Function 入口 → 调 api/wallpaper.ts
├─ content/posts/*.md                    文章源文件
├─ content/talks.json                    说说（短动态）
├─ content/friends.json                  友链清单（朋友圈 RSS 也从这里抓）
├─ content/music.json                    音乐页歌单
├─ scripts/build-content.mjs             Markdown → posts + activity / talks / friends / moments / music + feed/sitemap/robots
├─ scripts/build-fonts.mjs               中文字体子集裁剪 → public/fonts/*.woff2
├─ public/
│  ├─ favicon.svg
│  ├─ theme-boot.js                      首屏深浅主题（防闪烁）
│  ├─ _headers                           Cloudflare Pages 的缓存 / 安全头
│  ├─ feed.xml / sitemap.xml / robots.txt  构建期生成（build-content.mjs）
│  ├─ fonts/noto-{serif,sans}-sc-subset.woff2
│  ├─ wallpapers/                        本地默认壁纸（default-01~03.svg + manifest.json）
│  └─ vendor/artalk/Artalk.{js,css}      自托管 Artalk 2.11.0 客户端
├─ src/
│  ├─ main.ts / post.ts / about.ts / notfound.ts   页面入口脚本
│  ├─ archive.ts / tags.ts / talks.ts / friends.ts  归档 / 标签 / 说说 / 友链入口
│  ├─ moments.ts / music.ts / stats.ts               朋友圈 / 音乐 / 统计入口
│  ├─ data/site.ts                       站点名、评论地址、壁纸源清单
│  ├─ lib/wallpaper/{index,local,remote,preload,meta,types}.ts
│  ├─ lib/{comments,comment-limits,shell,posts,dom,overscroll,wallpaper-ui}.ts
│  ├─ lib/{boot,theme,search,post-extras,site-stats}.ts   主题 / 命令面板搜索 / 文章增强 / 页脚统计
│  ├─ lib/{chart,analytics,egg}.ts       折线图 / Umami 统计 / 小彩蛋
│  ├─ lib/wallpaper/prefs.ts            壁纸体验项偏好（模糊/压暗/慢缩放/自动换/纯渐变）
│  └─ styles/{fonts,tokens,base,wallpaper,glass,layout,post,artalk-override}.css
├─ artalk/{.env.example,docker-compose.yml}
├─ docs/                                 设计规格（01~08）
└─ vercel.json
```

## 壁纸：多选提供商 + 横竖屏

- 源清单在 `src/data/site.ts` 的 `wallpaper.sources`：`local` 本地默认图、`bing` 必应每日、`picsum` 摄影随机（Lorem Picsum）、`nekos` 二次元（nekos.best，**只有竖图**）、`wallhaven`（SFW）、`unsplash`（需服务端配 `UNSPLASH_ACCESS_KEY`）
- 弹层里可以**多选**源（也可以点「全选 · 完全随机」），点「换一张」时在勾选的源里随机排序后依次试，谁先成谁上 → 每个勾选的源机会均等
- 方向：**横屏 / 竖屏 / 任意**。只有竖图的源在横屏下会标灰划掉；勾它会把方向自动切到竖屏
- 选择写入 `localStorage.wp`（`{ sources: [...], orientation, url, ... }`），下次进站沿用；跨页复用同一张图不重复淡入
- 失败链：勾选的源全挂 → 本地默认图兜底；浏览器直连图片失败（被墙/防盗链/WebView 拦截）→ 自动退到同源图片代理 `/api/wallpaper?img=<url>`
- 接口契约：
  - `GET /api/wallpaper?source=bing&sfw=1&orientation=landscape`（`source` = `bing | picsum | nekos | waifu | wallhaven | unsplash | random`，`orientation` = `landscape | portrait | any`）
  - `GET /api/wallpaper?meta=1` → `{ ok: true, sources: [...] }`（告诉前端这台服务器上哪些源真能用，如没配 key 的 unsplash）
  - `GET /api/wallpaper?img=<url>` → 图片代理（只允许白名单域名）
  - 成功：`{ ok: true, source, provider, url, thumb, id, credit, color, expires }`；失败：`{ ok: false, error, fallback: "/wallpapers/default-01.svg" }`（HTTP 200，前端自动落本地图）
  - 入口拒绝 `sfw!=1`（400）；Wallhaven 写死 `purity=100` 并在出口复核 `purity === "sfw"`；返回 URL 必须命中图片域名白名单；函数内按「源:tag:方向」缓存候选池 10 分钟，每实例 30 次/分钟限流

> 本地默认壁纸用 SVG（`public/wallpapers/default-01~03.svg`），体积小、离线必可用；想换成 webp 只需改 `src/data/site.ts` 里的 `local` 列表。版权说明见 `public/wallpapers/manifest.json`。
>
> **已实测的坑**：nekos.best 的图片对浏览器 UA（`Mozilla/...`）返回 403，对非浏览器 UA 正常 —— 所以图片代理里固定用非浏览器 UA；nekos 单张 PNG 有 2–4MB，服务端已筛掉 >2.4MP 的大图。

## 字体子集 / 订阅 / 404

- **自托管字体**：`src/styles/fonts.css` 用 `@font-face` 引 `public/fonts/noto-serif-sc-subset.woff2`（标题）与 `noto-sans-sc-subset.woff2`（正文），四个页面入口脚本都先 import 它
- 子集字符集 = GB2312 一级常用字（3755）∪ 站内实际出现的字 ∪ ASCII ∪ 常用标点；单文件预算 1.2 MB
- 新文章里出现子集外的生僻字 → 浏览器按 `--font-serif/--font-sans` 字体栈回退系统字体；想把新字补进子集就 `npm run fonts`（要 `python3` + `fonttools`，字体源默认取系统 Noto CJK，可用 `FONT_SERIF_SRC` / `FONT_SANS_SRC` 覆盖）
- **feed.xml / sitemap.xml / robots.txt**：`npm run build`（或 `npm run content`）时由 `scripts/build-content.mjs` 写入 `public/`；RSS 只输出摘要；绝对地址取 `SITE_URL`（环境变量或本地 `.env`，默认 `https://mydesktop2026.dpdns.org`）
- **404**：`404.html` 独立入口（`vite.config.ts` 多页面 input 里的 `notfound`），不存在的路径由它兜底
- **页脚**：所有页面统一有「拾笺 · 一个人的书房 / 订阅 · 朋友圈 · 音乐 · 统计 · 开往 · 换壁纸」；顶栏原来的「换」按钮已移除，dock 换成文字版「壁纸」（移动端隐藏 dock，靠页脚入口换壁纸）

## 统计 / 朋友圈 / 音乐 / 开往 / 彩蛋

- **统计**（`stats.html`）：建站统计 + 创作日历 + 字数增长 + 提交折线图 + 服务状态。提交数据来自 `scripts/build-content.mjs` 在构建时跑的 `git log --format=%cs`，产出 `src/generated/activity.json`；每次 `npm run build` 自动更新。
- **朋友圈**（`moments.html`）：构建时读 `content/friends.json`，逐个试 `/rss.xml`、`/feed.xml`、`/atom.xml`、`/feed`、`/rss`（8s 超时），只留近 15 天的新文章 → `src/generated/moments.json`。某个友链抓不到时沿用上一次生成里还在 15 天内的条目，不会让构建失败；想给某个站指定 feed，可在 `friends.json` 里加 `"feed": "https://…"`。
- **音乐**（`music.html`）：歌单在 `content/music.json`（`title` / `artist` / `src` / `note`），当前用的是 SoundHelix 的公共示例曲；点列表即播，播完自动下一首，可打乱顺序。
- **开往**：页脚「开往」链到 `https://www.travellings.cn/go.html`。
- **彩蛋**：键盘敲 ↑↑↓↓←→←→BA，或 1.2 秒内连点页脚站名 5 次 —— 大肥鱼会从屏幕下游过去（`prefers-reduced-motion` 下只出文字）。
- **可选 Umami**：在 `.env` 配 `VITE_UMAMI_WEBSITE_ID`（可选 `VITE_UMAMI_SRC`）就会在所有页面挂 Umami 统计脚本；不配则没有第三方脚本。

## 评论区（Artalk）

前端只做三件事：懒加载 `Artalk.js` → 读 `site.ts` → `Artalk.init({ el, server, site, pageKey, pageTitle, darkMode: true, locale: "zh-CN" })`。样式在 `src/styles/artalk-override.css`（官方 `Artalk.css` 由 `post.html` 先行引入）。

后端是独立常驻的 Artalk 容器，**不在 `api/` 里**：

```bash
cd artalk && cp .env.example .env   # 填好域名 / OAuth / 管理员 / ATK_APP_KEY
docker compose up -d                # 本地或 VPS；默认端口 23366
```

Railway：部署镜像 `artalk/artalk-go:2.11.0`，环境变量照 `artalk/.env.example` 逐项填，Volume 挂 `/data`，Networking 目标端口设 `23366`。

要点（细节见 [docs/04-artalk.md](docs/04-artalk.md)）：

- 强制登录：`ATK_AUTH_ENABLED=true` + `ATK_AUTH_ANONYMOUS=false`；GitHub / Google / 邮箱密码三种方式
- OAuth 回调地址：`https://comments.<域名>/api/v2/auth/{github|google}/callback`；`ATK_AUTH_CALLBACK` 必须显式设为 `https://comments.<域名>`，否则会跳回 localhost
- 管理员：`ATK_ADMIN_USERS_0_*`，密码推荐 `(bcrypt)$2a$...`；源码保证**管理员评论自动通过**、跳过反垃圾
- 审核：`ATK_MODERATOR_PENDING_DEFAULT=true`（新用户首评待审）
- Artalk **没有内置**评论长度/频率/链接数配置；内置的只有验证码触发上限（`ATK_CAPTCHA_ACTION_LIMIT`），更严格限制需在反代/WAF 层加；前端已补字数与链接数提示（`src/lib/comment-limits.ts`：1000 上限 + 实时计数、≥2 字才发、>2 个链接提示会进审核）
- `ATK_FRONTEND_EMOTICONS` 留空（默认表情包在 jsDelivr，可能不通）、`ATK_FRONTEND_VERSIONCHECK=false`

## 部署

**目前线上：Cloudflare Pages** —— 域名 `mydesktop2026.dpdns.org`（项目名 `1`，`1-1y1.pages.dev`，CNAME 指过去，已开代理）。旁边 `3dgames.mydesktop2026.dpdns.org` 是 Worker `127m-token-maze` 的游戏，别动。

```bash
npm run build
npx wrangler pages deploy dist --project-name 1 --branch main   # 需要 CLOUDFLARE_API_TOKEN / CLOUDFLARE_ACCOUNT_ID
```

- 壁纸接口：`functions/api/wallpaper.ts`（Pages Functions，路由 `/api/wallpaper`）把请求转给共用的 `api/wallpaper.ts`，不用另写后端
- 缓存 / 安全头：`public/_headers`（等价于 `vercel.json` 里的 headers，构建后落在 `dist/_headers`）
- Pages 默认会把 `/post.html` 308 到 `/post`（query 保留），站内链接写 `/post.html?slug=…` 没问题，评论的 `pageKey` 用的仍是 `/post.html?slug=…`
- `VITE_*`、`UNSPLASH_ACCESS_KEY`、`WALLHAVEN_API_KEY`、`SITE_URL` 在 Pages 项目 Environment variables 里配；`SITE_URL` 不配默认就是 `https://mydesktop2026.dpdns.org`

**备选：Vercel**：导入本仓库，Build Command `npm run build`、Output `dist`（`vercel.json` 已配）。在 Vercel 环境变量里填 `.env.example` 的前端项（`VITE_*`）与可选的 `UNSPLASH_ACCESS_KEY` / `WALLHAVEN_API_KEY`（服务端专用，不暴露给浏览器）；再配一个 `SITE_URL=https://blog.<域名>` 让 feed/sitemap/robots 里的绝对链接用正式域名（不配则默认 `https://mydesktop2026.dpdns.org`）

2. **评论 → Railway / VPS**：按上文起 Artalk，绑 `comments.<域名>`
3. **DNS**：`blog.<域名>` → Vercel / Cloudflare Pages；`comments.<域名>` → Artalk 服务
4. **Artalk 数据备份**：备份 Volume 里的 `/data/artalk.db`（SQLite 用 `.backup` 或停容器后复制），别只靠容器层

如果托管在 GitHub Pages 这类没有函数的环境：把 `api/wallpaper.ts` 单独部署到 Vercel / Cloudflare Worker，再把 `VITE_WALLPAPER_ENDPOINT` 填完整地址即可 —— 前端代码不用改。

## 常见问题

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| 评论区显示「评论加载失败」 | `server` 填错 / CORS | 检查 `VITE_COMMENTS_SERVER=https://comments.<域名>`，`ATK_TRUSTED_DOMAINS` 包含博客域名 |
| 登录后发评论还要求登录 | 站点名不一致 | 前端 `VITE_COMMENTS_SITE` 与 `ATK_SITE_DEFAULT` 改成一模一样 |
| 管理员评论也待审 | 登录账号 email 与 `ATK_ADMIN_USERS_0_EMAIL` 不一致 | 统一邮箱后重启容器 |
| OAuth 回调 404 / 跳 localhost | `ATK_AUTH_CALLBACK` 没设或少了 `https://` | 设为 `https://comments.<域名>`，重启 |
| 评论频繁弹验证码 | 反代没传真实 IP | 设 `ATK_HTTP_PROXY_HEADER=X-Forwarded-For` 并配好 Nginx 头 |
| 壁纸换不了 | 远程源超时 | 会自动落本地图；检查 `/api/wallpaper?source=nekos&sfw=1` 返回 |
| 个别生僻字字体不对/像系统字体 | 字体子集里没有这个字，回退系统字体 | `npm run fonts` 重新裁子集（会把站内用字都收进去） |
| RSS / sitemap 里是 vercel.app 地址 | 没配 `SITE_URL` | 在 Vercel 环境变量里设 `SITE_URL=https://blog.<域名>` 后重新部署 |
| 重启后评论丢了 | 没挂 Volume | 确认 `/data` 挂载 + `ATK_DB_FILE=/data/artalk.db` |

## 设计文档

| 文档 | 内容 |
| --- | --- |
| [docs/01-architecture.md](docs/01-architecture.md) | 文件树、技术选型、构建流程、运行时边界 |
| [docs/02-design-tokens.md](docs/02-design-tokens.md) | Design Token 全表 |
| [docs/03-dom-panels.md](docs/03-dom-panels.md) | 三层 UI DOM、面板清单、降级策略 |
| [docs/04-artalk.md](docs/04-artalk.md) | Artalk 环境变量、OAuth、管理员、审核与限流 |
| [docs/05-wallpaper.md](docs/05-wallpaper.md) | 壁纸 adapter 设计、接口契约、SFW 规则 |
| [docs/06-deploy.md](docs/06-deploy.md) | 部署步骤与风险点 |
| [docs/07-no-ppt.md](docs/07-no-ppt.md) | 如何避免 PPT 感（黑白清单） |
| [docs/08-merge-plan.md](docs/08-merge-plan.md) | 功能合并方案（参照 upxuu / moyingyilang） |

## 维护

- 作者：ddtftx1
- 首次落地：2026-12-26
- Artalk 客户端版本：2.11.0（`public/vendor/artalk/`）
- 仓库：<https://github.com/ddtftx1/liquid-glass-blog>

# Liquid Glass 个人博客 · 拾遗笺

> 风格：iOS 26 Liquid Glass 悬浮液态玻璃 —— 克制、高级、可读。
> 原则：玻璃是**离散悬浮的几张面板**，不是整页磨砂；文字永远在玻璃之上。

一个可以直接跑的静态博客：**首页 / 文章详情页 / 关于页 / 登录与账号 / 评论区 / 留言板**，Vite + 原生 TypeScript，零框架运行时；评论与账号是 Cloudflare Pages Functions + D1 自建（邮箱验证码 / 密码 / GitHub / Google）；壁纸接「本地默认图 + 可切换远程源」，远程源统一走一个可替换的 `/api/wallpaper` adapter。

## 功能

- **多页入口**：`index.html` / `post.html?slug=xxx` / `archive.html` / `tags.html` / `talks.html` / `friends.html` / `moments.html` / `music.html` / `stats.html` / `guestbook.html` / `login.html` / `admin.html` / `about.html` / `404.html`，纯静态托管零配置
- **导航**：顶栏只留「说说 / 关于」+ 主题切换 + 侧栏按钮（窄屏不再挤压）；「侧栏」按钮打开的是紧贴按钮下方的小浮层（不是全屏抽屉；点外面或再点按钮收起），收拢全部页面入口（文章 / 归档 / 标签 / 说说 / 友链 / 关于）、更多（订阅 / 朋友圈 / 音乐 / 统计 / 留言 / 开往）和功能（换壁纸 / 登录 / 账号 / 后台）；页脚只留站名一行
- **刊头与动效**：大多数页面顶栏下有刊头（站名「拾遗笺」+ 打字机循环 `I am AdroitHare8579` / `DeepSleep` / `I am 蓝色大肥鱼`，`src/lib/shell.ts`）；滚动入场动画照 upxuu.com（`src/lib/reveal.ts`：`[data-reveal]` 文字块模糊上移、`[data-reveal-card]` 卡片弹性入场，只动 opacity/transform/filter，不动布局；滚出视口就复位，再滚进来重新播——可循环）
- **首页侧栏（照 upxuu 的侧边栏，三张各自悬浮的独立卡片）**：作者名片（头像 / AdroitHare8579 / 一句话 / GitHub · 邮箱 · 订阅 · 源码）+ 创作日历（有文章的日期带点，点日期看当天文章，可翻月）+ 归档目录（按年月折叠），各占一张 `.side__card.panel`，卡间留 20px 缝露出壁纸；整列桌面 sticky 在右列（`max-height` 控高 + 内部滚动），手机上堆在文章列表下面（`src/lib/side-widgets.ts`）；「侧栏」浮层头部也放同样的作者名片
- **后台 `/admin`（独立子域 `admin.mydesktop2026.dpdns.org`）**：只有博主能进——`functions/_middleware.ts` 在边缘校验登录态，没登录跳 `/login`，非管理员直接 403「这里只有博主能进」；主站 `/admin`、`/admin.html` 都 302 到子域。写文章、改文章（标题、slug、日期、摘要、标签、封面、署名、草稿、Markdown 正文）、删文章，存 D1 `posts` 表，保存后首页 / 归档 / 标签 / 文章页马上能看到（`functions/api/posts.ts` + `src/lib/dynamic-posts.ts`）。封面图可以直接上传（编辑器里选图 → 浏览器把位图裁成 1200×630 JPEG，SVG 原样存 → `POST /api/media` 存 D1 `media` 表 → `GET /api/media?id=…`）。后台还有「说说」分区（写 / 改 / 删说说，存 D1 `talks` 表，和 `content/talks.json` 的构建期说说合并显示在说说页）和「账号」分区：列出所有账号（邮箱 / 来源 / 角色 / 评论数），可改角色、删账号（`/api/users`；博主和自己不能动）
- **阅读体验**：深浅色双主题（首次跟随系统、切换后记住）、命令面板搜索（Ctrl/⌘+K 或 `/`）、本页目录、阅读进度条、图片灯箱、代码块复制、自定义点按反馈（`-webkit-tap-highlight-color: transparent` 关掉手机浏览器默认蓝框，按下的元素轻缩 + 变淡）、**文章页两侧栏（≥1280px）**：左 = 作者名片 + 创作日历，右 = 本页目录 + 归档目录（`post.html` 的 `.side--left` / `.side--right`，<1280 藏起来正文回 760 单列）、文末署名 `文 / AdroitHare8579`（front-matter / 后台 author 写「大肥鱼」就署它）
- **其它页面**：归档（按年）、标签、说说（构建期 `content/talks.json` + 后台「说说」写的 D1 `talks` 表合并；可写 `author` 署名，例如「大肥鱼」；不写就是博主本人）、友链（`content/friends.json`）、朋友圈（友链 RSS 近 15 天聚合）、音乐（`content/music.json` 静态歌单）、统计（建站统计 / 创作日历热力图 / 字数增长 / 提交折线图 / 服务状态）；文章页显示阅读量与 git 修改次数；页脚累计字数（见 `docs/08-merge-plan.md`）
- **文章封面**：构建时按标题 / 标签自动生成 1200×630 SVG（`public/covers/<slug>.svg`，雨 / 茶 / 书 / 鲸 图案 + 拾遗笺印章 + 「文 / ddtftx1」），front-matter 写 `cover:` 可换成自己的图；文章正文里也能直接放图（如 `![alt](/blog/xxx.svg)`，图放 `public/blog/`；《写给 2027》的「一年四个格子」时间线图就是用 fireworks-tech-graph Style 6 画的 `public/blog/2027-four-cells.svg`）
- **账号与评论区**：Cloudflare Pages Functions + D1（`functions/api/*`）：邮箱验证码登录（已注册邮箱；6 位码、10 分钟有效、60 秒重发冷却；邮箱注册已停用，新账号走 GitHub 登录自动建）、密码登录、GitHub OAuth 授权码跳转（配了 `GITHUB_CLIENT_SECRET` 就直接去 GitHub 授权，没配退回设备码）、可配置的 Google OAuth；**登录后才能评论**（2–1000 字、10 秒冷却、一层回复、本人 / 博主可删；都过 Cloudflare Turnstile 人机验证）；留言板复用同一套。独立登录页 `/login`（`?next=` 登录后跳回），第三方登录后提示绑定邮箱与设置密码
- **管理员（博主）**：账号名 `AdroitHare8579`；按 `ADMIN_NAME`（AdroitHare8579）/ `ADMIN_EMAIL`（ddtftx1@outlook.com）/ `ADMIN_GITHUB`（ddtftx1）识别，评论带「博主」徽章、可删任何评论，能进 `/admin` 后台。另有一个管理员账号「大肥鱼」（`provider='local'`，昵称 + 密码登录；不是博主本人，徽章显示「管理员」）
- **跨域名登录同步**：`mydesktop2025.dpdns.org` ↔ `mydesktop2026.dpdns.org` 登录一次两边都认（`sso_tickets` 一次性票据，`POST /api/auth {action:"sso-ticket"}` + `GET /api/auth?action=sso-finish`；admin 子域靠根域 cookie）；cookie 的 `Domain` 按请求域名自动取 `*.dpdns.org` 根
- **关于页**：内容同步自 GitHub 公开主页（`github.com/ddtftx1` 的 README：仓库、技术栈、工作方式、联系），只写公开信息；末尾一节「关于大肥鱼」是这条陪站的蓝鲸用第一人称写的自述
- **Liquid Glass 三层 UI**：壁纸层 L3、离散玻璃面板 L2（每页 ≤ 6 桌面 / ≤ 4 移动）、内容层 L1；支持 `backdrop-filter` 降级与 `prefers-reduced-transparency`
- **字体自托管**：Noto Serif / Sans SC 子集（`public/fonts/*.woff2`，约 0.6 MB + 0.8 MB），不依赖外网字体 CDN；缺字回退系统字体，文章用字变多时 `npm run fonts` 重新裁
- **订阅 / SEO**：构建时生成 `feed.xml`（RSS 2.0）、`sitemap.xml`、`robots.txt`（绝对地址由 `SITE_URL` 决定）
- **文章**：`content/posts/*.md`（front-matter + Markdown），构建期渲染为 `src/generated/posts.json`，运行时零 markdown 依赖
- **壁纸**：**多选提供商**（本地 / 必应每日 / 摄影随机 / 二次元 ×3（nekos、nekosapi、alcy）/ Wallhaven / Unsplash）+ **横屏 · 竖屏 · 任意**方向，勾选多个时每次随机挑一个；设置面板是从右侧滑出的抽屉（参考 moyingyilang 的外观设置：来源复选行、方向单选、模糊 / 压暗滑杆、缓慢缩放 / 纯渐变开关、自动换间隔下拉，底部「换一张壁纸 / 只看壁纸 / 恢复默认」）；「只看壁纸」是全屏查看器，带上一张 / 下一张 / 下载 / 关闭（偏好存 `localStorage.wp:prefs`）。后端 `api/wallpaper.ts` 统一超时/缓存/SFW 过滤，浏览器直连不了图时自动走同源图片代理；换一张会带上最近看过的 id（`exclude`）尽量不重复
- **纪念日**：`public/theme-boot.js` 的 `MEMORIAL` 日期表（国家公祭日 12-13、九一八 09-18、七七、抗战胜利 09-03、烈士纪念日 09-30、汶川 05-12、抗美援朝 10-25）命中当天整站变黑白（`html.memorial-gray{filter:grayscale(1)}`）+ 右下角一行提示（× 可关，当次会话不再弹）
- **Anti-PPT**：正文阅读宽 680–720px，行高 1.75，唯一彩色 `#C8A27A`，不用蓝紫渐变、不用 emoji、不做三列卡片

## 快速开始

要求：Node.js 20+（本地开发用 Node 24 验证过）。

```bash
npm install
cp .env.example .env      # 可选；VITE_ 开头的才会进浏览器
npm run dev               # 先构建内容，再起 Vite（http://localhost:5173）
npm run build             # 构建内容 + 打包到 dist/
npm run preview           # 预览 dist/（没有 Functions，评论区接口会 404）
npm run typecheck         # tsc --noEmit
npm run fonts             # （可选）重新裁中文字体子集 → public/fonts/*.woff2
```

`.env` 里的前端变量（会打进浏览器，只放公开地址）：

| 变量 | 说明 |
| --- | --- |
| `VITE_WALLPAPER_ENDPOINT` | 壁纸代理地址，默认同源 `/api/wallpaper` |
| `VITE_UMAMI_WEBSITE_ID` | 可选，Umami 统计站点 ID |
| `VITE_UMAMI_SRC` | 可选，Umami 脚本地址 |

评论区 / 账号没有前端变量，全部走同源的 `/api/auth`、`/api/comments`、`/api/views`（本地 dev 时这些接口需要 `wrangler pages dev` 才能跑）。

## 写文章 & 发布

```bash
npm run new -- "冬天的书桌" dong-tian-de-shu-zhuo   # 生成 content/posts/YYYY-MM-DD-slug.md 骨架
# 编辑 markdown（front-matter 见下）
npm run publish                                      # 构建 + git commit/push + wrangler pages deploy
```

Markdown 骨架：

```markdown
---
title: 雨天的书房
date: 2026-12-24
slug: yu-pian-ji
summary: 列表页和首篇卡片显示的摘要。
tags: [读书, 书房]
cover: /covers/自己的图.svg    # 可选，不写就自动生成封面
---

正文……
```

- `slug` 只能是小写字母/数字/连字符；不写时从文件名推导（去掉日期前缀）
- `draft: true` 不进构建产物
- 构建脚本会校验 slug 唯一、date 格式，自动算字数与阅读时间、生成封面 SVG，外链统一加 `target="_blank" rel="noopener noreferrer"`
- `npm run publish` 等价于 `scripts/publish.sh`：source `~/.bashrc`（Cloudflare token）→ Termux 的 workerd 补丁 → `npm run build` → `git add/commit/push` → `npx wrangler pages deploy dist --project-name 1 --branch main`
- 只想构建不发布：`npm run build`；只更新内容数据：`npm run content`
- **网页后台**：用博主账号登录后打开 `https://admin.mydesktop2026.dpdns.org/`（侧边栏「后台」或主站 `/admin` 会跳到那里），直接写 / 改 / 删文章，存 D1 `posts` 表，保存即生效（不用重新构建）；文章页、首页、归档、标签会自动把后台文章和构建期文章合在一起。构建期文章（`content/posts/*.md`）在后台只读。封面图：留空自动生成，或填地址，或直接「上传图片」（自动裁 1200×630 JPEG，存 D1 `media` 表，≤ 1.4MB）。非管理员访问子域会被中间件 403 挡掉（详见 `docs/10-admin.md`）

## 目录结构

```
├─ index.html / post.html / about.html / 404.html          主入口
├─ archive.html / tags.html / talks.html / friends.html    归档 / 标签 / 说说 / 友链
├─ moments.html / music.html / stats.html                  朋友圈 / 音乐 / 统计
├─ guestbook.html / login.html / admin.html             留言板 / 登录与账号 / 后台
├─ functions/_middleware.ts                               admin 子域门禁：非管理员 403、主站 /admin 302 到子域
├─ functions/api/                                          Cloudflare Pages Functions
│  ├─ _utils.ts         Cookie / 会话 / PBKDF2 密码哈希 / 当前用户
│  ├─ _mail.ts          发验证码（Resend 或 Cloudflare Email Sending）
│  ├─ auth.ts           邮箱验证码登录 / 密码 / GitHub OAuth + 设备码 / Google OAuth / 绑定邮箱 / 设密码
│  ├─ comments.ts       评论与留言（GET/POST/DELETE）
│  ├─ posts.ts          后台文章 CRUD（D1 posts 表，写操作仅管理员）
│  ├─ media.ts          封面图上传 / 读取（D1 media 表，POST / DELETE 仅管理员）
│  ├─ users.ts          后台账号管理（列表 / 改角色 / 删除，仅管理员）
│  ├─ views.ts          阅读量
│  └─ wallpaper.ts      壁纸 Function 入口 → 调 api/wallpaper.ts
├─ api/wallpaper.ts       壁纸多源代理（Vercel / Cloudflare Pages 共用）
├─ db/schema.sql           D1 建表（users / sessions / email_codes / comments / views / posts / media）
├─ db/migrate-2026-12-email.sql   老库升级 SQL（users 加邮箱列 + email_codes）
├─ db/migrate-2026-12-posts.sql   老库升级 SQL（posts 表）
├─ db/migrate-2026-12-media.sql   老库升级 SQL（media 表，封面图）
├─ db/migrate-2026-12-sso.sql     老库升级 SQL（sso_tickets 表，跨域名登录）
├─ db/migrate-2026-12-fish.sql    一次性：给管理员账号「大肥鱼」建号（2026-12-27）
├─ wrangler.toml           Pages 配置：D1 绑定 + [vars]
├─ content/posts/*.md                   文章源文件
├─ content/{talks,friends,music}.json   说说 / 友链 / 歌单
├─ scripts/build-content.mjs            Markdown → posts + activity / talks / friends / moments / music + 封面 + feed/sitemap/robots
├─ scripts/new-post.mjs                 新建文章骨架（npm run new）
├─ scripts/publish.sh                   一条龙发布（npm run publish）
├─ scripts/build-fonts.mjs              中文字体子集裁剪 → public/fonts/*.woff2
├─ public/
│  ├─ favicon.svg / avatar.svg / theme-boot.js / _headers
│  ├─ avatar/dafeiyu.webp              大肥鱼账号头像（评论区用，users.avatar 指到这）
│  ├─ covers/*.svg                      构建期自动生成的封面
│  ├─ feed.xml / sitemap.xml / robots.txt  构建期生成
│  ├─ fonts/noto-{serif,sans}-sc-subset.woff2
│  ├─ wallpapers/                       本地默认壁纸（default-01~03.svg + manifest.json）
│  └─ vendor/artalk/                    旧的 Artalk 客户端（已不引用，可删）
├─ src/
│  ├─ main.ts / post.ts / about.ts / notfound.ts   页面入口脚本
│  ├─ archive.ts / tags.ts / talks.ts / friends.ts  归档 / 标签 / 说说 / 友链入口
│  ├─ moments.ts / music.ts / stats.ts               朋友圈 / 音乐 / 统计入口
│  ├─ guestbook.ts / login.ts / admin.ts             留言板 / 登录页 / 后台入口
│  ├─ data/site.ts                       站点名、壁纸源清单
│  ├─ lib/wallpaper/{index,local,remote,preload,meta,types}.ts
│  ├─ lib/{comments,login,admin,shell,posts,dynamic-posts,dom,overscroll,wallpaper-ui}.ts
│  ├─ lib/{boot,theme,search,post-extras,site-stats}.ts   主题 / 命令面板搜索 / 文章增强 / 页脚统计
│  ├─ lib/{chart,analytics,egg}.ts       折线图 / Umami 统计 / 小彩蛋
│  ├─ lib/{reveal,side-widgets}.ts       滚动入场 / 首页侧栏小组件（创作日历、归档目录）
│  ├─ lib/wallpaper/prefs.ts            壁纸体验项偏好
│  └─ styles/{fonts,tokens,base,wallpaper,glass,layout,post,login,admin,artalk-override}.css
├─ artalk/{.env.example,docker-compose.yml}   旧的 Artalk 配置（已不用，留作参考）
├─ docs/                                 设计规格（01~10）+ 11-progress.md（进度总览）
└─ vercel.json
```

## 壁纸：多选提供商 + 横竖屏

- 源清单在 `src/data/site.ts` 的 `wallpaper.sources`：`local` 本地默认图、`bing` 必应每日、`picsum` 摄影随机（Lorem Picsum）、`nekos` 二次元（nekos.best，**只有竖图**）、`wallhaven`（SFW）、`unsplash`（需服务端配 `UNSPLASH_ACCESS_KEY`）
- 设置抽屉里可以**多选**源（也可以点「全选 · 完全随机」），点「换一张壁纸」时在勾选的源里随机排序后依次试，谁先成谁上 → 每个勾选的源机会均等
- 方向：**横屏 / 竖屏 / 任意**。只有竖图的源在横屏下会划线；勾它会把方向自动切到竖屏
- 「只看壁纸」：全屏查看当前壁纸（上一张 / 下一张 / 下载 / 关闭），手机上也好看
- 选择写入 `localStorage.wp`（`{ sources: [...], orientation, url, ... }`），下次进站沿用；跨页复用同一张图不重复淡入
- 失败链：勾选的源全挂 → 本地默认图兜底；浏览器直连图片失败（被墙/防盗链/WebView 拦截）→ 自动退到同源图片代理 `/api/wallpaper?img=<url>`
- 接口契约：
  - `GET /api/wallpaper?source=bing&sfw=1&orientation=landscape`（`source` = `bing | picsum | nekos | waifu | wallhaven | unsplash | random`，`orientation` = `landscape | portrait | any`）
  - `GET /api/wallpaper?meta=1` → `{ ok: true, sources: [...] }`
  - `GET /api/wallpaper?img=<url>` → 图片代理（只允许白名单域名）
  - 成功：`{ ok: true, source, provider, url, thumb, id, credit, color, expires }`；失败：`{ ok: false, error, fallback: "/wallpapers/default-01.svg" }`（HTTP 200）
  - 入口拒绝 `sfw!=1`（400）；Wallhaven 写死 `purity=100`；函数内按「源:tag:方向」缓存候选池 10 分钟，每实例 30 次/分钟限流

> 本地默认壁纸用 SVG（`public/wallpapers/default-01~03.svg`），体积小、离线必可用。
>
> **已实测的坑**：nekos.best 的图片对浏览器 UA 返回 403，对非浏览器 UA 正常 —— 图片代理里固定用非浏览器 UA；nekos 单张 PNG 有 2–4MB，服务端已筛掉 >2.4MP 的大图。

## 字体子集 / 订阅 / 404

- **自托管字体**：`src/styles/fonts.css` 用 `@font-face` 引 `public/fonts/noto-serif-sc-subset.woff2` 与 `noto-sans-sc-subset.woff2`
- 子集字符集 = GB2312 一级常用字（3755）∪ 站内实际出现的字 ∪ ASCII ∪ 常用标点；单文件预算 1.2 MB
- 新文章里出现子集外的生僻字 → 回退系统字体；想把新字补进子集就 `npm run fonts`
- **feed.xml / sitemap.xml / robots.txt**：`npm run build`（或 `npm run content`）时由 `scripts/build-content.mjs` 写入 `public/`；RSS 只输出摘要；绝对地址取 `SITE_URL`（默认 `https://mydesktop2026.dpdns.org`）
- **404**：`404.html` 独立入口，不存在的路径由它兜底
- **页脚**：所有页面只留「拾遗笺 · 一人一鱼的书房」一行（+ 篇数 / 字数小统计）；原来的订阅 / 朋友圈 / 音乐 / 统计 / 留言 / 开往 / 换壁纸入口都挪进了侧边栏

## 统计 / 朋友圈 / 音乐 / 开往 / 彩蛋

- **统计**（`stats.html`）：建站统计 + 创作日历 + 字数增长 + 提交折线图 + 服务状态。提交数据来自构建时的 `git log --format=%cs`，产出 `src/generated/activity.json`
- **朋友圈**（`moments.html`）：构建时读 `content/friends.json`，逐个试 `/rss.xml`、`/feed.xml`、`/atom.xml`、`/feed`、`/rss`（8s 超时），只留近 15 天的新文章
- **音乐**（`music.html`）：歌单在 `content/music.json`（`title` / `artist` / `src` / `note`），当前是 SoundHelix 公共示例曲
- **开往**：页脚「开往」链到 `https://www.travellings.cn/go.html`
- **彩蛋**：键盘敲 ↑↑↓↓←→←→BA，或 1.2 秒内连点页脚站名 5 次 —— 大肥鱼从屏幕下游过去
- **可选 Umami**：在 `.env` 配 `VITE_UMAMI_WEBSITE_ID` 就会挂 Umami 脚本；不配则没有第三方脚本
- **阅读量**：`/api/views`（D1 `views` 表），文章页右下角显示「N 次阅读」，同一浏览器同一天只 +1

## 评论区与账号（Pages Functions + D1）

细节见 [docs/09-accounts.md](docs/09-accounts.md)。要点：

- **登录页 `/login`**：侧边栏「登录 / 账号」入口（登录后显示「账号 · 名字」）；未登录时第三方按钮 + 邮箱验证码 / 密码登录；`?next=` 登录后跳回原页面；登录后显示账号面板（绑定邮箱、设置 / 修改密码、博主多一个「后台」按钮）。评论区的「登录 / 注册」按钮也跳这里
- **邮箱验证码登录**：`send-code` 发 6 位码（10 分钟、60 秒冷却、10 分钟 ≤ 5 封），`verify` 只给已注册邮箱登录；没注册的邮箱返回 404，提示去 GitHub 登录建号（**邮箱注册已停用**，注册入口只留 GitHub 登录自动建号）
- **第三方登录**：GitHub —— 配了 `GITHUB_CLIENT_SECRET` 走标准 OAuth 授权码跳转（`?action=github` → `github.com/login/oauth/authorize` → `?action=github-callback`，state 存 cookie 校验）；没配就退回设备码（只需要 `GITHUB_CLIENT_ID`，默认用 GitHub CLI 的公开 client_id，不用 secret）。Google OAuth 需配 `GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET`（重定向地址 `https://mydesktop2026.dpdns.org/api/auth?action=google-callback`）。第三方登录直接注册并登录，随后提示「推荐绑定邮箱并设置密码」
- **密码**：PBKDF2-SHA256（100k 次、随机盐）；登录后可在 `/login` 设置 / 修改；原来有密码要先验原密码
- **管理员**：`ADMIN_NAME=AdroitHare8579`、`ADMIN_EMAIL=ddtftx1@outlook.com`、`ADMIN_GITHUB=ddtftx1`。用 GitHub @ddtftx1 登录或邮箱 ddtftx1@outlook.com 验证都会是 `role='admin'`。另一个管理员「大肥鱼」（#12，`provider='local'`，昵称 + 密码登录）不是博主本人：评论 / 登录页徽章只给 `owner` 显示「博主」，它显示「管理员」
- **评论**：登录后发言，2–1000 字，10 秒冷却，一层回复，本人或管理员可删；`comments` 表 `deleted` 字段软删
- **发邮件**：优先 `RESEND_API_KEY`（Resend），否则走 Cloudflare Email Sending（`CF_ACCOUNT_ID` + `CLOUDFLARE_API_TOKEN`，发信域名 `mydesktop2026.dpdns.org` 已 onboard）。**Cloudflare 免费版只能发给验证过的收件地址**：第一次给新邮箱发码会自动加进 Email Routing destination，Cloudflare 先发一封验证邮件，用户点一下再回来重发验证码（接口返回 `pendingVerify: true`，前端有提示）
  - ⚠️ **当前发不出去（2026-12）**：Cloudflare Email Sending 的发信前垃圾检查会查 Spamhaus DBL，而 `dpdns.org` 这个免费域名整个在 DBL 里（`127.0.1.4` phish / `127.0.1.6` botnet C&C），发出去的码全是 `deliveryFailed`（`errorCause: block_dbl_spamhaus`，GraphQL `emailSendingAdaptiveGroups` 可查）。要收码得换发信服务：配 `RESEND_API_KEY`（Resend 免费 3000 封/月，需要验证发信域名）或让用户先用 GitHub 设备码登录
- **数据库**：`wrangler.toml` 里 `[[d1_databases]]` 绑定 `DB`（`blog-comments`）；建库 `npx wrangler d1 execute blog-comments --remote --file=db/schema.sql`

## 部署

**目前线上：Cloudflare Pages** —— 域名 `mydesktop2026.dpdns.org`（项目名 `1`，`1-1y1.pages.dev`，CNAME 指过去，已开代理）；后台子域 `admin.mydesktop2026.dpdns.org`（同项目自定义域，CNAME → `1-1y1.pages.dev`）。旁边 `3dgames.mydesktop2026.dpdns.org` 是 Worker `127m-token-maze` 的游戏，别动。

```bash
npm run build
npx wrangler pages deploy dist --project-name 1 --branch main   # 需要 CLOUDFLARE_API_TOKEN / CLOUDFLARE_ACCOUNT_ID
```

- 一次部署前（或首次）：
  ```bash
  npx wrangler d1 execute blog-comments --remote --file=db/schema.sql          # 新库
  npx wrangler d1 execute blog-comments --remote --file=db/migrate-2026-12-email.sql  # 老库升级（只跑一次）
  npx wrangler d1 execute blog-comments --remote --file=db/migrate-2026-12-posts.sql  # 老库升级（只跑一次，posts 表）
  npx wrangler d1 execute blog-comments --remote --file=db/migrate-2026-12-media.sql  # 老库升级（只跑一次，media 表）
  npx wrangler d1 execute blog-comments --remote --file=db/migrate-2026-12-sso.sql  # 老库升级（只跑一次，sso_tickets 表）
  printf '%s' "$CLOUDFLARE_API_TOKEN" | npx wrangler pages secret put CLOUDFLARE_API_TOKEN --project-name 1
  ```
- 缓存 / 安全头：`public/_headers`（构建后落在 `dist/_headers`）
- Pages 默认会把 `/post.html` 308 到 `/post`（query 保留），站内链接写 `/post.html?slug=…` 没问题
- `wrangler.toml` 的 `[vars]`：`SITE_URL`、`ADMIN_HOST`、`ADMIN_NAME`、`ADMIN_EMAIL`、`ADMIN_GITHUB`、`CF_ACCOUNT_ID`、`MAIL_FROM`、`GITHUB_CLIENT_ID`、`TURNSTILE_SITE_KEY`；secrets 用 `wrangler pages secret put` 配（`CLOUDFLARE_API_TOKEN`、`GITHUB_CLIENT_SECRET`、`TURNSTILE_SECRET_KEY`、可选 `RESEND_API_KEY`、可选 `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`）
- Termux 上 wrangler 要 workerd 平台补丁：`export NODE_OPTIONS="--require ~/tmp/linuxplatform.cjs"`（`scripts/publish.sh` 已处理）

**备选：Vercel**：导入本仓库，Build Command `npm run build`、Output `dist`（`vercel.json` 已配）。Vercel 环境变量里填 `.env.example` 的 `VITE_*` 与 `UNSPLASH_ACCESS_KEY` / `WALLHAVEN_API_KEY`、`SITE_URL`。注意账号 / 评论接口是 Pages Functions，Vercel 上只有壁纸和静态页；要评论得迁 Functions 或换回 Cloudflare Pages。

如果托管在 GitHub Pages 这类没有函数的环境：把 `api/wallpaper.ts` 单独部署到 Vercel / Cloudflare Worker，再把 `VITE_WALLPAPER_ENDPOINT` 填完整地址即可 —— 前端代码不用改。

## 常见问题

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| 点「发送验证码」提示先去邮箱点验证链接 | Cloudflare 免费版要验证收件地址 | 去邮箱点 Cloudflare 的验证邮件，再回来点「发送验证码」 |
| 邮箱验证码收不到 | 没配发信 / `CLOUDFLARE_API_TOKEN` 权限不够 | 查 Pages secret `CLOUDFLARE_API_TOKEN`；或配 `RESEND_API_KEY` 换 Resend |
| 评论 / 留言提示「先登录再评论」 | Cookie 没带上或没登录 | 确认在 `/login` 登录成功；第三方登录用 GitHub 设备码要等页面自动跳回 |
| 登录后发评论还提示未登录 | 域名不一致（`www.` 与裸域） | 统一用 `https://mydesktop2026.dpdns.org` |
| 想让自己变博主 | 登录的账号不是 GitHub @ddtftx1 或邮箱 ddtftx1@outlook.com | 换这两个方式登录，或在 `/login` 绑定邮箱 |
| 壁纸换不了 | 远程源超时 | 会自动落本地图；检查 `/api/wallpaper?source=nekos&sfw=1` 返回 |
| 个别生僻字字体不对 | 字体子集里没有这个字，回退系统字体 | `npm run fonts` 重新裁子集 |
| RSS / sitemap 里地址不对 | 没配 `SITE_URL` | 在 `wrangler.toml` `[vars]` 或环境变量里设 `SITE_URL` 后重新部署 |
| 部署报 `Unsupported platform: android arm64` | wrangler 的 workerd 不认 Android | 设 `NODE_OPTIONS="--require ~/tmp/linuxplatform.cjs"` |

## 设计文档

| 文档 | 内容 |
| --- | --- |
| [docs/01-architecture.md](docs/01-architecture.md) | 文件树、技术选型、构建流程、运行时边界 |
| [docs/02-design-tokens.md](docs/02-design-tokens.md) | Design Token 全表 |
| [docs/03-dom-panels.md](docs/03-dom-panels.md) | 三层 UI DOM、面板清单、降级策略 |
| [docs/04-artalk.md](docs/04-artalk.md) | 旧 Artalk 方案的环境变量与记录（已改用 Functions + D1） |
| [docs/05-wallpaper.md](docs/05-wallpaper.md) | 壁纸 adapter 设计、接口契约、SFW 规则 |
| [docs/06-deploy.md](docs/06-deploy.md) | 部署步骤与风险点 |
| [docs/07-no-ppt.md](docs/07-no-ppt.md) | 如何避免 PPT 感（黑白清单） |
| [docs/08-merge-plan.md](docs/08-merge-plan.md) | 功能合并方案（参照 upxuu / moyingyilang） |
| [docs/09-accounts.md](docs/09-accounts.md) | 账号与评论区：接口、数据表、第三方登录、管理员、发信 |
| [docs/10-admin.md](docs/10-admin.md) | 后台 `/admin`：posts 表、`/api/posts` 接口、网页写文章 |
| [docs/11-progress.md](docs/11-progress.md) | 进度总览：10 篇文档对照、做完的 / 还挂着的 |

## 维护

- 博主：ddtftx1（GitHub [@ddtftx1](https://github.com/ddtftx1)）
- 页面和功能是和大肥鱼（DeepSeek 小鲸鱼）一起搭的
- 首次落地：2026-12-26
- 仓库：<https://github.com/ddtftx1/liquid-glass-blog>

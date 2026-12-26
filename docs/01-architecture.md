# 01 · 项目文件树与技术选型

## 1. 项目文件树

```
liquid-glass-blog/
├─ index.html                 首页（文章列表）
├─ post.html                  文章详情页（?slug=xxx）
├─ about.html                 关于页
├─ 404.html                   404 页（找不到这一页）
├─ archive.html               归档页（按年）
├─ tags.html                  标签页
├─ talks.html                 说说页
├─ friends.html               友链页
├─ moments.html               朋友圈（友链 RSS 聚合，近 15 天）
├─ music.html                 音乐播放器（静态歌单）
├─ stats.html                 统计（建站统计 / 创作日历 / 字数增长 / 提交折线图 / 服务状态）
├─ package.json
├─ vite.config.ts             多页面入口 + API 代理 local 开发
├─ tsconfig.json
├─ .env.example               只放占位符，绝不提交真实值
├─ .gitignore
├─ vercel.json                前端托管配置（缓存、安全头、函数路由）
├─ README.md
│
├─ api/                       壁纸处理器（Vercel Function / Cloudflare Pages Function 共用）
│  └─ wallpaper.ts            GET /api/wallpaper  壁纸多源代理（唯一后端接口）
├─ functions/
│  └─ api/wallpaper.ts        Cloudflare Pages Function 入口 → 调 api/wallpaper.ts
│
├─ content/
│  ├─ posts/                  文章源文件（Markdown + front-matter）
│  ├─ talks.json              说说（短动态）
│  ├─ friends.json            友链清单（朋友圈 RSS 也从这里抓）
│  └─ music.json              音乐页歌单（title / artist / src / note）
│     ├─ 2026-12-24-yu-pian-ji.md
│     ├─ 2026-12-18-zao-chen-de-cha.md
│     └─ 2026-12-10-yi-ge-ren-de-shu-fang.md
│
├─ scripts/
│  ├─ build-content.mjs       构建期生成 posts/activity/talks/friends/moments/music.json + feed/sitemap/robots
│  └─ build-fonts.mjs         中文字体子集裁剪 → public/fonts/*.woff2
│
├─ public/
│  ├─ favicon.svg
│  ├─ theme-boot.js           首屏深浅主题（防闪烁）
│  ├─ _headers                Cloudflare Pages 的缓存 / 安全头
│  ├─ wallpapers/             本地兜底壁纸（矢量 svg，体积小、离线可用）
│  │  ├─ default-01.svg
│  │  ├─ default-02.svg
│  │  ├─ default-03.svg
│  │  └─ manifest.json
│  ├─ fonts/                  自托管子集字体（noto-serif-sc-subset.woff2 / noto-sans-sc-subset.woff2）
│  ├─ feed.xml / sitemap.xml / robots.txt  构建期生成（build-content.mjs，产物随仓库提交）
│  └─ vendor/artalk/          自托管 Artalk 客户端（不依赖 jsDelivr）
│     ├─ Artalk.js
│     └─ Artalk.css
│
├─ src/
│  ├─ main.ts                 入口：路由判断、壁纸、导航、dock
│  ├─ post.ts                 文章页入口：渲染正文、上一篇/下一篇、挂载 Artalk
│  ├─ about.ts
│  ├─ notfound.ts             404 页入口脚本
│  ├─ archive.ts / tags.ts / talks.ts / friends.ts / moments.ts / music.ts / stats.ts   内页入口
│  ├─ generated/              构建产物（不入库，.gitignore）
│  │  ├─ posts.json / talks.json / friends.json
│  │  ├─ activity.json        git 提交按天计数（统计页）
│  │  ├─ moments.json         友链 RSS 近 15 天聚合
│  │  └─ music.json           音乐歌单
│  ├─ data/
│  │  └─ site.ts              站点名、导航项、评论服务地址、默认壁纸
│  ├─ lib/
│  │  ├─ wallpaper/
│  │  │  ├─ index.ts          createWallpaper(): 选源 → 预加载 → 淡入 → 存 localStorage
│  │  │  ├─ types.ts          Wallpaper / WallpaperAdapter 类型
│  │  │  ├─ local.ts          local adapter（默认源 / 兜底）
│  │  │  ├─ remote.ts         remote adapter（统一走后端 /api/wallpaper）
│  │  │  ├─ preload.ts        Image.decode() 预加载，超时即回退
│  │  │  └─ prefs.ts          壁纸体验项（模糊/压暗/慢缩放/自动换/纯渐变，localStorage wp:prefs）
│  │  ├─ comments.ts          Artalk.init 封装（读取 data/site.ts）
│  │  ├─ boot.ts              各页共用启动（主题+搜索+壁纸+页脚统计）
│  │  ├─ theme.ts             深浅主题切换
│  │  ├─ search.ts            命令面板搜索（Ctrl/⌘+K、/）
│  │  ├─ post-extras.ts       目录/进度条/灯箱/代码复制
│  │  ├─ site-stats.ts        页脚字数统计
│  │  ├─ comment-limits.ts    评论区前端限制：字数上下限 + 链接数提示
│  │  ├─ overscroll.ts        顶部下拉锁越界回弹
│  │  ├─ shell.ts             导航高亮、dock 显隐
│  │  ├─ chart.ts             极简 SVG 折线图（悬停明细 / 滚动均值）
│  │  ├─ analytics.ts         可选 Umami 统计脚本注入（VITE_UMAMI_WEBSITE_ID）
│  │  ├─ egg.ts               小彩蛋：大肥鱼游过（Konami / 连点页脚站名）
│  │  ├─ wallpaper-ui.ts      壁纸弹层交互 + 体验项控件
│  │  ├─ posts.ts / dom.ts    列表渲染 / 小工具（el / qs / on）
│  └─ styles/
│     ├─ fonts.css            自托管字体 @font-face（→ public/fonts/*.woff2）
│     ├─ tokens.css           全部 CSS 变量（见 02 文档）
│     ├─ base.css             reset、字体、排版基础
│     ├─ wallpaper.css        L3 壁纸层
│     ├─ glass.css            L2 液态玻璃材质类
│     ├─ layout.css           导航胶囊 / 主列 / 侧栏 / dock
│     ├─ post.css             文章正文排版（引用、代码块、图注）
│     └─ artalk-override.css  评论区覆盖样式（Artalk 加载后引入）
│
└─ docs/                      本规格文档
```

### 目录约定的两条硬规则

- `api/` 只放**不是常驻服务**的函数（壁纸代理）。Artalk 是常驻服务，**不放在这里**，单独部署到 Railway。
- Artalk 的 `pageKey` 用**相对路径**（`/post.html?slug=xxx`），不用绝对 URL —— 换域名历史评论不会丢（Artalk 官方建议相对路径）。

## 2. 技术选型与理由

| 层 | 选择 | 理由 |
| --- | --- | --- |
| 构建 | **Vite** + 原生 TS，无框架 | 三个静态页，不需要 React/Vue 的运行时开销；无框架 = 首屏 JS 可控 |
| 页面 | **多页面**（index / post / about / 404） | 纯静态托管直接可用，不用配 SPA fallback 规则；SEO 友好 |
| 文章 | **Markdown + front-matter**，构建期渲染 | 写作体验好；构建期用 `marked` 转 HTML，运行时零 markdown 依赖 |
| 路由 | `post.html?slug=xxx` | GitHub Pages / Vercel / Netlify 都零配置可用；不用 rewrite |
| 评论 | **Artalk 2.11 官方前端 + 自托管后端** | 强制登录、多 OAuth、管理员徽章/置顶/审核都是内置功能 |
| 壁纸 | **Vercel Function 代理** | 隐藏第三方 key、统一 SFW 过滤、做缓存，前端只认一个接口 |
| 字体 | **自托管 woff2 子集** | jsDelivr/Google Fonts 在本机网络实测不通；中文全量字库太大，必须子集化 |

### 为什么不用 Vercel/Netlify 直接跑 Artalk

Artalk 是常驻 Go 进程 + 需要**持久化磁盘**（SQLite 文件 `/data/artalk.db`）。Serverless 函数无状态、文件系统临时，重启即丢评论。所以：**前端静态托管 + Artalk 独立常驻容器（Railway / Fly / 自己的 VPS）**。

### Artalk 前端为什么自托管

`public/vendor/artalk/` 直接放从 npm 包 `artalk@2.11.0` 的 `dist/` 里拷出来的 `Artalk.js` + `Artalk.css`（约 232KB + 40KB，gzip 后小得多）。原因：

- `cdn.jsdelivr.net` 在用户常见网络环境可能不通（本次实测超时）；
- 避免上游版本漂移，样式覆盖才有确定性。

## 3. 构建流程

```
npm run dev      → vite（多页面，/api/wallpaper 走本地 dev handler 或 vercel dev）
npm run build    → node scripts/build-content.mjs && vite build
npm run preview  → vite preview
npm run fonts    → node scripts/build-fonts.mjs（pyftsubset 裁中文子集 → public/fonts/*.woff2）
```

`build-content.mjs` 做的事：

1. 读取 `content/posts/*.md`，解析 front-matter：`title` / `date` / `updated` / `slug` / `summary` / `tags` / `cover?` / `draft?`。
2. `marked` 渲染正文 → HTML（关闭原始 HTML 之外的注入风险：正文是作者自己写的，但外链统一加 `rel="noopener noreferrer"`）。
3. 输出 `src/generated/posts.json`：
   ```json
   {
     "posts": [
       { "slug": "...", "title": "...", "date": "2026-12-24", "summary": "...",
         "tags": ["读书", "书房"], "html": "<p>…</p>", "readingMinutes": 7, "words": 1830 }
     ],
     "tags": ["读书", "书房", "排版"]
   }
   ```
4. 生成时校验：`slug` 唯一、`date` 为 `YYYY-MM-DD`、`draft: true` 不进列表。
5. 顺手写 `public/feed.xml`（RSS 2.0，只放摘要）、`public/sitemap.xml`、`public/robots.txt`；绝对地址取 `SITE_URL`（默认 `https://mydesktop2026.dpdns.org`）。

## 4. 运行时边界（谁能访问什么）

| 东西 | 位置 | 前端可见？ |
| --- | --- | --- |
| Wallhaven API Key | Vercel 环境变量（其实 SFW 用不到） | 否 |
| Unsplash Access Key | Vercel 环境变量 | 否 |
| Artalk URL | `src/data/site.ts`（公开地址） | 是（本来就是公开的） |
| OAuth Client ID / Secret | Railway 环境变量 | 否 |
| 管理员邮箱/密码 | Railway 环境变量 | 否（仅服务端 `ATK_ADMIN_USERS_*`） |

前端只有两个"出口"：`/api/wallpaper`（同源）、`https://comments.<域名>`（Artalk）。

## 5. 页面清单与各自挂的模块

| 页面 | URL | 挂载 |
| --- | --- | --- |
| 首页 | `/` `/index.html` | 壁纸层、导航胶囊、首篇卡片、列表容器、侧栏（≥1024px）、dock、壁纸弹层 |
| 文章页 | `/post.html?slug=xxx` | 壁纸层、导航胶囊、正文大面板、上一篇/下一篇、评论区容器、dock |
| 关于页 | `/about.html` | 壁纸层、导航胶囊、一块关于面板、dock |
| 404 页 | `/404.html` | 壁纸层、导航胶囊、404 面板（回首页 / 关于）、dock |

> 所有页面共用同一套壁纸层与导航胶囊，切换页面时壁纸**不重新淡入**（`localStorage` 里同一张，`sessionStorage` 标记已显示过）。

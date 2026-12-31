# 06 · 部署步骤与风险点

## 0. 三块东西，三个地方

| 部件 | 托管 | 形态 | 说明 |
| --- | --- | --- | --- |
| 前端（静态） | **Vercel**（推荐）/ Netlify / GitHub Pages | 静态 + 1 个 Function | `api/wallpaper.ts` 只有 Vercel/Netlify 有 Function；**GitHub Pages 不能跑 `/api/wallpaper`** |
| Artalk 后端 | **Railway**（或 Fly.io / 自建 VPS） | 常驻 Docker 容器 + Volume | 不能放 Vercel/Netlify |
| 域名 | 你的 DNS 商 | CNAME / A 记录 | 主站 + 评论子域 |

> **如果坚持 GitHub Pages 部署前端**：壁纸代理得单独放到 Cloudflare Worker（免费）或 Vercel 的一个小项目里，前端把 `/api/wallpaper` 写成绝对地址 `VITE_WALLPAPER_ENDPOINT`。本规格默认走 Vercel，一条龙更省事。

## 0.1 当前线上：Cloudflare Pages

- 域名 `mydesktop2026.dpdns.org`，CNAME → `1-1y1.pages.dev`（Cloudflare 代理开）
- `mydesktop2025.dpdns.org` 也挂到同一个 Pages 项目（CNAME → `1-1y1.pages.dev`，2026-12-26 加）：两个域名都通到同一份站点；`SITE_URL` 仍用 2026
- Pages 项目名 **`1`**（legacy Pages，直接上传）；旁边 `3dgames.mydesktop2026.dpdns.org` 是 Worker `127m-token-maze` 的游戏，别动
- 部署：`npm run build` → `npx wrangler pages deploy dist --project-name 1 --branch main`
  - 需要环境变量 `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID`
  - Termux 的 Node 里 `process.platform` 是 `android`，workerd 的包解析会报 Unsupported platform：先 `npm i @cloudflare/workerd-linux-arm64 --os=linux --cpu=arm64 --force`，再用 `NODE_OPTIONS=--require <把 process.platform 改为 linux 的脚本>` 运行 wrangler（该 153MB 二进制在 Android 上跑不起来，但 wrangler pages deploy 只做静态 + esbuild 打包，不用真的启动它）
- 壁纸接口：`functions/api/wallpaper.ts`（Pages Functions 文件名即路由 → `/api/wallpaper`），把 `context.request` 传给 `api/wallpaper.ts` 的 `wallpaperHandler(request)`，拿 Web `Response` 原样返回（与 Vercel 共用同一个处理器）
- 缓存 / 安全头：`public/_headers` → 构建后 `dist/_headers`。全站：`X-Content-Type-Options: nosniff`、`Referrer-Policy: strict-origin-when-cross-origin`、`X-Frame-Options: SAMEORIGIN`、`Strict-Transport-Security: max-age=31536000; includeSubDomains`、`Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()`、`Content-Security-Policy: frame-ancestors 'self'; base-uri 'self'; object-src 'none'; form-action 'self'`（2026-12-31 加；故意没写 `script-src`，页面里有头像 `onerror` 回退还靠它）
- 历史：曾有一条 Dynamic Redirect 规则（`mydesktop2026.dpdns.org/*` → `3dgames.mydesktop2026.dpdns.org`，ruleset `http_request_dynamic_redirect` id `ea46e6a524dc4c7ea2862f202d17f772`，rule id `533291473d25443ea8c272ae61b0ef6a`），2026-12-26 已用 cf CLI 的 `cf rulesets rules delete` 删掉
- 注意：Pages 会把 `/post.html` **308** 到 `/post`（query 保留）；站内链接写 `/post.html?slug=…` 没问题，评论 `pageKey` 也未变

## 1. 前端部署（Vercel）

### 1.1 仓库准备

```bash
# 本地
cd 个人博客
git add -A
git commit -m "docs: liquid glass blog 规格文档"
gh repo create ddtftx1/liquid-glass-blog --public --source=. --remote=origin --push
```

（仓库名可自定；`--public` 才免费开 Pages；Vercel 对 private 也免费。）

### 1.2 Vercel 导入

1. Vercel → Add New → Project → Import Git Repository → 选 `liquid-glass-blog`。
2. Framework Preset：**Vite**；Build Command `npm run build`；Output Directory `dist`。
3. Environment Variables（Production）：
   | 变量 | 值 |
   | --- | --- |
   | `UNSPLASH_ACCESS_KEY` | `<Unsplash Access Key>`（可选，不填则 unsplash 源自动禁用） |
   | `WALLHAVEN_API_KEY` | `<可选，SFW 不需要>` |
   | `VITE_COMMENTS_SERVER` | `https://comments.example.com` |
   | `VITE_COMMENTS_SITE` | `拾遗笺` |
   | `SITE_URL` | `https://blog.example.com`（构建期用，生成 feed/sitemap/robots 的绝对链接；不配默认 `https://mydesktop2026.dpdns.org`） |
4. Deploy → 得到 `xxx.vercel.app`。

### 1.3 `vercel.json` 要点

```json
{
  "buildCommand": "npm run build",
  "outputDirectory": "dist",
  "cleanUrls": true,
  "headers": [
    {
      "source": "/assets/(.*)",
      "headers": [{ "key": "Cache-Control", "value": "public, max-age=31536000, immutable" }]
    },
    {
      "source": "/fonts/(.*)",
      "headers": [{ "key": "Cache-Control", "value": "public, max-age=31536000, immutable" }]
    },
    {
      "source": "/(.*)",
      "headers": [
        { "key": "X-Content-Type-Options", "value": "nosniff" },
        { "key": "Referrer-Policy", "value": "strict-origin-when-cross-origin" }
      ]
    }
  ],
  "rewrites": [
    { "source": "/api/wallpaper", "destination": "/api/wallpaper" }
  ]
}
```

> 注意 `cleanUrls: true` 后 `/post.html` 也能用 `/post` 访问；**评论 `pageKey` 统一用 `/post.html?slug=…`**（带 `.html`），别一会儿带一会儿不带，否则评论被拆到两个 page 下。

### 1.4 自定义域名

1. Vercel → Project → Settings → Domains → 添加 `blog.example.com`。
2. DNS 加记录：
   | 类型 | 名称 | 值 |
   | --- | --- | --- |
   | CNAME | `blog` | `cname.vercel-dns.com` |
   | A（裸域 `example.com`） | `@` | `76.76.21.21` |
3. 等 Vercel 自动签 HTTPS 证书（几分钟）。
4. 更新 `VITE_*` 环境变量里的域名后 **Redeploy**（Vite 环境变量是构建期内联的）。

### 1.5 前端部署风险

| 风险 | 说明 | 规避 |
| --- | --- | --- |
| Vite 环境变量被内联到 JS | `VITE_*` 是公开的，**别放任何 secret** | secret 只放服务端（不加 `VITE_` 前缀） |
| 忘记 Redeploy 改域名 | 前端还在请求旧评论域名 | 改完环境变量手动 Redeploy |
| `cleanUrls` 导致 pageKey 不一致 | 评论被拆成两份 | 代码里固定用 `post.html?slug=` |
| 字体子集没做 | 首屏 8–15MB | 已做：`scripts/build-fonts.mjs` 生成 `public/fonts/*.woff2`（≈1.4MB，两个文件）；文章加了生僻字后 `npm run fonts` 重新裁 |
| Function 超时 | Vercel Hobby 默认 10s（可设 `maxDuration` 到 60s），Pro 可更长 | 上游超时设 6s，失败直接回 `ok:false` + fallback |

## 2. Artalk 部署（Railway）

### 2.1 最简路径（Docker Image）

1. Railway → **New Project** → Deploy from Docker Image → 填 `artalk/artalk-go:2.11.0`。
2. Settings → Networking → Generate Domain（得 `xxx.up.railway.app`）→ Custom Domain 加 `comments.example.com`。
3. Settings → Volumes → Add Volume → Mount path `/data`。
4. Settings → Variables → 把 `docs/04-artalk.md` 第 2 节的环境变量贴进去（`ATK_PORT=23366`）。
5. Settings → Networking → 目标端口设为 **23366**（不是 8080）。
6. 部署完成后访问 `https://comments.example.com/api/v2/conf` 看是否返回 JSON。

### 2.2 用仓库部署（可复现）

仓库根放 `Dockerfile`：

```dockerfile
FROM artalk/artalk-go:2.11.0
# 配置全部走环境变量，镜像内不放任何密钥
EXPOSE 23366
```

Railway 选 "Deploy from GitHub repo" → 指向这个仓库即可（一个仓库里放 `artalk/` 目录，Root Directory 设 `artalk`）。

### 2.3 数据持久化检查清单

- [ ] Volume 挂载路径 = `/data`
- [ ] `ATK_DB_FILE=/data/artalk.db`
- [ ] 关键词词库放 `/data/词库_1.txt`
- [ ] 首次部署后去控制中心发一条测试评论 → 重启服务 → 评论还在

### 2.4 Railway 风险

| 风险 | 说明 | 规避 |
| --- | --- | --- |
| 免费额度休眠/限流 | Railway Trial 有 $5 额度，用完会停 | 升级 Hobby 或换 Fly.io / 自建 VPS |
| Volume 不跟着 redeploy 迁移 | 只在同一 service 内持久 | 换 service 前先备份 `/data` |
| 端口映射错 | Railway 用 `$PORT`，Artalk 用 `ATK_PORT` | 固定 `ATK_PORT=23366` + Networking 目标端口 23366 |
| 环境变量改了没生效 | Artalk 部分配置（timezone）需重启 | 改完手动 Redeploy |
| `ATK_APP_KEY` 未设 | 每次重启随机生成 → 登录态失效 | 生成一次固定写入变量 |

### 2.5 备选托管

| 平台 | 适配度 | 备注 |
| --- | --- | --- |
| **Fly.io** | 好 | 有 `fly.toml`，Volume 用 `fly volumes create`；有免费额度 |
| **自建 VPS + Docker Compose** | 最好（可控） | 用 `docker-compose.yml`（见 04 文档 6.1），Nginx 反代 |
| **Zeabur / Sealos** | 可以 | 国内可访问性更好；同样要挂 Volume |
| **Vercel / Netlify** | ❌ 不行 | 无常驻进程、无持久磁盘 |

## 3. 域名与 DNS 总表

| 名称 | 类型 | 指向 | 用途 |
| --- | --- | --- | --- |
| `blog.example.com` | CNAME | `cname.vercel-dns.com` | 博客主站 |
| `example.com`（裸域） | A | `76.76.21.21` | 跳转/主站 |
| `comments.example.com` | CNAME | Railway 给的 target | Artalk |

> CNAME 的 target 一定要用平台给的值（Railway 是 `xxx.up.railway.app`，Vercel 是 `cname.vercel-dns.com`），**不要自己猜**。

## 4. 部署顺序（照着做）

```
1. 本地 npm run build 通过（无 TS 错误）
2. 把 Artalk 先部署到 Railway → 拿到 comments 域名
3. 配 GitHub OAuth App（callback 用 comments 域名）
4. 把 VITE_COMMENTS_SERVER 填成 comments 域名，前端部署 Vercel
5. 绑 blog 域名 + comments 域名
6. 在 Artalk 控制中心登录管理员 → 发一条测试评论
7. 前台文章页看评论是否显示、徽章是否是焦糖棕
8. 切换壁纸三次，确认三源都能出图、失败时回退本地图
9. 手机 4G 网络打开首页，看 LCP / 玻璃面板是否掉帧
```

## 5. 回滚

- 前端：Vercel → Deployments → 选上一个 → Promote to Production。
- Artalk：Railway → Deployments → Rollback；数据库回滚用备份文件（见 04 文档 9.4）。
- 域名：DNS 的 TTL 提前设 300s，出问题 5 分钟内切回。

## 6. 监控 / 巡检（低成本）

| 检查 | 方法 | 频率 |
| --- | --- | --- |
| 评论服务活着 | `curl -sf https://comments.example.com/api/v2/conf` | 每日 |
| 评论服务证书 | `curl -sI https://comments.example.com \| grep expire` | 每周 |
| 壁纸接口 | `curl -sf 'https://blog.example.com/api/wallpaper?source=nekos&sfw=1'` | 每日 |
| 磁盘/Volume | Railway 面板看用量 | 每月 |

## 7. 成本估算

| 项 | 免费额度 | 超出后 |
| --- | --- | --- |
| Vercel Hobby | 100GB 带宽/月、10s 函数 | Pro $20/月 |
| Railway Trial | 一次性 $5 | Hobby $5/月（含 $5 用量） |
| 域名 | — | ≈ ¥70/年（`.com`） |
| Unsplash API | demo 50 次/小时 | 免费申请生产 1000 次/小时 |

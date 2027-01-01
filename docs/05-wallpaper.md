# 05 · 壁纸多源 Adapter 设计

## 0. 现状（v0.3 已实现）

- 源：`local`（本地 SVG）、`bing`（必应每日，横 1920×1080 / 竖 1080×1920）、`picsum`（Lorem Picsum）、`nekos`（仅竖图）、`nekosapi`、`alcy`、`wallhaven`（SFW）、`unsplash`（需 key）；`random` 保留为服务端随机。**二次元三个源**（2027-01-01 加）：`nekos`（nekos.best，竖）、`nekosapi`（nekosapi.com v4 `rating=safe` + 标签黑名单复核）、`alcy`（t.alcy.cc 随机，横=pc / 竖=mp）
- 方向：`landscape | portrait | any`。源可在 `src/data/site.ts` 里声明 `orientations`（如 nekos 只有 `portrait`），不兼容时 UI 标灰并在勾选时自动切方向。
- 多选：`localStorage.wp` 存 `{ sources: string[], orientation, url, ... }`；点「换一张」时对勾选的远程源**随机洗牌后依次尝试**（不做并行竞速，否则快的源永远赢）。
- 图片代理：`GET /api/wallpaper?img=<url>`，白名单域名、`cache-control: public, s-maxage=86400`。浏览器直连失败时前端自动退到它。**重定向手动跟（≤4 跳），每一跳都重新过 `isAllowedUrl()`**——`picsum.photos` → `fastly.picsum.photos` 的 302 正常走，跳到白名单外直接 `redirect_not_allowed`（2026-12-31 加，防开放代理）
- 元信息：`GET /api/wallpaper?meta=1` → 服务端当前可用的源（没配 `UNSPLASH_ACCESS_KEY` 就没有 unsplash）。
- 服务端候选池缓存 TTL 10 分钟；每实例 30 次/分钟；`cache-control: no-store`（这样「换一张」才每次都不一样）。
- 「完全随机」= 前端勾选全部可用源（`全选 · 完全随机`），不再单独有一个 random 按钮。
- 已知坑：nekos.best 图片对浏览器 UA 返回 403 → 图片代理固定用非浏览器 UA；nekos 单张 PNG 2–4MB → 服务端筛掉面积 > 2.4MP 的。
- 越界回弹：`overscroll-behavior-y: none`（html+body）+ `src/lib/overscroll.ts` 的 touchmove 兜底，防止页面顶部被拉伸时壁纸跟着变形。

### 0.1 体验项（第二轮，`localStorage["wp:prefs"]`）

`src/lib/wallpaper/prefs.ts` 单独存一份偏好，和选源 / 方向互不覆盖：`{ blur: 0–20, dim: 0–100, motion: boolean, autoMinutes: 0|5|15|30|60, mode: "image"|"gradient" }`。

- 写入 CSS 变量：`--wp-blur`（模糊 px）、`--wp-dim`（亮度乘数，1 → 0.25）、`--wp-blur-scale`（模糊时放大 5%，盖住虚出来的边）；`<html data-wp-motion="1">` 开 Ken Burns 缓慢缩放，`data-wp-gradient="1"` 切纯渐变。
- `public/theme-boot.js` 在首屏前也读一次 `wp:prefs`，避免先闪一下原图。
- 自动换用 `setInterval`：页面不可见时跳过、纯渐变模式跳过；间隔改了会重挂定时器。
- 弹层里的滑杆 / 开关由 `wallpaper-ui.ts` 动态插入（不用每个 html 复制一份 DOM）；「恢复默认效果」一键清回默认值。
- 纯渐变时底色仍取 `--wp-color`（当前壁纸主色，来自服务端返回的 `color`），浅色主题单独用纸白渐变。

## 0.1b 纪念日黑白 + 提示（2027-01-01 加）

- `public/theme-boot.js` 末尾：一张 `MEMORIAL` 日期表（月-日 → 标题 + 一句话）：05-12 汶川、07-07 七七、09-03 抗战胜利、09-18 九一八、09-30 烈士纪念日、10-25 抗美援朝、12-13 国家公祭日（要加减改这张表就行）。
- 命中当天：给 `<html>` 挂 `memorial-gray`（`src/styles/base.css` 里 `html.memorial-gray { filter: grayscale(1); }`）→ 整站变黑白；**`<html>` 上的 filter 按规范不会生成 fixed 包含块**，导航 / dock / 浮层位置不受影响（实测 390 宽：加分时前后滚动，nav 始终 top:20）。
- 右下角 `.memorial-note`（玻璃底 + 左侧一条 accent 细线，定义在 `base.css`）：标题「今天是 xxx」+ 一句话；× 关掉后 `sessionStorage["memorial-note-closed"]=1` 当次会话不再弹；手机端贴底 16px（没有 dock）。
- 只在 theme-boot.js 里做，所以 14 个页面（包括 admin / login）都会生效，不依赖页面脚本。

## 1. 结构总览：两层 adapter

```
浏览器                          服务端（Vercel Function）
┌───────────────────┐          ┌─────────────────────────────┐
│ wallpaper/index.ts │  fetch   │ api/wallpaper.ts            │
│  createWallpaper() │ ───────▶ │  provider 注册表             │
│  └ local adapter   │ /api/    │  ├ wallhaven  (purity=100)   │
│  └ remote adapter  │ wallpaper│  ├ nekos      (nekos.best)   │
└───────────────────┘          │  ├ waifu      (waifu.pics)   │
      ▲ localStorage            │  └ unsplash   (需要 key)     │
      │                         └─────────────────────────────┘
      └── 失败 → 回退 local 默认图
```

**规则**：浏览器**永远不直接**请求第三方壁纸 API。所有第三方 key、所有 SFW 过滤都在服务端。

- 前端只有 `local` / `remote` 两个 adapter（都是前端概念）。
- 服务端的 `wallhaven | nekos | waifu | unsplash` 是**provider**（是 remote adapter 的四个子源）。
- 这样前端换源不改代码，后端加源不改前端。

## 2. 接口契约

### 2.1 请求

```
GET /api/wallpaper?source=wallhaven&tag=anime&sfw=1
```

| 参数 | 必填 | 说明 |
| --- | --- | --- |
| `source` | 否 | `wallhaven`（默认）\| `nekos` \| `nekosapi` \| `alcy` \| `waifu` \| `unsplash` \| `random`（在可用源里随机） |
| `exclude` | 否 | 最近看过的 id（逗号分隔，最多 12 个）：源里还有别的就尽量不重复（2027-01-01 加） |
| `tag` | 否 | 主题/标签/关键词；不同 provider 映射方式不同（见 2.4） |
| `sfw` | 否 | 默认 `1`。**`0` 一律被服务端拒绝并强制降级为 `1`**（硬性：不允许 NSFW 出口） |
| `orientation` | 否 | `landscape`（默认，博客壁纸）\| `portrait` \| `any` |

### 2.2 响应（成功）

```json
{
  "ok": true,
  "source": "wallhaven",
  "provider": "wallhaven",
  "url": "https://w.wallhaven.cc/full/94/wallhaven-94x38z.jpg",
  "thumb": "https://th.wallhaven.cc/lg/94/94x38z.jpg",
  "id": "94x38z",
  "credit": {
    "author": "uploader-name",
    "link": "https://wallhaven.cc/w/94x38z",
    "license": "Wallhaven"
  },
  "color": "#424153",
  "expires": 1767225600
}
```

### 2.3 响应（失败 / 降级）

```json
{ "ok": false, "error": "upstream_timeout", "fallback": "/wallpapers/default-01.webp" }
```

**HTTP 状态码始终尽量 200**（除参数非法 400、限流 429、服务内部错误 500）—— 前端只判断 `ok`，不因上游挂了把整页搞崩。

### 2.4 各 provider 的参数映射

| provider | 端点 | `tag` 用法 | SFW 手段 | 需要 key |
| --- | --- | --- | --- | --- |
| `wallhaven` | `https://wallhaven.cc/api/v1/search` | `q=<tag>`；`categories=110`（General+Anime），`purity=100` **写死**，`sorting=random`，`atleast=1920x1080`，`ratios=16x9` | `purity=100` 参数 + **响应里再校验 `purity === "sfw"`** | SFW 不需要 |
| `nekos` | `https://nekos.best/api/v2/{category}?amount=8` | 映射：`anime`/`waifu`→`waifu`，`neko`→`neko`；默认 category `waifu` | 该 API 全站 SFW | 不需要 |
| `waifu` | `https://api.waifu.pics/sfw/{category}` | 白名单 `["waifu","neko","shinobu","landscape"]` | **只允许 `/sfw/` 路径**（代码里拼 URL 时把 `sfw` 写死） | 不需要 |
| `nekosapi` | `https://api.nekosapi.com/v4/images/random?rating=safe&limit=50` | 不用 tag；一次拿 50 张再按尺寸筛方向 | `rating=safe` + **标签黑名单复核**（bikini / exposed_girl_breasts / lingerie 等直接丢） | 不需要 |
| `alcy` | `https://t.alcy.cc/pc`（横）/ `mp`（竖） | 不用 tag；每次 10 次并发，跟 302 到同域 `/pic/…` webp | 该站是二次元随机图，出口只认 `t.alcy.cc` 白名单 | 不需要 |
| `unsplash` | `https://api.unsplash.com/search/photos` | `query=<tag>`，`orientation=landscape`，`per_page=8` | Unsplash 本身无 NSFW 分级，靠站内 content filter | **需要** `UNSPLASH_ACCESS_KEY`，`Authorization: Client-ID …` |

> **实测可达性（2026-12-26，本机网络）**：
> `wallhaven.cc` 连接失败、`api.waifu.pics` 解析失败、`api.unsplash.com` 需 key（无 key 401）、`unsplash.com/napi` 被 Anubis 人机验证拦、`nekos.best` ✅ 200 且图片可下、`images.unsplash.com` ✅ 200。
> 结论：**服务器端（Vercel 海外节点）请求 wallhaven/unsplash 没问题**（本机网络只是样例，用户网络可能不同）；但为防万一，必须在 `nekos` + 本地图之外准备 `wallhaven` 作为主源。

## 3. 前端 Adapter 接口（`src/lib/wallpaper/types.ts`）

```ts
export interface Wallpaper {
  source: "local" | "wallhaven" | "nekos" | "waifu" | "unsplash";
  url: string;
  thumb?: string;
  credit?: { author?: string; link?: string; license?: string };
  color?: string;
}

export interface WallpaperAdapter {
  readonly name: Wallpaper["source"];
  /** 返回一张壁纸；失败抛错，由上层捕获回退 */
  load(opts: { tag?: string; orientation?: "landscape" | "portrait" | "any" }): Promise<Wallpaper>;
}
```

### 3.1 `local.ts`

```ts
import { localWallpapers } from "../../data/site";

export const localAdapter: WallpaperAdapter = {
  name: "local",
  async load() {
    const pick = localWallpapers[Math.floor(Math.random() * localWallpapers.length)];
    return { source: "local", url: pick, credit: { author: "站点本地图" } };
  },
};
```

本地壁纸放 `public/wallpapers/default-0{1..3}.svg` + `manifest.json`（含 `"credit"`）。**至少 2 张**，保证"切换壁纸"在离线时也有反馈。

### 3.2 `remote.ts`

```ts
export function createRemoteAdapter(provider: string): WallpaperAdapter {
  return {
    name: provider as any,
    async load({ tag, orientation = "landscape" }) {
      const q = new URLSearchParams({ source: provider, sfw: "1" });
      if (tag) q.set("tag", tag);
      if (orientation !== "any") q.set("orientation", orientation);
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 8000);   // 8s 超时
      try {
        const r = await fetch(`/api/wallpaper?${q}`, { signal: ctrl.signal, cache: "no-store" });
        const d = await r.json();
        if (!d.ok) throw new Error(d.error || "wallpaper_failed");
        return { source: provider as any, url: d.url, thumb: d.thumb, credit: d.credit, color: d.color };
      } finally {
        clearTimeout(t);
      }
    },
  };
}
```

### 3.3 `index.ts` 主流程（预加载 + 淡入 + localStorage）

```ts
export async function applyWallpaper(prefer?: { source: string; tag?: string }) {
  const img = document.querySelector<HTMLImageElement>(".wallpaper-layer__img")!;
  const layer = img.closest<HTMLElement>(".wallpaper-layer")!;
  const saved = JSON.parse(localStorage.getItem("wp") || "null");
  const want = prefer || saved || { source: "local" };

  const chain: WallpaperAdapter[] = [
    want.source === "local" ? localAdapter : createRemoteAdapter(want.source),
    createRemoteAdapter("nekos"),     // 远端兜底 1
    localAdapter,                     // 远端兜底 2（离线必可用）
  ];

  for (const a of chain) {
    try {
      const wp = await a.load({ tag: want.tag });
      await preload(wp.url, 6000);              // Image().decode() + 超时
      img.src = wp.url;
      img.alt = "";
      layer.classList.add("is-ready");          // opacity 0 → 1，600ms
      localStorage.setItem("wp", JSON.stringify({ ...want, url: wp.url, credit: wp.credit, source: a.name }));
      document.documentElement.style.setProperty("--wp-color", wp.color || "#0E1014");
      return wp;
    } catch (e) {
      console.warn("[wallpaper]", a.name, e);
    }
  }
}
```

`preload()` 关键点：

```ts
export function preload(url: string, timeout = 6000) {
  return new Promise<void>((resolve, reject) => {
    const i = new Image();
    const done = (ok: boolean) => { i.onload = i.onerror = null; ok ? resolve() : reject(new Error("preload")); };
    const t = setTimeout(() => done(false), timeout);
    i.onload = () => { clearTimeout(t); done(true); };
    i.onerror = () => { clearTimeout(t); done(false); };
    i.decoding = "async";
    i.src = url;
  });
}
```

**淡入避免闪白**：`.wallpaper-layer__img { opacity: 0; transition: opacity var(--dur-wallpaper) var(--ease-out); } .wallpaper-layer.is-ready .wallpaper-layer__img { opacity: 1; }`；`body { background: var(--wallpaper-base) }`（`#0E1014`）—— 图没来之前是深色，不是白屏。

### 3.4 切换壁纸（用户操作）

- 入口：导航胶囊里的「换」按钮（移动端唯一入口）+ dock 的「图」按钮（桌面）。
- 点「换」→ 弹 `.wallpaper-sheet` 面板 → 三选一：**本地** / **二次元（nekos）** / **通用（unsplash 或 wallhaven）** + 一个「换一张」按钮。
- 换源时把 `{source, tag}` 写入 `localStorage.wp`；下次进站自动用。
- **同一张不重复**：记住 `sessionStorage.lastWpId`，若服务端返回同一 id 就再请求一次（最多 2 次）。
- 切换时先显示一个 1px 的进度细条（不用 spinner 遮罩），避免"点了没反应"的观感。

## 4. 服务端实现要点（`api/wallpaper.ts`）

```ts
// 运行环境：Vercel Node Function（Node 20+，原生 fetch）
export const config = { runtime: "nodejs20.x" };

const ALLOW = new Set(["wallhaven", "nekos", "waifu", "unsplash"]);

export default async function handler(req: Request) {
  const u = new URL(req.url);
  const sfw = u.searchParams.get("sfw");
  if (sfw !== null && sfw !== "1") return Response.json({ ok: false, error: "sfw_required" }, { status: 400 });

  const source = ALLOW.has(u.searchParams.get("source") || "") ? u.searchParams.get("source")! : "wallhaven";
  const tag = (u.searchParams.get("tag") || "").slice(0, 40);
  const orientation = u.searchParams.get("orientation") || "landscape";

  const cacheKey = `${source}:${tag}:${orientation}`;
  ...
}
```

### 4.1 SFW 硬规则（四条，缺一不可）

1. **入口拒绝**：`sfw !== "1"` 直接 400。前端永远传 `sfw=1`。
2. **参数写死**：wallhaven 请求里 `purity=100` 是常量，不从 query 拼。
3. **出口复核**：拿到 wallhaven 响应后，对每个候选 `item` 检查 `item.purity === "sfw"`，不满足的丢弃。
4. **域名白名单**：返回给前端的 `url` 必须是这些域名之一：
   ```ts
   const IMG_HOSTS = [
     "w.wallhaven.cc", "th.wallhaven.cc",
     "nekos.best", "cdn.waifu.pics", "api.waifu.pics",
     "images.unsplash.com",
     "/",                      // 本地图
   ];
   ```
   不在白名单的 URL 一律丢弃 → 防止上游返回跳转/奇怪域名。

### 4.2 缓存

Vercel 函数是无状态的 → 用两层缓存：

| 层 | 做法 | TTL |
| --- | --- | --- |
| HTTP 缓存（CDN） | 响应头 `Cache-Control: public, s-maxage=600, stale-while-revalidate=86400` | 10 分钟 |
| 每源候选池 | 模块级 `Map`（实例生命周期内）缓存该源的最近一批候选数组（8–20 条），每次随机取一条 | 10 分钟 |

**不要按"每次请求立即随机换一张"服务端缓存不落地**：候选池缓存能让 10 分钟内只打 1 次上游，避免 Wallhaven 45/min 的限速被打爆。

### 4.3 限流与超时

```ts
const upstream = AbortSignal.timeout(6000);
```
- 超时 6s、重试 1 次（换下一页/page 随机）。
- 在函数内加个简单的 IP 令牌桶（`Map<ip, {count, resetAt}>`），**每分钟 30 次**，超出返回 429 + `Retry-After`。注意 serverless 实例不共享内存 → 这个限流是"每个实例"的，仅防误点，不是安全边界。
- 真正的安全边界是：没有 key、没有写能力、只用 GET。

## 5. 为什么 wallpaper 代理不放在前端的「直接 URL」方案

| 方案 | 问题 |
| --- | --- |
| 前端直接 `fetch("https://wallhaven.cc/api/v1/...")` | ① 需要 CORS（wallhaven 允许但会受浏览器 Referer 限制）② 暴露 API key（如果以后要 NSFW 或 Unsplash）③ 前端无法做统一 SFW 兜底 ④ 国内直连 `wallhaven.cc` 可能不通（本机实测不通） |
| 前端直接 `img.src = "https://images.unsplash.com/..."` | 硬编码图片 URL = 无法按 tag 切换、版权信息丢失、无缓存控制 |
| 服务端代理（本方案） | 隐藏 key、统一 SFW、统一缓存与超时、换源只改服务端 |

## 6. 图片体积与性能

- 壁纸是**首屏 LCP 的竞争者** → 用 `decoding="async"` + 预加载 + 不阻塞渲染（`img` 不放 `<head>`，由 JS 在 `DOMContentLoaded` 后设 `src`）。
- wallhaven 的 `thumbs.large`（约 400–800px）用于壁纸弹层里的候选预览 → 用缩略图选，选中后才拉大图。
- unsplash 让服务端拼 `?w=1920&q=80&fm=webp&fit=max`（不要用原图 5MB）。
- 本地兜底图**必须压缩到 < 300KB/张**（webp，质量 80）。
- 移动端（`max-width: 767px`）让服务端返回 1280px 宽版本：响应里多带一个 `urlMobile` 字段，前端按 `matchMedia` 选。

## 7. 版权与合规

- Wallhaven 上的图片是用户上传，**不是都可以自由使用** → 壁纸弹层底部显示 `credit.author` + `credit.link`（"图片来自 Wallhaven @作者"），并提供到原页面的链接。
- Unsplash **必须**按 Unsplash API Guidelines 显示摄影师署名 + 链接 Unsplash；前端在壁纸弹层显示 `credit.author`，带 `?utm_source=...` UTM 参数（Unsplash 要求）。
- 本地默认图：自己拍/自己画/或有明确许可的图，`manifest.json` 里写来源。
- README 里放一段"壁纸版权说明"，避免以后接手的人踩坑。

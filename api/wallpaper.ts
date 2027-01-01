/**
 * GET /api/wallpaper —— 壁纸多源代理（Vercel Function / 本地 Vite dev 共用）
 *
 * 前端永远只认这一个接口；第三方 key、SFW 过滤、超时、缓存都在这里。
 *
 * source:
 *   bing      必应每日壁纸（HPImageArchive，横屏 1920x1080 / 竖屏 1080x1920）
 *   picsum    Lorem Picsum（Unsplash 摄影图库，横竖都支持）
 *   wallhaven Wallhaven（purity=100 写死 + 出口复核）
 *   nekos     nekos.best（二次元插画，**只有竖图**）
 *   waifu     waifu.pics（SFW，只允许 /sfw/）
 *   unsplash  Unsplash API（需要 UNSPLASH_ACCESS_KEY）
 *   random    在支持当前方向的源里随机挑，失败自动换下一个
 */

export const config = { runtime: "nodejs20.x" };

const ALLOWED_SOURCES = new Set(["wallhaven", "nekos", "nekosapi", "alcy", "waifu", "unsplash", "bing", "picsum"]);
const ORIENTATIONS = new Set(["landscape", "portrait", "any"]);
const FAIL_FALLBACK = "/wallpapers/default-01.svg";

/** 出口域名白名单：不在名单里的 URL 一律丢弃 */
const IMG_HOSTS = new Set([
  "w.wallhaven.cc",
  "th.wallhaven.cc",
  "nekos.best",
  "cdn.nekosapi.com",
  "t.alcy.cc",
  "cdn.waifu.pics",
  "api.waifu.pics",
  "images.unsplash.com",
  "www.bing.com",
  "cn.bing.com",
  "picsum.photos",
  "fastly.picsum.photos",
]);

/** 只能出某个方向的源（没列出来的表示横竖都行） */
const ORIENTATION_SUPPORT: Record<string, string[]> = {
  nekos: ["portrait"], // nekos.best 的 waifu / neko 全是竖版插画
};

const POOL_TTL = 10 * 60 * 1000;
const UPSTREAM_TIMEOUT = 6000;
const RANDOM_BUDGET = 9000;
const RATE_LIMIT_PER_MIN = 30;

interface WallpaperCredit {
  author?: string;
  link?: string;
  license?: string;
}

interface WallpaperItem {
  url: string;
  thumb?: string;
  id?: string;
  color?: string;
  credit?: WallpaperCredit;
  width?: number;
  height?: number;
  purity?: string;
}

interface PoolEntry {
  at: number;
  items: WallpaperItem[];
}

interface FetchOpts {
  attempts?: number;
  timeout?: number;
}

const pools = new Map<string, PoolEntry>();
const hits = new Map<string, { count: number; resetAt: number }>();

function env(key: string): string {
  const proc = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process;
  return proc?.env?.[key] ?? "";
}

function json(body: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  headers.set("content-type", "application/json; charset=utf-8");
  headers.set("access-control-allow-origin", "*");
  if (!headers.has("cache-control")) headers.set("cache-control", "no-store");
  return new Response(JSON.stringify(body), { ...init, headers });
}

function isAllowedUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && IMG_HOSTS.has(url.hostname);
  } catch {
    return false;
  }
}

function supportsOrientation(source: string, orientation: string): boolean {
  if (orientation === "any") return true;
  const list = ORIENTATION_SUPPORT[source];
  return !list || list.includes(orientation);
}

function matchesOrientation(item: WallpaperItem, orientation: string): boolean {
  if (orientation === "any") return true;
  if (!item.width || !item.height) return true; // 不知道尺寸就不排除
  if (orientation === "landscape") return item.width >= item.height;
  if (orientation === "portrait") return item.height > item.width;
  return true;
}

function rateLimit(ip: string): { ok: boolean; retryAfter: number } {
  const now = Date.now();
  let hit = hits.get(ip);
  if (!hit || now >= hit.resetAt) {
    hit = { count: 0, resetAt: now + 60_000 };
    hits.set(ip, hit);
  }
  hit.count += 1;
  if (hits.size > 5000) {
    for (const [key, value] of hits) {
      if (now >= value.resetAt) hits.delete(key);
    }
  }
  if (hit.count <= RATE_LIMIT_PER_MIN) return { ok: true, retryAfter: 0 };
  return { ok: false, retryAfter: Math.max(1, Math.ceil((hit.resetAt - now) / 1000)) };
}

async function fetchJson(
  url: string,
  headers: Record<string, string> = {},
  opts: FetchOpts = {},
): Promise<unknown> {
  const attempts = opts.attempts ?? 2;
  const timeout = opts.timeout ?? UPSTREAM_TIMEOUT;
  let lastError: Error = new Error("upstream_failed");

  for (let attempt = 0; attempt < attempts; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const res = await fetch(url, {
        headers: {
          accept: "application/json",
          "user-agent": "liquid-glass-blog/0.2 (+https://github.com/ddtftx1/liquid-glass-blog)",
          ...headers,
        },
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`http_${res.status}`);
      return await res.json();
    } catch (err) {
      if (controller.signal.aborted) {
        lastError = new Error("upstream_timeout");
      } else if (err instanceof Error && /^http_\d+$/.test(err.message)) {
        lastError = err;
      } else {
        lastError = new Error("upstream_failed");
      }
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError;
}

async function getPool(key: string, loader: () => Promise<WallpaperItem[]>): Promise<WallpaperItem[]> {
  const now = Date.now();
  const hit = pools.get(key);
  if (hit && now - hit.at < POOL_TTL && hit.items.length) return hit.items;

  const items = await loader();
  if (items.length) pools.set(key, { at: now, items });
  if (pools.size > 200) pools.clear();
  return items;
}

/* ── provider: bing（必应每日壁纸） ── */
async function loadBing(
  _tag: string | undefined,
  orientation: string,
  opts: FetchOpts,
): Promise<WallpaperItem[]> {
  const data = (await fetchJson(
    "https://www.bing.com/HPImageArchive.aspx?format=js&idx=0&n=8&mkt=zh-CN",
    {},
    opts,
  )) as { images?: Array<Record<string, unknown>> };

  const suffix = orientation === "portrait" ? "_1080x1920.jpg" : "_1920x1080.jpg";
  const width = orientation === "portrait" ? 1080 : 1920;
  const height = orientation === "portrait" ? 1920 : 1080;

  const items: WallpaperItem[] = [];
  for (const row of data.images ?? []) {
    const base = typeof row.urlbase === "string" ? row.urlbase : "";
    if (!base.startsWith("/th?id=")) continue;

    const url = `https://www.bing.com${base}${suffix}`;
    if (!isAllowedUrl(url)) continue;

    const title = typeof row.title === "string" ? row.title : "";
    const copyright = typeof row.copyright === "string" ? row.copyright : "";
    const author = [title, copyright].filter(Boolean).join(" — ") || "Bing 每日壁纸";

    items.push({
      url,
      thumb: url,
      id: typeof row.hsh === "string" ? row.hsh : base,
      width,
      height,
      credit: {
        author,
        link: typeof row.copyrightlink === "string" ? row.copyrightlink : "https://www.bing.com",
        license: "Bing 每日壁纸",
      },
    });
  }
  return items;
}

/* ── provider: picsum（Lorem Picsum，Unsplash 摄影图库） ── */
async function loadPicsum(
  _tag: string | undefined,
  orientation: string,
  opts: FetchOpts,
): Promise<WallpaperItem[]> {
  const page = 1 + Math.floor(Math.random() * 8);
  const data = (await fetchJson(
    `https://picsum.photos/v2/list?page=${page}&limit=30`,
    {},
    opts,
  )) as Array<Record<string, unknown>>;

  const portrait = orientation === "portrait";
  const size = portrait ? "1080/1920" : "1920/1080";
  const thumbSize = portrait ? "360/640" : "640/360";

  const items: WallpaperItem[] = [];
  for (const row of Array.isArray(data) ? data : []) {
    const id = typeof row.id === "string" || typeof row.id === "number" ? String(row.id) : "";
    if (!id) continue;

    const url = `https://picsum.photos/id/${id}/${size}`;
    if (!isAllowedUrl(url)) continue;

    items.push({
      url,
      thumb: `https://picsum.photos/id/${id}/${thumbSize}`,
      id,
      width: portrait ? 1080 : 1920,
      height: portrait ? 1920 : 1080,
      credit: {
        author: typeof row.author === "string" ? row.author : undefined,
        link: typeof row.url === "string" ? row.url : undefined,
        license: "Unsplash · Lorem Picsum",
      },
    });
  }
  return items;
}

/* ── provider: nekos.best（全站 SFW，只有竖图） ── */
const NEKOS_CATEGORIES: Record<string, string> = {
  waifu: "waifu",
  anime: "waifu",
  二次元: "waifu",
  neko: "neko",
  猫: "neko",
  猫娘: "neko",
  husbando: "husbando",
  kitsune: "kitsune",
};

async function loadNekos(
  tag: string | undefined,
  orientation: string,
  opts: FetchOpts,
): Promise<WallpaperItem[]> {
  const category = NEKOS_CATEGORIES[(tag || "").toLowerCase()] ?? "waifu";
  const data = (await fetchJson(
    `https://nekos.best/api/v2/${category}?amount=20`,
    {},
    opts,
  )) as { results?: Array<Record<string, unknown>> };

  const items: WallpaperItem[] = [];
  for (const row of data.results ?? []) {
    const url = typeof row.url === "string" ? row.url : "";
    if (!isAllowedUrl(url)) continue;
    const dims = row.dimensions as { width?: number; height?: number } | undefined;
    const width = typeof dims?.width === "number" ? dims.width : undefined;
    const height = typeof dims?.height === "number" ? dims.height : undefined;
    // nekos 是 2–5MB 的 PNG，太大下载太慢（经代理要 5–10 秒）。
    // 只留「够做壁纸但不算大」的那批：面积 0.8–2.4 MP。
    if (width && height) {
      const area = width * height;
      if (area < 800_000 || area > 2_400_000) continue;
    }
    items.push({
      url,
      thumb: url,
      id: url.split("/").pop(),
      width,
      height,
      credit: {
        author: typeof row.artist_name === "string" ? row.artist_name : undefined,
        link:
          typeof row.source_url === "string"
            ? row.source_url
            : typeof row.artist_href === "string"
              ? row.artist_href
              : undefined,
        license: "nekos.best",
      },
    });
  }

  // 严格按方向过滤：要横屏却没有横屏图 → 返回空数组，由上层报 no_orientation_match
  if (orientation === "any") return items;
  return items.filter((item) => matchesOrientation(item, orientation));
}

/* ── provider: wallhaven（purity=100 写死 + 出口复核 sfw） ── */
async function loadWallhaven(
  tag: string | undefined,
  orientation: string,
  opts: FetchOpts,
): Promise<WallpaperItem[]> {
  const params = new URLSearchParams({
    categories: "110",
    purity: "100",
    sorting: "random",
    atleast: "1920x1080",
  });
  if (orientation === "landscape") params.set("ratios", "16x9");
  else if (orientation === "portrait") params.set("ratios", "9x16");
  if (tag) params.set("q", tag);

  const apiKey = env("WALLHAVEN_API_KEY");
  if (apiKey) params.set("apikey", apiKey);

  const data = (await fetchJson(
    `https://wallhaven.cc/api/v1/search?${params.toString()}`,
    {},
    { attempts: 1, timeout: 5000, ...opts },
  )) as {
    data?: Array<Record<string, unknown>>;
  };

  const items: WallpaperItem[] = [];
  for (const row of data.data ?? []) {
    if (row.purity !== "sfw") continue;
    const url = typeof row.path === "string" ? row.path : "";
    if (!isAllowedUrl(url)) continue;

    const thumbs = row.thumbs as Record<string, string> | undefined;
    const thumb = thumbs?.large || thumbs?.original || url;
    const uploader = row.uploader as { username?: string } | undefined;

    items.push({
      url,
      thumb: isAllowedUrl(thumb) ? thumb : url,
      id: typeof row.id === "string" ? row.id : undefined,
      color: typeof row.color === "string" ? row.color : undefined,
      width: typeof row.dimension_x === "number" ? row.dimension_x : undefined,
      height: typeof row.dimension_y === "number" ? row.dimension_y : undefined,
      purity: typeof row.purity === "string" ? row.purity : undefined,
      credit: {
        author: uploader?.username,
        link: typeof row.short_url === "string" ? row.short_url : undefined,
        license: "Wallhaven",
      },
    });
  }
  return items;
}

/* ── provider: nekosapi（nekosapi.com v4，只要 rating=safe，再按标签列黑名单复核） ── */
/** nekosapi 的 safe 里仍混着擦边（bikini / exposed_girl_breasts 等）；看见这些标签就直接丢 */
const NEKOSAPI_BLOCK = new Set([
  "bikini",
  "swimsuit",
  "lingerie",
  "panties",
  "underwear",
  "bra",
  "cleavage",
  "exposed_girl_breasts",
  "large_breasts",
  "huge_breasts",
  "breasts",
  "nipples",
  "nude",
  "topless",
  "see_through",
  "wet_clothes",
  "bondage",
  "ass",
  "thighhighs", // 擦边概率高的着装类也先避一下
]);

async function loadNekosapi(
  _tag: string | undefined,
  orientation: string,
  opts: FetchOpts,
): Promise<WallpaperItem[]> {
  // v4 的 images/random 一次最多 50 张（都带 rating）；要横图 / 竖图只能本地按尺寸筛，所以一次多取点
  const data = (await fetchJson(
    "https://api.nekosapi.com/v4/images/random?rating=safe&limit=50",
    {},
    { attempts: 1, timeout: 6000, ...opts },
  )) as unknown;

  const rows = Array.isArray(data) ? (data as Array<Record<string, unknown>>) : [];
  const items: WallpaperItem[] = [];
  for (const row of rows) {
    if (String(row.rating || "") !== "safe") continue;
    const tags = Array.isArray(row.tags) ? (row.tags as unknown[]).map((t) => String(t).toLowerCase()) : [];
    if (tags.some((t) => NEKOSAPI_BLOCK.has(t))) continue;
    const url = typeof row.url === "string" ? row.url : "";
    if (!isAllowedUrl(url)) continue;
    items.push({
      url,
      thumb: url,
      id: typeof row.id === "number" || typeof row.id === "string" ? String(row.id) : url.split("/").pop(),
      credit: {
        author: typeof row.artist_name === "string" ? row.artist_name : undefined,
        link: typeof row.source_url === "string" ? row.source_url : undefined,
        license: "nekosapi",
      },
    });
  }
  if (!items.length) throw new Error("upstream_failed");
  // 不知道尺寸时 matchesOrientation 会放行（“不知道就不排除”），但新源要保证真的能出对方向：宁可少不能全竖
  return items.filter((item) => matchesOrientation(item, orientation));
}

/* ── provider: alcy（t.alcy.cc 随机二次元图：pc 横图 / mp 竖图） ── */
async function loadAlcy(
  _tag: string | undefined,
  orientation: string,
  opts: FetchOpts,
): Promise<WallpaperItem[]> {
  // pc：横图集合（1920–3840 宽）；mp：竖图集合（手机壁纸）
  const p = orientation === "portrait" ? "mp" : "pc";
  // 并发拉 6 次，每个 302 到 /pic/… 下的 webp（同域名，手动跟一跳）
  const results = await Promise.allSettled(
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(async () => {
      // 这个接口 302 到同域名下的 /pic/…webp；Workers 里 redirect:"manual" 的 location 读不到，
      // 所以让它自己跟，回来再验最终 URL 还在白名单里（防跳到别处）
      const res = await fetch(`https://t.alcy.cc/${p}`, {
        redirect: "follow",
        signal: AbortSignal.timeout(Math.min(opts.timeout ?? UPSTREAM_TIMEOUT, 8000)),
        headers: { accept: "image/webp,image/jpeg,image/*", "user-agent": "liquid-glass-blog/0.2" },
      });
      const finalUrl = res.url || "";
      if (!finalUrl || !isAllowedUrl(finalUrl)) throw new Error("host_not_allowed");
      const type = res.headers.get("content-type") || "";
      if (!type.startsWith("image/")) throw new Error("not_image");
      if (res.body && typeof res.body.cancel === "function") void res.body.cancel();
      return finalUrl;
    }),
  );
  const seen = new Set<string>();
  const items: WallpaperItem[] = [];
  for (const r of results) {
    if (r.status !== "fulfilled") continue;
    const url = r.value;
    if (seen.has(url)) continue;
    seen.add(url);
    items.push({
      url,
      thumb: url,
      id: url.split("/").pop(),
      credit: { author: "alcy.cc", license: "二次元壁纸" },
    });
  }
  if (!items.length) throw new Error("upstream_failed");
  return items;
}

/* ── provider: waifu.pics（只允许 /sfw/ 路径） ── */
const WAIFU_CATEGORIES = new Set(["waifu", "neko", "shinobu", "landscape"]);

async function loadWaifu(
  tag: string | undefined,
  _orientation: string,
  opts: FetchOpts,
): Promise<WallpaperItem[]> {
  const lower = (tag || "").toLowerCase();
  const category = WAIFU_CATEGORIES.has(lower) ? lower : "waifu";

  const results = await Promise.allSettled(
    [0, 1, 2, 3].map(
      () => fetchJson(`https://api.waifu.pics/sfw/${category}`, {}, opts) as Promise<{ url?: string }>,
    ),
  );

  const items: WallpaperItem[] = [];
  for (const result of results) {
    if (result.status !== "fulfilled") continue;
    const url = result.value.url;
    if (typeof url !== "string" || !isAllowedUrl(url)) continue;
    items.push({
      url,
      thumb: url,
      id: url.split("/").pop(),
      credit: { author: "waifu.pics", license: "waifu.pics" },
    });
  }
  if (!items.length) throw new Error("upstream_failed");
  return items;
}

/* ── provider: unsplash（需要 UNSPLASH_ACCESS_KEY） ── */
async function loadUnsplash(
  tag: string | undefined,
  orientation: string,
  opts: FetchOpts,
): Promise<WallpaperItem[]> {
  const key = env("UNSPLASH_ACCESS_KEY");
  if (!key) throw new Error("unsplash_key_missing");

  const params = new URLSearchParams({
    query: tag || "minimal landscape",
    per_page: "12",
    content_filter: "high",
  });
  if (orientation === "landscape" || orientation === "portrait") params.set("orientation", orientation);

  const data = (await fetchJson(
    `https://api.unsplash.com/search/photos?${params.toString()}`,
    { authorization: `Client-ID ${key}` },
    opts,
  )) as { results?: Array<Record<string, unknown>> };

  const items: WallpaperItem[] = [];
  for (const row of data.results ?? []) {
    const urls = row.urls as Record<string, string> | undefined;
    const raw = urls?.raw;
    if (!raw) continue;

    const full = `${raw}${raw.includes("?") ? "&" : "?"}w=1920&q=80&fm=webp&fit=max`;
    if (!isAllowedUrl(full)) continue;

    const user = row.user as { name?: string; links?: { html?: string } } | undefined;
    const page = typeof row.links === "object" && row.links ? (row.links as { html?: string }).html : undefined;
    const authorLink = user?.links?.html || page;

    items.push({
      url: full,
      thumb: isAllowedUrl(urls?.small || "") ? urls?.small : full,
      id: typeof row.id === "string" ? row.id : undefined,
      color: typeof row.color === "string" ? row.color : undefined,
      width: typeof row.width === "number" ? row.width : undefined,
      height: typeof row.height === "number" ? row.height : undefined,
      credit: {
        author: user?.name,
        link: authorLink
          ? `${authorLink}${authorLink.includes("?") ? "&" : "?"}utm_source=liquid-glass-blog&utm_medium=referral`
          : undefined,
        license: "Unsplash",
      },
    });
  }
  return items;
}

function loadPool(
  source: string,
  tag: string | undefined,
  orientation: string,
  opts: FetchOpts,
): Promise<WallpaperItem[]> {
  switch (source) {
    case "bing":
      return loadBing(tag, orientation, opts);
    case "picsum":
      return loadPicsum(tag, orientation, opts);
    case "nekos":
      return loadNekos(tag, orientation, opts);
    case "waifu":
      return loadWaifu(tag, orientation, opts);
    case "nekosapi":
      return loadNekosapi(tag, orientation, opts);
    case "alcy":
      return loadAlcy(tag, orientation, opts);
    case "unsplash":
      return loadUnsplash(tag, orientation, opts);
    case "wallhaven":
    default:
      return loadWallhaven(tag, orientation, opts);
  }
}

/** random 的候选集：只留能出当前方向的源，Unsplash 还要有 key */
function randomCandidates(orientation: string): string[] {
  const all = ["bing", "picsum", "wallhaven", "nekos", "nekosapi", "alcy"];
  if (env("UNSPLASH_ACCESS_KEY")) all.push("unsplash");
  return all.filter((source) => supportsOrientation(source, orientation));
}

function shuffle<T>(list: T[]): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** 取某个源的一批候选 → 出口复核（域名白名单 + purity）→ 随机挑一张；exclude 里的 id 尽量不挑 */
async function pickFromSource(
  source: string,
  tag: string | undefined,
  orientation: string,
  opts: FetchOpts,
  exclude: Set<string> = new Set(),
): Promise<WallpaperItem> {
  const items = await getPool(`${source}:${tag || ""}:${orientation}`, () =>
    loadPool(source, tag, orientation, opts),
  );
  const usable = items.filter((item) => isAllowedUrl(item.url) && (!item.purity || item.purity === "sfw"));
  if (!usable.length) throw new Error("no_orientation_match");
  // 排除最近看过的：先在「没看过」的里挑，全看过了才退回全部
  const fresh = exclude.size ? usable.filter((item) => !exclude.has(item.id || item.url)) : usable;
  const pool = fresh.length ? fresh : usable;
  return pool[Math.floor(Math.random() * pool.length)];
}

function okResponse(source: string, provider: string, pick: WallpaperItem): Response {
  return json(
    {
      ok: true,
      source,
      provider,
      url: pick.url,
      thumb: pick.thumb || pick.url,
      id: pick.id,
      credit: pick.credit,
      color: pick.color,
      expires: Math.floor(Date.now() / 1000) + 600,
    },
    // 每次都要能「换一张」，所以响应不进 CDN 缓存；上游结果由函数内候选池缓存 10 分钟
    { headers: { "cache-control": "no-store" } },
  );
}

async function handleWallpaper(req: Request): Promise<Response> {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return json({ ok: false, error: "method_not_allowed" }, { status: 405, headers: { allow: "GET, HEAD" } });
  }

  const url = new URL(req.url);

  // ── 图片代理模式：GET /api/wallpaper?img=<url>
  // 浏览器直连图片失败时（被墙 / 防盗链 / WebView 拦截），前端退到同源代理。
  // 只允许白名单域名，防止变成开放代理。
  const imgParam = url.searchParams.get("img");
  if (imgParam) {
    if (!isAllowedUrl(imgParam)) {
      return json({ ok: false, error: "img_host_not_allowed" }, { status: 400 });
    }
    try {
      // 注意：nekos.best 图片对浏览器 UA 返回 403（面向 Cloudflare 的机器人规则），
      // 所以代理这里固定用一个非浏览器 UA，别改成 Mozilla/...
      // 重定向手动跟（picsum.photos 会 302 到 fastly.picsum.photos），每一跳都必须还在白名单里，
      // 不然就是开放代理。
      let target = imgParam;
      let upstream: Response | null = null;
      for (let hop = 0; hop < 4; hop++) {
        const res = await fetch(target, {
          headers: { accept: "image/*", "user-agent": "liquid-glass-blog/0.2" },
          signal: AbortSignal.timeout(15000),
          redirect: "manual",
        });
        if (res.status >= 300 && res.status < 400) {
          const loc = res.headers.get("location") || "";
          const resolved = new URL(loc, target).toString();
          if (!isAllowedUrl(resolved)) throw new Error("redirect_not_allowed");
          target = resolved;
          continue;
        }
        upstream = res;
        break;
      }
      if (!upstream) throw new Error("too_many_redirects");
      if (!upstream.ok) throw new Error(`http_${upstream.status}`);
      const type = upstream.headers.get("content-type") || "application/octet-stream";
      if (!type.startsWith("image/")) throw new Error("not_image");
      return new Response(upstream.body, {
        status: 200,
        headers: {
          "content-type": type,
          "cache-control": "public, s-maxage=86400, stale-while-revalidate=604800",
          "access-control-allow-origin": "*",
        },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "img_proxy_failed";
      const safe = /^[a-z0-9_]+$/.test(message) ? message : "img_proxy_failed";
      return json({ ok: false, error: safe }, { status: 502 });
    }
  }

  // ── 元信息模式：GET /api/wallpaper?meta=1
  // 告诉前端「这台服务器上哪些源现在真的能用」（如 unsplash 没配 key 就不列出来）
  if (url.searchParams.get("meta")) {
    const available = ["local", "bing", "picsum", "nekos", "nekosapi", "alcy", "wallhaven"];
    if (env("UNSPLASH_ACCESS_KEY")) available.push("unsplash");
    return json(
      { ok: true, sources: available },
      { headers: { "cache-control": "public, s-maxage=300" } },
    );
  }

  // SFW 硬规则 1：入口拒绝非 1 的 sfw
  const sfw = url.searchParams.get("sfw");
  if (sfw !== null && sfw !== "1") {
    return json({ ok: false, error: "sfw_required" }, { status: 400 });
  }

  // Cloudflare（Pages Functions / Worker）用 cf-connecting-ip；Vercel 用 x-forwarded-for
  const ip =
    req.headers.get("cf-connecting-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "local";
  const limit = rateLimit(ip);
  if (!limit.ok) {
    return json(
      { ok: false, error: "rate_limited" },
      { status: 429, headers: { "retry-after": String(limit.retryAfter) } },
    );
  }

  const rawSource = (url.searchParams.get("source") || "wallhaven").toLowerCase();
  const isRandom = rawSource === "random";
  const source = isRandom ? "random" : ALLOWED_SOURCES.has(rawSource) ? rawSource : "wallhaven";

  const tag = (url.searchParams.get("tag") || "").trim().slice(0, 40) || undefined;
  const orientationRaw = url.searchParams.get("orientation") || "landscape";
  const orientation = ORIENTATIONS.has(orientationRaw) ? orientationRaw : "landscape";
  // 最近看过的 id（逗号分隔，最多 12 个）：源里还有别的就尽量不重复
  const exclude = new Set(
    (url.searchParams.get("exclude") || "")
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean)
      .slice(0, 12),
  );

  try {
    if (isRandom) {
      const candidates = shuffle(randomCandidates(orientation));
      if (!candidates.length) throw new Error("no_candidates");

      const started = Date.now();
      let lastError = "upstream_failed";
      for (const candidate of candidates) {
        if (Date.now() - started > RANDOM_BUDGET) break;
        try {
          const pick = await pickFromSource(candidate, tag, orientation, { attempts: 1, timeout: 4000 }, exclude);
          return okResponse("random", candidate, pick);
        } catch (err) {
          lastError = err instanceof Error ? err.message : "upstream_failed";
        }
      }
      throw new Error(lastError);
    }

    const pick = await pickFromSource(source, tag, orientation, {}, exclude);
    return okResponse(source, source, pick);
  } catch (err) {
    const message = err instanceof Error ? err.message : "upstream_failed";
    const safe = /^[a-z0-9_]+$/.test(message) ? message : "upstream_failed";
    return json(
      { ok: false, error: safe, fallback: FAIL_FALLBACK },
      { headers: { "cache-control": "public, s-maxage=60" } },
    );
  }
}

/* ── 兼容两种调用方式：Vercel Node Function (req, res) 与 Web Request → Response ── */
interface NodeLikeRequest {
  url?: string;
  method?: string;
  headers?: Record<string, string | string[] | undefined> | Headers;
}

interface NodeLikeResponse {
  statusCode: number;
  setHeader(name: string, value: string): void;
  end(body?: string): void;
}

export default async function wallpaperHandler(
  request: Request | NodeLikeRequest,
  response?: NodeLikeResponse,
): Promise<Response | void> {
  if (response) {
    const req = request as NodeLikeRequest;
    const headers = new Headers();
    if (req.headers instanceof Headers) {
      req.headers.forEach((value, key) => headers.set(key, value));
    } else if (req.headers) {
      for (const [key, value] of Object.entries(req.headers)) {
        if (typeof value === "string") headers.set(key, value);
        else if (Array.isArray(value)) headers.set(key, value.join(", "));
      }
    }

    const raw = req.url || "/api/wallpaper";
    const absolute = /^https?:\/\//i.test(raw) ? raw : `https://localhost${raw.startsWith("/") ? "" : "/"}${raw}`;
    const webRequest = new Request(absolute, { method: req.method || "GET", headers });
    const webResponse = await handleWallpaper(webRequest);

    response.statusCode = webResponse.status;
    webResponse.headers.forEach((value, key) => response.setHeader(key, value));
    response.end(await webResponse.text());
    return;
  }
  return handleWallpaper(request as Request);
}

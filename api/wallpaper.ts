/**
 * GET /api/wallpaper —— 壁纸多源代理（Vercel Function / 本地 Vite dev 共用）
 *
 * 前端永远只认这一个接口；第三方 key、SFW 过滤、超时、缓存都在这里。
 * 支持 source = wallhaven | nekos | waifu | unsplash | random
 */

export const config = { runtime: "nodejs20.x" };

const ALLOWED_SOURCES = new Set(["wallhaven", "nekos", "waifu", "unsplash"]);
const ORIENTATIONS = new Set(["landscape", "portrait", "any"]);
const FAIL_FALLBACK = "/wallpapers/default-01.svg";

/** 出口域名白名单：不在名单里的 URL 一律丢弃 */
const IMG_HOSTS = new Set([
  "w.wallhaven.cc",
  "th.wallhaven.cc",
  "nekos.best",
  "cdn.waifu.pics",
  "api.waifu.pics",
  "images.unsplash.com",
]);

const POOL_TTL = 10 * 60 * 1000;
const UPSTREAM_TIMEOUT = 6000;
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

async function fetchJson(url: string, headers: Record<string, string> = {}): Promise<unknown> {
  let lastError: Error = new Error("upstream_failed");

  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT);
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

/* ── provider: nekos.best（全站 SFW） ── */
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

async function loadNekos(tag: string | undefined, orientation: string): Promise<WallpaperItem[]> {
  const category = NEKOS_CATEGORIES[(tag || "").toLowerCase()] ?? "waifu";
  const data = (await fetchJson(`https://nekos.best/api/v2/${category}?amount=12`)) as {
    results?: Array<Record<string, unknown>>;
  };

  const items: WallpaperItem[] = [];
  for (const row of data.results ?? []) {
    const url = typeof row.url === "string" ? row.url : "";
    if (!isAllowedUrl(url)) continue;
    const dims = row.dimensions as { width?: number; height?: number } | undefined;
    items.push({
      url,
      thumb: url,
      id: url.split("/").pop(),
      width: typeof dims?.width === "number" ? dims.width : undefined,
      height: typeof dims?.height === "number" ? dims.height : undefined,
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

  const matched = items.filter((item) => matchesOrientation(item, orientation));
  return matched.length ? matched : items;
}

/* ── provider: wallhaven（purity=100 写死 + 出口复核 sfw） ── */
async function loadWallhaven(tag: string | undefined, orientation: string): Promise<WallpaperItem[]> {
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

  const data = (await fetchJson(`https://wallhaven.cc/api/v1/search?${params.toString()}`)) as {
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

/* ── provider: waifu.pics（只允许 /sfw/ 路径） ── */
const WAIFU_CATEGORIES = new Set(["waifu", "neko", "shinobu", "landscape"]);

async function loadWaifu(tag: string | undefined): Promise<WallpaperItem[]> {
  const lower = (tag || "").toLowerCase();
  const category = WAIFU_CATEGORIES.has(lower) ? lower : "waifu";

  const results = await Promise.allSettled(
    [0, 1, 2, 3].map(() => fetchJson(`https://api.waifu.pics/sfw/${category}`) as Promise<{ url?: string }>),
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
async function loadUnsplash(tag: string | undefined, orientation: string): Promise<WallpaperItem[]> {
  const key = env("UNSPLASH_ACCESS_KEY");
  if (!key) throw new Error("unsplash_key_missing");

  const params = new URLSearchParams({
    query: tag || "minimal landscape",
    per_page: "12",
    content_filter: "high",
  });
  if (orientation === "landscape" || orientation === "portrait") params.set("orientation", orientation);

  const data = (await fetchJson(`https://api.unsplash.com/search/photos?${params.toString()}`, {
    authorization: `Client-ID ${key}`,
  })) as { results?: Array<Record<string, unknown>> };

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

function loadPool(source: string, tag: string | undefined, orientation: string): Promise<WallpaperItem[]> {
  switch (source) {
    case "nekos":
      return loadNekos(tag, orientation);
    case "waifu":
      return loadWaifu(tag);
    case "unsplash":
      return loadUnsplash(tag, orientation);
    case "wallhaven":
    default:
      return loadWallhaven(tag, orientation);
  }
}

async function handleWallpaper(req: Request): Promise<Response> {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return json({ ok: false, error: "method_not_allowed" }, { status: 405, headers: { allow: "GET, HEAD" } });
  }

  const url = new URL(req.url);

  // SFW 硬规则 1：入口拒绝非 1 的 sfw
  const sfw = url.searchParams.get("sfw");
  if (sfw !== null && sfw !== "1") {
    return json({ ok: false, error: "sfw_required" }, { status: 400 });
  }

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const limit = rateLimit(ip);
  if (!limit.ok) {
    return json(
      { ok: false, error: "rate_limited" },
      { status: 429, headers: { "retry-after": String(limit.retryAfter) } },
    );
  }

  let source = (url.searchParams.get("source") || "wallhaven").toLowerCase();
  if (source === "random") {
    const candidates = ["wallhaven", "nekos", "waifu"];
    if (env("UNSPLASH_ACCESS_KEY")) candidates.push("unsplash");
    source = candidates[Math.floor(Math.random() * candidates.length)];
  }
  if (!ALLOWED_SOURCES.has(source)) source = "wallhaven";

  const tag = (url.searchParams.get("tag") || "").trim().slice(0, 40) || undefined;
  const orientationRaw = url.searchParams.get("orientation") || "landscape";
  const orientation = ORIENTATIONS.has(orientationRaw) ? orientationRaw : "landscape";
  const cacheKey = `${source}:${tag || ""}:${orientation}`;

  try {
    const items = await getPool(cacheKey, () => loadPool(source, tag, orientation));
    // SFW 硬规则 2/3：出口再复核 purity 与域名白名单
    const usable = items.filter(
      (item) => isAllowedUrl(item.url) && (!item.purity || item.purity === "sfw"),
    );
    if (!usable.length) throw new Error("no_candidates");

    const pick = usable[Math.floor(Math.random() * usable.length)];
    return json(
      {
        ok: true,
        source,
        provider: source,
        url: pick.url,
        thumb: pick.thumb || pick.url,
        id: pick.id,
        credit: pick.credit,
        color: pick.color,
        expires: Math.floor(Date.now() / 1000) + 600,
      },
      { headers: { "cache-control": "public, s-maxage=600, stale-while-revalidate=86400" } },
    );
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

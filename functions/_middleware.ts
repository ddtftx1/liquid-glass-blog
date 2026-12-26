/**
 * Pages Functions 中间件：把「后台」收进独立子域 admin.mydesktop2026.dpdns.org，
 * 并且在边缘就把非管理员挡掉（不靠前端 JS）。
 *
 * - admin 子域 `/` → 只给 role=admin 的人看 admin.html；没登录 → /login；非管理员 → 403
 * - 主域 `/admin`、`/admin.html` → 302 到 admin 子域
 * - 其他请求（静态资源 / 各 API）照常放行
 */
import { currentUser } from "./api/_utils";

interface Ctx {
  request: Request;
  env: {
    DB: D1Database;
    SITE_URL?: string;
    ADMIN_HOST?: string;
    ASSETS: { fetch(req: Request): Promise<Response> };
  };
  next(): Promise<Response>;
}

const DEFAULT_SITE = "https://mydesktop2026.dpdns.org";
const DEFAULT_ADMIN_HOST = "admin.mydesktop2026.dpdns.org";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function gatePage(name: string, siteUrl: string): Response {
  const safe = escapeHtml(name);
  const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>只给博主 · 拾遗笺</title>
<style>
  :root { color-scheme: light dark; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #f6f2e9; color: #211c15;
         font-family: Georgia, "Songti SC", "Noto Serif CJK SC", serif; }
  main { max-width: 30rem; padding: 2rem; }
  p.eyebrow { letter-spacing: .28em; font-size: .72rem; color: #7a6f61; margin: 0 0 1.2rem; }
  h1 { font-size: 1.6rem; font-weight: 500; margin: 0 0 .8rem; }
  p { line-height: 1.8; color: #4a4137; margin: 0 0 .5rem; }
  a { color: #9a6b3f; }
  @media (prefers-color-scheme: dark) {
    body { background: #14120f; color: #efe8db; }
    p { color: #b7ac9c; }
  }
</style>
</head>
<body>
<main>
  <p class="eyebrow">拾遗笺 · 后台</p>
  <h1>这里只有博主能进。</h1>
  <p>当前登录的是 ${safe}。</p>
  <p><a href="${siteUrl}/">← 回博客</a> · <a href="/login?next=%2Fadmin.html">换个账号登录</a></p>
</main>
</body>
</html>`;
  return new Response(html, {
    status: 403,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-robots-tag": "noindex",
    },
  });
}

export async function onRequest(context: Ctx): Promise<Response> {
  const url = new URL(context.request.url);
  const env = context.env;
  const siteUrl = (env.SITE_URL || DEFAULT_SITE).replace(/\/$/, "");
  const adminHost = env.ADMIN_HOST || DEFAULT_ADMIN_HOST;
  const host = url.hostname;
  const path = url.pathname;

  if (host === adminHost) {
    // 子域里只认根路径当后台；/admin.html 收成 /
    if (path === "/admin.html" || path === "/admin") {
      return Response.redirect(`${url.origin}/`, 302);
    }
    if (path !== "/") return context.next();

    let user: { name: string; role: string } | null = null;
    try {
      user = await currentUser(context.request, env.DB);
    } catch {
      user = null;
    }
    if (!user) {
      return Response.redirect(`${url.origin}/login?next=%2Fadmin.html`, 302);
    }
    if (user.role !== "admin") return gatePage(user.name, siteUrl);

    const asset = await env.ASSETS.fetch(
      new Request(new URL("/admin.html", url).toString(), { headers: context.request.headers }),
    );
    const headers = new Headers(asset.headers);
    headers.set("cache-control", "no-store");
    headers.set("x-robots-tag", "noindex");
    return new Response(asset.body, { status: asset.status, headers });
  }

  // 主站的旧地址 → admin 子域
  if (path === "/admin" || path === "/admin.html") {
    return Response.redirect(`https://${adminHost}/`, 302);
  }

  return context.next();
}

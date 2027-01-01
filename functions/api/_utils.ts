/** 评论 / 账号接口共用的小工具（Cookie、密码哈希、当前用户） */

export const COOKIE_NAME = "shijian_session";
export const SESSION_DAYS = 30;

export interface SessionUser {
  id: number;
  name: string;
  role: string;
  /** 头像 URL（空 = 评论里用首字圆圈） */
  avatar?: string;
}

export interface CommentEnv {
  DB: D1Database;
  ADMIN_NAME?: string;
  ADMIN_EMAIL?: string;
  ADMIN_GITHUB?: string;
  SITE_URL?: string;
  CF_ACCOUNT_ID?: string;
  CF_EMAIL_TOKEN?: string;
  CLOUDFLARE_API_TOKEN?: string;
  MAIL_FROM?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM?: string;
  GITHUB_CLIENT_ID?: string;
  GITHUB_CLIENT_SECRET?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  /** Cloudflare Turnstile（人机验证）：site key 公开，secret 走 Pages secret；没配 secret 就关掉验证 */
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
}

export function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...headers,
    },
  });
}

export function jsonError(error: string, status = 400): Response {
  return json({ ok: false, error }, status);
}

/** 是不是博主本人（按 ADMIN_NAME 认）：评论/登录页里只有本人显示「博主」，其他管理员显示「管理员」 */
export function isOwnerName(env: CommentEnv, name: string): boolean {
  const adminName = (env.ADMIN_NAME || "ddtftx1").trim().toLowerCase();
  return !!name && name.trim().toLowerCase() === adminName;
}

/** 取所有同名 cookie 的值：主域上可能同时有旧版 host-only 残留和新版带 Domain 的，浏览器两个都会发来 */
export function getCookies(request: Request, name: string): string[] {
  const header = request.headers.get("cookie") || "";
  const out: string[] = [];
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx < 0) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      const raw = part.slice(idx + 1).trim();
      try {
        out.push(decodeURIComponent(raw));
      } catch {
        out.push(raw);
      }
    }
  }
  return out;
}

export function getCookie(request: Request, name: string): string | null {
  const all = getCookies(request, name);
  return all.length ? all[0] : null;
}

/** 同一站点的主子域共用登录态：在 *.dpdns.org 下发的 cookie 带上对应的根域 Domain（如 mydesktop2026.dpdns.org / mydesktop2025.dpdns.org） */
function cookieDomain(request: Request): string {
  const host = new URL(request.url).hostname;
  const m = /(?:^|\.)([a-z0-9-]+\.dpdns\.org)$/.exec(host);
  if (m) return `; Domain=${m[1]}`;
  return "";
}

export function sessionCookie(token: string, maxAgeSeconds: number, request: Request): string {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  const domain = cookieDomain(request);
  if (maxAgeSeconds <= 0) {
    return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${domain}${secure}`;
  }
  return `${COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${domain}${secure}`;
}

/**
 * 一次登录要下发的全部 cookie：新 session（带 Domain，主子域共用）+ 顺手清掉旧版 host-only 同名残留。
 * 不清的话浏览器会同时发两条同名 cookie，读的时候容易读到旧的那条。
 */
export function sessionCookies(token: string, maxAgeSeconds: number, request: Request): string[] {
  const out: string[] = [];
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  if (cookieDomain(request)) {
    out.push(`${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`);
  }
  out.push(sessionCookie(token, maxAgeSeconds, request));
  return out;
}

export function randomHex(bytes: number): string {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return [...buf].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** PBKDF2-SHA256（WebCrypto，Cloudflare Workers 原生支持） */
export async function hashPassword(password: string, salt: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, [
    "deriveBits",
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: enc.encode(salt), iterations: 100_000, hash: "SHA-256" },
    key,
    256,
  );
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export { timingSafeEqual };

export async function currentUser(request: Request, db: D1Database): Promise<SessionUser | null> {
  // 同名 cookie 可能有多个（旧版 host-only 残留 + 新版带 Domain 的），逐个试，直到找到有效 session
  const tokens = getCookies(request, COOKIE_NAME);
  for (const token of tokens) {
    if (!token) continue;
    const row = await db
      .prepare(
        `SELECT u.id AS id, u.name AS name, u.role AS role, u.avatar AS avatar, s.expires_at AS expires_at
           FROM sessions s JOIN users u ON u.id = s.user_id
          WHERE s.token = ?`,
      )
      .bind(token)
      .first<{ id: number; name: string; role: string; avatar?: string | null; expires_at: number }>();
    if (!row) continue;
    if (Number(row.expires_at) < Date.now()) {
      await db.prepare("DELETE FROM sessions WHERE token = ?").bind(token).run();
      continue;
    }
    return { id: Number(row.id), name: row.name, role: row.role, avatar: row.avatar || "" };
  }
  return null;
}

export async function createSession(
  db: D1Database,
  userId: number,
  request: Request,
): Promise<{ token: string; maxAge: number }> {
  const token = randomHex(32);
  const maxAge = SESSION_DAYS * 86_400;
  await db
    .prepare("INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)")
    .bind(token, userId, Date.now() + maxAge * 1000, new Date().toISOString())
    .run();
  void request;
  return { token, maxAge };
}

export async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const data = (await request.json()) as unknown;
    if (!data || typeof data !== "object") return null;
    return data as Record<string, unknown>;
  } catch {
    return null;
  }
}

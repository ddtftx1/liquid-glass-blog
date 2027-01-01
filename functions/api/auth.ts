/**
 * /api/auth —— 账号（邮箱验证码登录 / 密码登录 / GitHub 授权 / Google 授权 / 退出）
 *
 * POST { action: "send-code", email }
 * POST { action: "verify", email, code }                      // 已注册邮箱：验证码登录（邮箱注册已停用）
 * POST { action: "login", name? | email?, password }
 * POST { action: "bind-email", email, code }           // 登录后绑定邮箱
 * POST { action: "set-password", password, oldPassword? }  // 登录后设置/修改密码
 * POST { action: "logout" }
 * POST { action: "github-start" }                 → { deviceCode, userCode, verificationUri, interval }（设备码回退）
 * POST { action: "github-poll", deviceCode }      → { pending } | { user }
 * POST { action: "sso-ticket" }                   → { ticket }（已登录；给另一个域名换登录态，2 分钟一次性）
 * GET  ?action=sso-finish&ticket=…&next=…         → 在另一个域名落下 session cookie 再 302 回 next
 * GET  ?action=github&next=/…                     → 302 到 GitHub 授权（配了 GITHUB_CLIENT_SECRET 才走这条）
 * GET  ?action=github-callback&code=…&state=…     → code 换 token → 登录 → 302 回 next
 * GET  ?action=google&next=/post?slug=xxx         → 302 到 Google
 * GET  ?action=google-callback&code=…&state=…     → 302 回站内
 * GET  （无 action）→ { ok, user, providers: { github, githubOAuth, google, mail } }
 */
import {
  COOKIE_NAME,
  createSession,
  currentUser,
  getCookie,
  getCookies,
  hashPassword,
  isOwnerName,
  json,
  jsonError,
  randomHex,
  readJson,
  sessionCookies,
  timingSafeEqual,
  type CommentEnv,
  type SessionUser,
} from "./_utils";
import { mailerReady, sendVerificationCode } from "./_mail";
import { verifyTurnstile, turnstileSiteKey, turnstileEnabled } from "./_turnstile";

interface Ctx {
  request: Request;
  env: CommentEnv;
}

interface UserRow {
  id: number;
  name: string;
  role: string;
  password_hash: string;
  salt: string;
  email: string | null;
  provider: string | null;
  provider_id: string | null;
}

const EMAIL_RE = /^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/;
const CODE_TTL_MS = 10 * 60 * 1000;
const CODE_COOLDOWN_MS = 60 * 1000;
/** 没配自己的 GitHub OAuth App 时，用 GitHub CLI 的公开 client_id 走设备码流程 */
const DEFAULT_GITHUB_CLIENT_ID = "178c6fc778ccc68e1d6a";
const OAUTH_COOKIE = "shijian_oauth";
const OAUTH_NEXT_COOKIE = "shijian_oauth_next";
const GH_STATE_COOKIE = "shijian_gh_state";
const GH_NEXT_COOKIE = "shijian_gh_next";

function normalizeEmail(raw: unknown): string {
  return String(raw ?? "").trim().toLowerCase();
}

/**
 * next 只许站内相对路径。除了必须单斜杠开头、不能 // 开头，
 * 还要挡掉反斜杠和控制字符：浏览器把 "/\evil.com" 当成 "//evil.com"（开放重定向）。
 */
function safeNextPath(raw: unknown): string {
  const value = String(raw ?? "").trim();
  if (!value.startsWith("/") || value.startsWith("//")) return "/";
  if (/[\\\u0000-\u001f]/.test(value)) return "/";
  return value;
}

function validEmail(email: string): boolean {
  return email.length <= 254 && EMAIL_RE.test(email);
}

function isAdmin(env: CommentEnv, nameKey: string, emailKey: string, githubLogin = ""): boolean {
  const adminName = (env.ADMIN_NAME || "ddtftx1").toLowerCase();
  const adminEmail = (env.ADMIN_EMAIL || "").trim().toLowerCase();
  const adminGithub = (env.ADMIN_GITHUB || "").trim().toLowerCase();
  return (
    nameKey === adminName ||
    (!!adminEmail && emailKey === adminEmail) ||
    (!!adminGithub && !!githubLogin && githubLogin.toLowerCase() === adminGithub)
  );
}

function sixDigits(): string {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return String(buf[0] % 1_000_000).padStart(6, "0");
}

function sanitizeName(raw: string, fallback: string): string {
  let name = raw.trim().replace(/[^\u3400-\u9fffA-Za-z0-9_-]/g, "").slice(0, 16);
  if (name.length < 2) name = fallback;
  if (name.length < 2) name = `读者${randomHex(2)}`;
  return name;
}

async function uniqueName(db: D1Database, base: string): Promise<string> {
  let name = base;
  for (let i = 1; i < 50; i++) {
    const key = name.toLowerCase();
    const row = await db.prepare("SELECT id FROM users WHERE name_key = ?").bind(key).first();
    if (!row) return name;
    const suffix = `-${i + 1}`;
    name = `${base.slice(0, 16 - suffix.length)}${suffix}`;
  }
  return `${base.slice(0, 10)}-${randomHex(2)}`;
}

function secureFlag(request: Request): string {
  return new URL(request.url).protocol === "https:" ? "; Secure" : "";
}

function siteOrigin(env: CommentEnv, request: Request): string {
  const fromEnv = (env.SITE_URL || "").trim().replace(/\/+$/, "");
  return fromEnv || new URL(request.url).origin;
}

function loginResponse(request: Request, user: SessionUser, token: string, maxAge: number, extra: Record<string, unknown> = {}): Response {
  const res = json({ ok: true, user, ...extra }, 200);
  // 每个 Set-Cookie 单独 append（拼成一个头会被浏览器拆错）
  for (const c of sessionCookies(token, maxAge, request)) res.headers.append("set-cookie", c);
  return res;
}

/** 验证邮箱验证码（最新一条未用的），成功就标记 used；错 5 次这条码直接作废（防穷举 6 位数字） */
const CODE_MAX_TRIES = 5;
async function consumeCode(db: D1Database, emailKey: string, code: string): Promise<"ok" | "bad" | "expired" | "locked"> {
  const row = await db
    .prepare("SELECT id, code, expires_at, tries FROM email_codes WHERE email_key = ? AND used = 0 ORDER BY id DESC LIMIT 1")
    .bind(emailKey)
    .first<{ id: number; code: string; expires_at: number; tries: number }>();
  if (!row) return "bad";
  if (Number(row.expires_at) < Date.now()) return "expired";
  if (Number(row.tries) >= CODE_MAX_TRIES) {
    await db.prepare("UPDATE email_codes SET used = 1 WHERE id = ?").bind(row.id).run();
    return "locked";
  }
  if (!timingSafeEqual(code.trim(), String(row.code))) {
    await db.prepare("UPDATE email_codes SET tries = tries + 1 WHERE id = ?").bind(row.id).run();
    return "bad";
  }
  await db.prepare("UPDATE email_codes SET used = 1 WHERE id = ?").bind(row.id).run();
  return "ok";
}

async function sendCode(request: Request, env: CommentEnv, body: Record<string, unknown>): Promise<Response> {
  const email = normalizeEmail(body.email);
  if (!validEmail(email)) return jsonError("邮箱格式不太对");

  const turnstile = await verifyTurnstile(request, env, body.turnstileToken, "login");
  if (!turnstile.ok) return jsonError(turnstile.error || "人机验证没通过", 403);

  const db = env.DB;
  const existing = await db
    .prepare("SELECT id FROM users WHERE email_key = ?")
    .bind(email)
    .first<{ id: number }>();

  const last = await db
    .prepare("SELECT created_at FROM email_codes WHERE email_key = ? ORDER BY id DESC LIMIT 1")
    .bind(email)
    .first<{ created_at: string }>();
  if (last) {
    const elapsed = Date.now() - Date.parse(last.created_at);
    if (elapsed >= 0 && elapsed < CODE_COOLDOWN_MS && elapsed < CODE_COOLDOWN_MS) {
      return jsonError(`刚发过一封，${Math.ceil((CODE_COOLDOWN_MS - elapsed) / 1000)} 秒后再试`, 429);
    }
  }

  const recent = await db
    .prepare("SELECT COUNT(*) AS n FROM email_codes WHERE email_key = ? AND created_at > ?")
    .bind(email, new Date(Date.now() - 10 * 60 * 1000).toISOString())
    .first<{ n: number }>();
  if (Number(recent?.n || 0) >= 5) return jsonError("发得太频繁了，过会儿再试", 429);

  const code = sixDigits();
  const result = await sendVerificationCode(env, email, code);
  if (!result.ok) return jsonError(result.message, 502);

  if (!result.pendingVerify) {
    await db
      .prepare("DELETE FROM email_codes WHERE email_key = ? AND used = 0")
      .bind(email)
      .run();
    await db
      .prepare("INSERT INTO email_codes (email_key, code, expires_at, used, created_at) VALUES (?, ?, ?, 0, ?)")
      .bind(email, code, Date.now() + CODE_TTL_MS, new Date().toISOString())
      .run();
  }

  return json({
    ok: true,
    exists: Boolean(existing),
    pendingVerify: Boolean(result.pendingVerify),
    message: result.message,
  });
}

/** 验证码通过后：邮箱已存在=登录；不存在=用验证码注册 */
async function verifyEmailCode(request: Request, env: CommentEnv, body: Record<string, unknown>): Promise<Response> {
  const email = normalizeEmail(body.email);
  if (!validEmail(email)) return jsonError("邮箱格式不太对");
  const code = String(body.code ?? "").trim();
  if (!/^\d{6}$/.test(code)) return jsonError("验证码是 6 位数字");

  const turnstile = await verifyTurnstile(request, env, body.turnstileToken, "login");
  if (!turnstile.ok) return jsonError(turnstile.error || "人机验证没通过", 403);

  const db = env.DB;
  const status = await consumeCode(db, email, code);
  if (status === "expired") return jsonError("验证码过期了，再发一封吧", 400);
  if (status === "locked") return jsonError("这条验证码错太多次，已作废，再发一封吧", 400);
  if (status !== "ok") return jsonError("验证码不对，再看看邮件", 400);

  const existing = await db
    .prepare("SELECT id, name, role FROM users WHERE email_key = ?")
    .bind(email)
    .first<{ id: number; name: string; role: string }>();
  if (!existing) {
    // 邮箱注册已停用：新用户请走 GitHub 登录（会自动建号）
    return jsonError("这个邮箱还没注册。去用 GitHub 登录一次，会自动建号。", 404);
  }

  const session = await createSession(db, Number(existing.id), request);
  return loginResponse(request, { id: Number(existing.id), name: existing.name, role: existing.role }, session.token, session.maxAge);
}

async function passwordLogin(request: Request, env: CommentEnv, body: Record<string, unknown>): Promise<Response> {
  const password = String(body.password ?? "");
  if (password.length < 6 || password.length > 64) return jsonError("密码要 6–64 位");

  const turnstile = await verifyTurnstile(request, env, body.turnstileToken, "login");
  if (!turnstile.ok) return jsonError(turnstile.error || "人机验证没通过", 403);

  const email = normalizeEmail(body.email);
  const name = String(body.name ?? "").trim().toLowerCase();
  let row: UserRow | null = null;
  if (email) {
    if (!validEmail(email)) return jsonError("邮箱格式不太对");
    row = await env.DB.prepare(
      "SELECT id, name, role, password_hash, salt, email, provider, provider_id FROM users WHERE email_key = ?",
    )
      .bind(email)
      .first<UserRow>();
  } else if (name) {
    row = await env.DB.prepare(
      "SELECT id, name, role, password_hash, salt, email, provider, provider_id FROM users WHERE name_key = ?",
    )
      .bind(name)
      .first<UserRow>();
  } else {
    return jsonError("填邮箱或昵称");
  }

  if (!row) return jsonError("邮箱或密码不对", 401);
  if (!row.password_hash) return jsonError("这个账号没设密码，用邮箱验证码或第三方登录吧", 400);
  const hash = await hashPassword(password, row.salt);
  if (!timingSafeEqual(hash, String(row.password_hash))) return jsonError("邮箱或密码不对", 401);

  const session = await createSession(env.DB, Number(row.id), request);
  return loginResponse(request, { id: Number(row.id), name: row.name, role: row.role }, session.token, session.maxAge);
}

interface AccountInfo {
  email: string;
  provider: string;
  hasPassword: boolean;
}

async function accountInfo(db: D1Database, userId: number): Promise<AccountInfo | null> {
  const row = await db
    .prepare("SELECT email, provider, password_hash FROM users WHERE id = ?")
    .bind(userId)
    .first<{ email: string | null; provider: string | null; password_hash: string | null }>();
  if (!row) return null;
  return {
    email: row.email || "",
    provider: row.provider || "email",
    hasPassword: Boolean(row.password_hash),
  };
}

/** 登录后绑定邮箱：验证码通过后把邮箱写进当前账号 */
async function bindEmail(request: Request, env: CommentEnv, body: Record<string, unknown>): Promise<Response> {
  const user = await currentUser(request, env.DB);
  if (!user) return jsonError("先登录", 401);
  const email = normalizeEmail(body.email);
  if (!validEmail(email)) return jsonError("邮箱格式不太对");
  const code = String(body.code ?? "").trim();
  if (!/^\d{6}$/.test(code)) return jsonError("验证码是 6 位数字");

  const db = env.DB;
  const owner = await db.prepare("SELECT id FROM users WHERE email_key = ?").bind(email).first<{ id: number }>();
  if (owner && Number(owner.id) !== user.id) return jsonError("这个邮箱已经绑到别的账号上了", 409);

  const status = await consumeCode(db, email, code);
  if (status === "expired") return jsonError("验证码过期了，再发一封吧", 400);
  if (status === "locked") return jsonError("这条验证码错太多次，已作废，再发一封吧", 400);
  if (status !== "ok") return jsonError("验证码不对，再看看邮件", 400);

  const row = await db
    .prepare("SELECT name_key, role FROM users WHERE id = ?")
    .bind(user.id)
    .first<{ name_key: string; role: string }>();
  const role = isAdmin(env, row?.name_key || "", email) ? "admin" : row?.role || user.role;
  await db
    .prepare("UPDATE users SET email = ?, email_key = ?, role = ? WHERE id = ?")
    .bind(email, email, role, user.id)
    .run();
  return json({
    ok: true,
    user: { ...user, role, owner: isOwnerName(env, user.name) },
    account: await accountInfo(db, user.id),
    message: "邮箱绑定好了。",
  });
}

/** 登录后设置 / 修改密码（原来有密码的要先验原密码） */
async function setPassword(request: Request, env: CommentEnv, body: Record<string, unknown>): Promise<Response> {
  const user = await currentUser(request, env.DB);
  if (!user) return jsonError("先登录", 401);
  const password = String(body.password ?? "");
  if (password.length < 6 || password.length > 64) return jsonError("密码要 6–64 位");

  const db = env.DB;
  const row = await db
    .prepare("SELECT password_hash, salt FROM users WHERE id = ?")
    .bind(user.id)
    .first<{ password_hash: string | null; salt: string | null }>();
  if (row?.password_hash) {
    const old = String(body.oldPassword ?? "");
    if (!old) return jsonError("先填原来的密码", 400);
    const oldHash = await hashPassword(old, row.salt || "");
    if (!timingSafeEqual(oldHash, row.password_hash)) return jsonError("原密码不对", 401);
  }
  const salt = randomHex(16);
  const hash = await hashPassword(password, salt);
  await db.prepare("UPDATE users SET password_hash = ?, salt = ? WHERE id = ?").bind(hash, salt, user.id).run();
  return json({
    ok: true,
    account: await accountInfo(db, user.id),
    message: row?.password_hash ? "密码改好了。" : "密码设好了，以后可以用邮箱 + 密码登录。",
  });
}

/** 第三方登录：按 provider 找到或创建账号 */
async function findOrCreateExternal(
  env: CommentEnv,
  provider: "github" | "google",
  providerId: string,
  displayName: string,
  email: string,
  fallbackName: string,
  login = "",
): Promise<SessionUser> {
  const db = env.DB;
  const adminGithub = (env.ADMIN_GITHUB || "").trim().toLowerCase();
  const isAdminGithub = provider === "github" && !!adminGithub && login.toLowerCase() === adminGithub;

  const byProvider = await db
    .prepare("SELECT id, name, role FROM users WHERE provider = ? AND provider_id = ?")
    .bind(provider, providerId)
    .first<{ id: number; name: string; role: string }>();
  if (byProvider) {
    if (isAdminGithub && byProvider.role !== "admin") {
      await db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").bind(byProvider.id).run();
      return { id: Number(byProvider.id), name: byProvider.name, role: "admin" };
    }
    return { id: Number(byProvider.id), name: byProvider.name, role: byProvider.role };
  }

  const emailKey = validEmail(email) ? email.toLowerCase() : "";
  if (emailKey) {
    const byEmail = await db
      .prepare("SELECT id, name, role, provider, provider_id FROM users WHERE email_key = ?")
      .bind(emailKey)
      .first<{ id: number; name: string; role: string; provider: string; provider_id: string | null }>();
    if (byEmail) {
      const role = isAdminGithub || isAdmin(env, byEmail.name.toLowerCase(), emailKey, login) ? "admin" : byEmail.role;
      if (!byEmail.provider_id || role !== byEmail.role) {
        await db
          .prepare(
            "UPDATE users SET provider = CASE WHEN provider_id IS NULL OR provider_id = '' THEN ? ELSE provider END, provider_id = COALESCE(provider_id, ?), role = ? WHERE id = ?",
          )
          .bind(provider, providerId, role, byEmail.id)
          .run();
      }
      return { id: Number(byEmail.id), name: byEmail.name, role };
    }
  }

  let base = sanitizeName(displayName, sanitizeName(fallbackName, `读者${randomHex(2)}`));
  if (isAdminGithub) base = sanitizeName(env.ADMIN_NAME || "ddtftx1", base);
  const name = await uniqueName(db, base);
  const nameKey = name.toLowerCase();
  const role = isAdminGithub || isAdmin(env, nameKey, emailKey, login) ? "admin" : "reader";
  const createdAt = new Date().toISOString();
  const result = await db
    .prepare(
      `INSERT INTO users (name, name_key, email, email_key, password_hash, salt, role, provider, provider_id, created_at)
       VALUES (?, ?, ?, ?, '', '', ?, ?, ?, ?)`,
    )
    .bind(name, nameKey, emailKey ? emailKey : null, emailKey || null, role, provider, providerId, createdAt)
    .run();
  const id = Number(result.meta?.last_row_id || 0);
  return { id, name, role };
}

async function githubStart(env: CommentEnv): Promise<Response> {
  const clientId = env.GITHUB_CLIENT_ID || DEFAULT_GITHUB_CLIENT_ID;
  try {
    const res = await fetch("https://github.com/login/device/code", {
      method: "POST",
      headers: { accept: "application/json", "content-type": "application/json" },
      body: JSON.stringify({ client_id: clientId, scope: "read:user user:email" }),
    });
    const data = (await res.json()) as {
      device_code?: string;
      user_code?: string;
      verification_uri?: string;
      expires_in?: number;
      interval?: number;
    };
    if (!res.ok || !data.device_code || !data.user_code) return jsonError("GitHub 登录暂时不可用", 502);
    return json({
      ok: true,
      deviceCode: data.device_code,
      userCode: data.user_code,
      verificationUri: data.verification_uri || "https://github.com/login/device",
      expiresIn: data.expires_in || 900,
      interval: data.interval || 5,
    });
  } catch {
    return jsonError("GitHub 登录暂时不可用", 502);
  }
}

async function githubPoll(request: Request, env: CommentEnv, body: Record<string, unknown>): Promise<Response> {
  const deviceCode = String(body.deviceCode ?? "");
  if (!deviceCode) return jsonError("缺少设备码");
  const clientId = env.GITHUB_CLIENT_ID || DEFAULT_GITHUB_CLIENT_ID;

  try {
    const res = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { accept: "application/json", "content-type": "application/json" },
      body: JSON.stringify({
        client_id: clientId,
        device_code: deviceCode,
        grant_type: "urn:ietf:params:oauth:grant-type:device_code",
      }),
    });
    const data = (await res.json()) as { access_token?: string; error?: string };
    if (!data.access_token) {
      if (data.error === "authorization_pending" || data.error === "slow_down") {
        return json({ ok: true, pending: true });
      }
      if (data.error === "expired_token") return jsonError("设备码过期了，重新点一次 GitHub 登录", 400);
      if (data.error === "access_denied") return jsonError("取消了 GitHub 授权", 400);
      return jsonError("GitHub 登录失败，再试一次", 502);
    }

    const headers = {
      authorization: `Bearer ${data.access_token}`,
      accept: "application/vnd.github+json",
      "user-agent": "shijian-blog",
    };
    const userRes = await fetch("https://api.github.com/user", { headers });
    if (!userRes.ok) return jsonError("读取 GitHub 账号失败", 502);
    const gh = (await userRes.json()) as {
      id?: number;
      login?: string;
      name?: string | null;
      email?: string | null;
    };
    if (!gh.id) return jsonError("读取 GitHub 账号失败", 502);

    let email = typeof gh.email === "string" ? gh.email : "";
    if (!email) {
      try {
        const mailRes = await fetch("https://api.github.com/user/emails", { headers });
        if (mailRes.ok) {
          const list = (await mailRes.json()) as { email?: string; primary?: boolean; verified?: boolean }[];
          const pick = list.find((m) => m.primary && m.verified) || list.find((m) => m.verified) || list[0];
          email = pick?.email || "";
        }
      } catch {
        /* 没拿到邮箱也能登录 */
      }
    }

    const user = await findOrCreateExternal(
      env,
      "github",
      String(gh.id),
      gh.name || gh.login || "",
      email,
      gh.login || "github",
      gh.login || "",
    );
    const session = await createSession(env.DB, user.id, request);
    return loginResponse(request, user, session.token, session.maxAge, { created: false });
  } catch {
    return jsonError("GitHub 登录失败，再试一次", 502);
  }
}

/** 配了自己的 GitHub OAuth App（有 secret）就走「跳 GitHub 授权再回来」；没有就退回设备码 */
function githubOAuthStart(request: Request, env: CommentEnv): Response {
  if (!env.GITHUB_CLIENT_SECRET) return jsonError("GitHub 授权登录还没配置（缺 GITHUB_CLIENT_SECRET）", 400);
  const clientId = env.GITHUB_CLIENT_ID || DEFAULT_GITHUB_CLIENT_ID;
  const url0 = new URL(request.url);
  const nextRaw = url0.searchParams.get("next") || "/";
  const site = new URL(siteOrigin(env, request));
  let next = `${site.origin}/`;
  try {
    const u = new URL(nextRaw, site);
    if ((u.protocol === "https:" || u.protocol === "http:") && (ssoHostAllowed(u.hostname) || u.hostname === site.hostname)) {
      next = u.toString();
    }
  } catch {
    /* 用首页 */
  }
  const state = randomHex(16);
  const redirectUri = `${siteOrigin(env, request)}/api/auth?action=github-callback`;
  const url = new URL("https://github.com/login/oauth/authorize");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("scope", "read:user user:email");
  url.searchParams.set("state", state);
  const secure = secureFlag(request);
  const res = new Response(null, { status: 302, headers: { location: url.toString() } });
  res.headers.append("set-cookie", `${GH_STATE_COOKIE}=${state}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600${secure}`);
  res.headers.append("set-cookie", `${GH_NEXT_COOKIE}=${encodeURIComponent(next)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600${secure}`);
  return res;
}

/** GitHub 授权回调：code 换 token → 拿用户信息 → 找号/建号 → 写 cookie → 回 next */
async function githubOAuthCallback(request: Request, env: CommentEnv): Promise<Response> {
  const url = new URL(request.url);
  const code = url.searchParams.get("code") || "";
  const state = url.searchParams.get("state") || "";
  const expected = getCookie(request, GH_STATE_COOKIE);
  const nextRaw = decodeURIComponent(getCookie(request, GH_NEXT_COOKIE) || "");
  const site = new URL(siteOrigin(env, request));
  let next = `${site.origin}/`;
  try {
    const u = new URL(nextRaw || "/", site);
    if (ssoHostAllowed(u.hostname) || u.hostname === site.hostname) next = u.toString();
  } catch {
    /* 用首页 */
  }
  const secure = secureFlag(request);
  const clearCookies = [
    `${GH_STATE_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`,
    `${GH_NEXT_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`,
  ];
  const fail = (reason: string): Response =>
    redirectWithCookies(`${site.origin}/login?next=${encodeURIComponent(next)}&login=github_${reason}`, clearCookies);

  if (!code || !state || !expected || state !== expected) return fail("failed");
  if (!env.GITHUB_CLIENT_SECRET) return fail("unset");

  try {
    const clientId = env.GITHUB_CLIENT_ID || DEFAULT_GITHUB_CLIENT_ID;
    const redirectUri = `${siteOrigin(env, request)}/api/auth?action=github-callback`;
    const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { accept: "application/json", "content-type": "application/json" },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: env.GITHUB_CLIENT_SECRET,
        code,
        redirect_uri: redirectUri,
      }),
    });
    const token = (await tokenRes.json()) as { access_token?: string };
    if (!tokenRes.ok || !token.access_token) return fail("failed");

    const headers = {
      authorization: `Bearer ${token.access_token}`,
      accept: "application/vnd.github+json",
      "user-agent": "shijian-blog",
    };
    const userRes = await fetch("https://api.github.com/user", { headers });
    if (!userRes.ok) return fail("failed");
    const gh = (await userRes.json()) as { id?: number; login?: string; name?: string | null; email?: string | null };
    if (!gh.id) return fail("failed");

    let email = typeof gh.email === "string" ? gh.email : "";
    if (!email) {
      try {
        const mailRes = await fetch("https://api.github.com/user/emails", { headers });
        if (mailRes.ok) {
          const list = (await mailRes.json()) as { email?: string; primary?: boolean; verified?: boolean }[];
          const pick = list.find((m) => m.primary && m.verified) || list.find((m) => m.verified) || list[0];
          email = pick?.email || "";
        }
      } catch {
        /* 没拿到邮箱也能登录 */
      }
    }

    const user = await findOrCreateExternal(
      env,
      "github",
      String(gh.id),
      gh.name || gh.login || "",
      email,
      gh.login || "github",
      gh.login || "",
    );
    const session = await createSession(env.DB, user.id, request);

    // next 落在 cookie 覆盖不到的另一域名（2025）→ 顺手发张 sso 票跳过去换 cookie
    const targetHost = new URL(next).hostname;
    const covered = targetHost === site.hostname || targetHost.endsWith(`.${site.hostname}`);
    let dest = next;
    if (!covered) {
      const ticket = randomHex(16);
      await env.DB
        .prepare("INSERT INTO sso_tickets (ticket, user_id, expires_at, used, created_at) VALUES (?, ?, ?, 0, ?)")
        .bind(ticket, user.id, Date.now() + 120_000, new Date().toISOString())
        .run();
      dest = `https://${targetHost}/api/auth?action=sso-finish&ticket=${encodeURIComponent(ticket)}&next=${encodeURIComponent(next)}`;
    }

    const res = new Response(null, { status: 302, headers: { location: dest } });
    for (const c of [...sessionCookies(session.token, session.maxAge, request), ...clearCookies]) {
      res.headers.append("set-cookie", c);
    }
    return res;
  } catch {
    return fail("failed");
  }
}

function googleStart(request: Request, env: CommentEnv): Response {
  const clientId = env.GOOGLE_CLIENT_ID || "";
  if (!clientId || !env.GOOGLE_CLIENT_SECRET) return jsonError("Google 登录还没配置", 400);
  const url0 = new URL(request.url);
  const nextRaw = url0.searchParams.get("next") || "/";
  const next = safeNextPath(nextRaw);
  const state = randomHex(16);
  const redirectUri = `${siteOrigin(env, request)}/api/auth?action=google-callback`;
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", state);
  url.searchParams.set("prompt", "select_account");
  const secure = secureFlag(request);
  return new Response(null, {
    status: 302,
    headers: {
      location: url.toString(),
      "set-cookie": `${OAUTH_COOKIE}=${state}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600${secure}`,
      // 第二个 Set-Cookie 用逗号拼会被浏览器拆开
    },
  });
}

function googleStartWithNext(request: Request, env: CommentEnv): Response {
  const base = googleStart(request, env);
  if (base.status !== 302) return base;
  const url0 = new URL(request.url);
  const nextRaw = url0.searchParams.get("next") || "/";
  const next = safeNextPath(nextRaw);
  const secure = secureFlag(request);
  const cookies = base.headers.get("set-cookie") || "";
  const res = new Response(null, { status: 302, headers: base.headers });
  res.headers.append(
    "set-cookie",
    `${OAUTH_NEXT_COOKIE}=${encodeURIComponent(next)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600${secure}`,
  );
  void cookies;
  return res;
}

async function googleCallback(request: Request, env: CommentEnv): Promise<Response> {
  const url = new URL(request.url);
  const code = url.searchParams.get("code") || "";
  const state = url.searchParams.get("state") || "";
  const expected = getCookie(request, OAUTH_COOKIE);
  const nextRaw = decodeURIComponent(getCookie(request, OAUTH_NEXT_COOKIE) || "/");
  const next = safeNextPath(nextRaw);
  const secure = secureFlag(request);

  const clearCookies = [
    `${OAUTH_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`,
    `${OAUTH_NEXT_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`,
  ];

  if (!code || !state || !expected || state !== expected) {
    return redirectWithCookies(`${next}${next.includes("?") ? "&" : "?"}login=google_failed`, clearCookies);
  }
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
    return redirectWithCookies(`${next}${next.includes("?") ? "&" : "?"}login=google_unset`, clearCookies);
  }

  try {
    const redirectUri = `${siteOrigin(env, request)}/api/auth?action=google-callback`;
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }).toString(),
    });
    const token = (await tokenRes.json()) as { access_token?: string };
    if (!tokenRes.ok || !token.access_token) {
      return redirectWithCookies(`${next}${next.includes("?") ? "&" : "?"}login=google_failed`, clearCookies);
    }
    const infoRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { authorization: `Bearer ${token.access_token}` },
    });
    if (!infoRes.ok) {
      return redirectWithCookies(`${next}${next.includes("?") ? "&" : "?"}login=google_failed`, clearCookies);
    }
    const info = (await infoRes.json()) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
      given_name?: string;
    };
    if (!info.sub) {
      return redirectWithCookies(`${next}${next.includes("?") ? "&" : "?"}login=google_failed`, clearCookies);
    }
    const email = info.email_verified ? info.email || "" : "";
    const user = await findOrCreateExternal(env, "google", String(info.sub), info.name || info.given_name || "", email, "google");
    const session = await createSession(env.DB, user.id, request);
    const res = new Response(null, { status: 302, headers: { location: next } });
    for (const c of [...sessionCookies(session.token, session.maxAge, request), ...clearCookies]) {
      res.headers.append("set-cookie", c);
    }
    return res;
  } catch {
    return redirectWithCookies(`${next}${next.includes("?") ? "&" : "?"}login=google_failed`, clearCookies);
  }
}

function redirectWithCookies(location: string, cookies: string[]): Response {
  const res = new Response(null, { status: 302, headers: { location } });
  for (const c of cookies) res.headers.append("set-cookie", c);
  return res;
}

/** 同站多个域名（mydesktop2026 / mydesktop2025 + 它们的子域）之间同步登录态用的白名单 */
const SSO_HOSTS = ["mydesktop2026.dpdns.org", "mydesktop2025.dpdns.org"];

function ssoHostAllowed(hostname: string): boolean {
  return SSO_HOSTS.some((d) => hostname === d || hostname.endsWith(`.${d}`));
}

/** 已登录时发一张一次性票据，前端拿它去另一个域名换取 session cookie */
async function issueSsoTicket(request: Request, env: CommentEnv): Promise<Response> {
  const user = await currentUser(request, env.DB);
  if (!user) return jsonError("先登录", 401);
  const ticket = randomHex(16);
  const now = Date.now();
  await env.DB
    .prepare("INSERT INTO sso_tickets (ticket, user_id, expires_at, used, created_at) VALUES (?, ?, ?, 0, ?)")
    .bind(ticket, user.id, now + 120_000, new Date(now).toISOString())
    .run();
  return json({ ok: true, ticket });
}

/** 用票据在「当前这个域名」建 session 并跳回 next（只允许同站白名单域名） */
async function finishSso(request: Request, env: CommentEnv): Promise<Response> {
  const url = new URL(request.url);
  const ticket = url.searchParams.get("ticket") || "";
  const nextRaw = url.searchParams.get("next") || "";
  const site = new URL(siteOrigin(env, request));
  let dest = `${site.origin}/`;
  try {
    const u = new URL(nextRaw, site);
    if (u.protocol === "https:" && ssoHostAllowed(u.hostname)) dest = u.toString();
  } catch {
    /* 用默认首页 */
  }

  const row = ticket
    ? await env.DB
        .prepare("SELECT ticket, user_id, expires_at, used FROM sso_tickets WHERE ticket = ?")
        .bind(ticket)
        .first<{ ticket: string; user_id: number; expires_at: number; used: number }>()
    : null;

  if (!row || Number(row.used) !== 0 || Number(row.expires_at) < Date.now()) {
    return new Response(null, { status: 302, headers: { location: dest } });
  }
  await env.DB.prepare("UPDATE sso_tickets SET used = 1 WHERE ticket = ?").bind(ticket).run();
  const { token, maxAge } = await createSession(env.DB, Number(row.user_id), request);
  return redirectWithCookies(dest, sessionCookies(token, maxAge, request));
}

export async function onRequestGet(context: Ctx): Promise<Response> {
  const { request, env } = context;
  const url = new URL(request.url);
  const action = url.searchParams.get("action") || "";

  if (action === "google") return googleStart(request, env);
  if (action === "google-callback") return googleCallback(request, env);
  if (action === "github") return githubOAuthStart(request, env);
  if (action === "github-callback") return githubOAuthCallback(request, env);
  if (action === "sso-finish") return finishSso(request, env);

  const user = await currentUser(request, env.DB);
  return json({
    ok: true,
    user: user ? { ...user, owner: isOwnerName(env, user.name) } : null,
    account: user ? await accountInfo(env.DB, user.id) : null,
    providers: {
      github: true,
      githubOAuth: Boolean(env.GITHUB_CLIENT_SECRET),
      google: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
      mail: mailerReady(env),
      turnstile: turnstileEnabled(env),
      turnstileSiteKey: turnstileSiteKey(env),
    },
  });
}

export async function onRequestPost(context: Ctx): Promise<Response> {
  const { request, env } = context;
  const body = await readJson(request);
  if (!body) return jsonError("请求格式不对");

  const action = String(body.action || "");

  if (action === "logout") {
    // 同名 cookie 可能有多条（旧版 host-only + 新版带 Domain 的），全部作废
    for (const token of getCookies(request, COOKIE_NAME)) {
      if (token) await env.DB.prepare("DELETE FROM sessions WHERE token = ?").bind(token).run();
    }
    const res = json({ ok: true, user: null });
    // 清两条：host-only 残留 + 带 Domain 的
    for (const c of sessionCookies("", 0, request)) res.headers.append("set-cookie", c);
    return res;
  }

  if (action === "send-code") return sendCode(request, env, body);
  if (action === "verify") return verifyEmailCode(request, env, body);
  if (action === "login") return passwordLogin(request, env, body);
  if (action === "bind-email") return bindEmail(request, env, body);
  if (action === "set-password") return setPassword(request, env, body);
  if (action === "github-start") return githubStart(env);
  if (action === "github-poll") return githubPoll(request, env, body);
  if (action === "sso-ticket") return issueSsoTicket(request, env);

  return jsonError("未知操作");
}

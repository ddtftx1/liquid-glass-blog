/**
 * Cloudflare Turnstile —— 评论 / 登录注册前的人机验证
 * 服务端调 siteverify 校验前端拿到的 token（一次性、约 5 分钟有效）。
 * 没配 TURNSTILE_SECRET_KEY 时开关关闭：照旧放行（本地 dev、还没接入的时候）。
 */
import type { CommentEnv } from "./_utils";

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/** 给前端渲染 widget 用的公开 site key（不是秘密，可以写在 wrangler.toml 的 [vars] 里） */
export function turnstileSiteKey(env: CommentEnv): string {
  return (env.TURNSTILE_SITE_KEY || "").trim();
}

export function turnstileEnabled(env: CommentEnv): boolean {
  return Boolean((env.TURNSTILE_SECRET_KEY || "").trim());
}

export interface TurnstileResult {
  ok: boolean;
  error?: string;
}

export async function verifyTurnstile(
  request: Request,
  env: CommentEnv,
  token: unknown,
  expectedAction?: string,
): Promise<TurnstileResult> {
  const secret = (env.TURNSTILE_SECRET_KEY || "").trim();
  if (!secret) return { ok: true }; // 没配 secret：开关关闭，放行

  const response = String(token ?? "").trim();
  if (!response) return { ok: false, error: "先完成人机验证再继续" };

  const form = new URLSearchParams();
  form.set("secret", secret);
  form.set("response", response);
  const ip = request.headers.get("cf-connecting-ip") || "";
  if (ip) form.set("remoteip", ip);

  try {
    const res = await fetch(VERIFY_URL, { method: "POST", body: form, signal: AbortSignal.timeout(8000) });
    const data = (await res.json()) as { success?: boolean; action?: string; "error-codes"?: string[] };
    if (data.success !== true) {
      const codes = data["error-codes"] || [];
      if (codes.includes("timeout-or-duplicate")) return { ok: false, error: "人机验证过期了，再试一次" };
      return { ok: false, error: "人机验证没通过，再试一次" };
    }
    if (expectedAction && data.action && data.action !== expectedAction) {
      return { ok: false, error: "人机验证不匹配，再试一次" };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "人机验证暂时不可用，稍后再试" };
  }
}

/**
 * 发邮件：默认走 Cloudflare Email Sending（REST，账号里已绑定发信域名），
 * 配了 RESEND_API_KEY 的话也可以改用 Resend。
 *
 * 免费版 Cloudflare 只能发给「已验证的收件地址」；第一次给某个邮箱发信前，
 * 先把它加进 Email Routing 的 destination addresses（Cloudflare 会给它发验证邮件）。
 */
import type { CommentEnv } from "./_utils";

export interface MailResult {
  ok: boolean;
  /** Cloudflare 免费版：这个邮箱还没被验证过，已给它发了验证邮件 */
  pendingVerify?: boolean;
  message: string;
}

const CF_API = "https://api.cloudflare.com/client/v4";
const DEFAULT_FROM = "noreply@mydesktop2026.dpdns.org";

function cfToken(env: CommentEnv): string {
  return env.CF_EMAIL_TOKEN || env.CLOUDFLARE_API_TOKEN || "";
}

function mailFrom(env: CommentEnv): string {
  return env.MAIL_FROM || DEFAULT_FROM;
}

function hasMailer(env: CommentEnv): boolean {
  return Boolean(env.RESEND_API_KEY || (env.CF_ACCOUNT_ID && cfToken(env)));
}

function messageBody(code: string, siteUrl: string): { subject: string; text: string; html: string } {
  const subject = `拾遗笺 · 邮箱验证码 ${code}`;
  const text = `你的拾遗笺验证码是 ${code}，10 分钟内有效。\n如果不是你本人操作，忽略这封邮件就好。\n${siteUrl}`;
  const html = `<div style="font-family:Georgia,'Songti SC',serif;line-height:1.7;color:#211c15">
  <p style="font-size:20px;margin:0 0 12px">拾遗笺 · 邮箱验证</p>
  <p style="margin:0 0 8px">你的验证码是：</p>
  <p style="font-size:30px;letter-spacing:6px;font-weight:600;margin:0 0 14px">${code}</p>
  <p style="margin:0;color:#7a6f61;font-size:13px">10 分钟内有效。如果不是你本人操作，忽略这封邮件就好。</p>
  <p style="margin:14px 0 0;font-size:13px"><a href="${siteUrl}" style="color:#9a6b3f">${siteUrl}</a></p>
</div>`;
  return { subject, text, html };
}

async function listDestinations(env: CommentEnv): Promise<{ email: string; status: string }[]> {
  const accountId = env.CF_ACCOUNT_ID || "";
  const token = cfToken(env);
  const all = [];
  for (let page = 1; page <= 5; page++) {
    const res = await fetch(
      `${CF_API}/accounts/${accountId}/email/routing/addresses?per_page=50&page=${page}`,
      { headers: { authorization: `Bearer ${token}` } },
    );
    if (!res.ok) break;
    const data = (await res.json()) as {
      success?: boolean;
      result?: { email: string; status?: string; verified?: string | null }[];
      result_info?: { total_pages?: number };
    };
    if (!data.success) break;
    for (const row of data.result || []) {
      all.push({ email: row.email.toLowerCase(), status: row.status || (row.verified ? "verified" : "unverified") });
    }
    if (page >= (data.result_info?.total_pages || 1)) break;
  }
  return all;
}

async function addDestination(env: CommentEnv, email: string): Promise<void> {
  const accountId = env.CF_ACCOUNT_ID || "";
  await fetch(`${CF_API}/accounts/${accountId}/email/routing/addresses`, {
    method: "POST",
    headers: { authorization: `Bearer ${cfToken(env)}`, "content-type": "application/json" },
    body: JSON.stringify({ email }),
  });
}

async function sendWithCloudflare(env: CommentEnv, email: string, code: string): Promise<MailResult> {
  const accountId = env.CF_ACCOUNT_ID || "";
  const token = cfToken(env);
  const siteUrl = env.SITE_URL || "https://mydesktop2026.dpdns.org";

  try {
    const destinations = await listDestinations(env);
    const found = destinations.find((d) => d.email === email.toLowerCase());
    if (!found) {
      await addDestination(env, email);
      return {
        ok: true,
        pendingVerify: true,
        message: "Cloudflare 会先给这个邮箱发一封验证邮件，点一下里面的链接，再回来点「发送验证码」。",
      };
    }
    if (found.status !== "verified") {
      return {
        ok: true,
        pendingVerify: true,
        message: "验证邮件已经发过啦，去邮箱点一下链接，再回来点「发送验证码」。",
      };
    }
  } catch {
    /* 查目的地失败就继续尝试直接发送 */
  }

  const body = messageBody(code, siteUrl);
  try {
    const res = await fetch(`${CF_API}/accounts/${accountId}/email/sending/send`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ to: email, from: mailFrom(env), ...body }),
    });
    const data = (await res.json()) as {
      success?: boolean;
      errors?: { code?: number; message?: string }[];
    };
    if (data.success) return { ok: true, message: "验证码已发到邮箱。" };
    const first = data.errors?.[0];
    if (first?.code === 10208) {
      return {
        ok: true,
        pendingVerify: true,
        message: "Cloudflare 免费版需要先验证收件地址：去邮箱点一下 Cloudflare 的验证链接，再回来重发。",
      };
    }
    return { ok: false, message: `邮件发送失败：${first?.message || res.status}` };
  } catch {
    return { ok: false, message: "邮件发送失败，稍后再试" };
  }
}

async function sendWithResend(env: CommentEnv, email: string, code: string): Promise<MailResult> {
  const siteUrl = env.SITE_URL || "https://mydesktop2026.dpdns.org";
  const body = messageBody(code, siteUrl);
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({
        from: env.RESEND_FROM || mailFrom(env),
        to: [email],
        ...body,
      }),
    });
    if (res.ok) return { ok: true, message: "验证码已发到邮箱。" };
    return { ok: false, message: `邮件发送失败（${res.status}）` };
  } catch {
    return { ok: false, message: "邮件发送失败，稍后再试" };
  }
}

export async function sendVerificationCode(
  env: CommentEnv,
  email: string,
  code: string,
): Promise<MailResult> {
  if (env.RESEND_API_KEY) return sendWithResend(env, email, code);
  if (env.CF_ACCOUNT_ID && cfToken(env)) return sendWithCloudflare(env, email, code);
  return { ok: false, message: "邮件服务还没配置（需要在 Cloudflare 项目里配发信 token）" };
}

export function mailerReady(env: CommentEnv): boolean {
  return hasMailer(env);
}

/**
 * /api/users —— 后台「账号管理」（仅管理员）
 * GET                 → { ok, users: [{ id, name, email, role, provider, createdAt, comments }] }
 * POST { id, role }   → 改角色（admin | reader）
 * DELETE ?id=xxx      → 删除账号（连同会话；评论软删）
 *
 * 博主本人（ADMIN_EMAIL / ADMIN_NAME / ADMIN_GITHUB 认出来的那个）不能被降级或删除。
 */
import { currentUser, json, jsonError, readJson, type CommentEnv } from "./_utils";

interface Ctx {
  request: Request;
  env: CommentEnv;
}

interface UserRow {
  id: number;
  name: string;
  email: string | null;
  role: string;
  provider: string;
  provider_id: string | null;
  created_at: string;
  comments: number;
}

async function requireAdmin(request: Request, env: CommentEnv): Promise<Response | null> {
  const user = await currentUser(request, env.DB);
  if (!user) return jsonError("先登录", 401);
  if (user.role !== "admin") return jsonError("只有博主能用后台", 403);
  return null;
}

function isOwner(row: { name?: string; email?: string | null; provider?: string; provider_id?: string | null }, env: CommentEnv): boolean {
  const email = (env.ADMIN_EMAIL || "").trim().toLowerCase();
  const name = (env.ADMIN_NAME || "").trim().toLowerCase();
  const github = (env.ADMIN_GITHUB || "").trim().toLowerCase();
  if (email && (row.email || "").toLowerCase() === email) return true;
  if (name && (row.name || "").toLowerCase() === name) return true;
  if (github && row.provider === "github" && (row.provider_id || "").toLowerCase() === github) return true;
  return false;
}

export async function onRequestGet(context: Ctx): Promise<Response> {
  const { request, env } = context;
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  const result = await env.DB
    .prepare(
      `SELECT u.id, u.name, u.email, u.role, u.provider, u.provider_id, u.created_at,
              (SELECT COUNT(*) FROM comments c WHERE c.user_id = u.id AND c.deleted = 0) AS comments
         FROM users u
        ORDER BY u.id ASC`,
    )
    .all<UserRow>();

  const users = (result.results || []).map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email || "",
    role: u.role,
    provider: u.provider,
    createdAt: u.created_at,
    comments: Number(u.comments || 0),
    owner: isOwner(u, env),
  }));
  return json({ ok: true, users });
}

export async function onRequestPost(context: Ctx): Promise<Response> {
  const { request, env } = context;
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  const body = await readJson(request);
  if (!body) return jsonError("请求格式不对");
  const id = Number(body.id);
  const role = String(body.role ?? "").trim();
  if (!Number.isInteger(id) || id <= 0) return jsonError("id 不对");
  if (role !== "admin" && role !== "reader") return jsonError("角色只能是 admin 或 reader");

  const row = await env.DB
    .prepare("SELECT id, name, email, role, provider, provider_id FROM users WHERE id = ?")
    .bind(id)
    .first<{ id: number; name: string; email: string | null; role: string; provider: string; provider_id: string | null }>();
  if (!row) return jsonError("没找到这个账号", 404);

  const me = await currentUser(request, env.DB);
  if (me && me.id === row.id && role !== row.role) return jsonError("不能改自己的角色，免得把自己锁在外面");
  if (row.role === "admin" && role === "reader" && isOwner(row, env)) {
    return jsonError("博主的账号不能降级");
  }

  await env.DB.prepare("UPDATE users SET role = ? WHERE id = ?").bind(role, id).run();
  return json({ ok: true, id, role });
}

export async function onRequestDelete(context: Ctx): Promise<Response> {
  const { request, env } = context;
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  const id = Number(new URL(request.url).searchParams.get("id") || "");
  if (!Number.isInteger(id) || id <= 0) return jsonError("id 不对");

  const row = await env.DB
    .prepare("SELECT id, name, email, role, provider, provider_id FROM users WHERE id = ?")
    .bind(id)
    .first<{ id: number; name: string; email: string | null; role: string; provider: string; provider_id: string | null }>();
  if (!row) return jsonError("没找到这个账号", 404);

  const me = await currentUser(request, env.DB);
  if (me && me.id === row.id) return jsonError("不能删自己");
  if (isOwner(row, env)) return jsonError("博主的账号不能删");

  await env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(id).run();
  await env.DB.prepare("UPDATE comments SET deleted = 1 WHERE user_id = ?").bind(id).run();
  await env.DB.prepare("DELETE FROM users WHERE id = ?").bind(id).run();
  return json({ ok: true, id });
}

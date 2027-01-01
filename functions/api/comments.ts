/**
 * /api/comments —— 文章评论（登录后发言，带一层回复；管理员可删）
 * GET    ?slug=xxx          → { ok, comments: [...] }
 * POST   { slug, content, parentId? } → { ok, comment }
 * DELETE ?id=123            → { ok }
 */
import { currentUser, isOwnerName, json, jsonError, readJson, type CommentEnv } from "./_utils";
import { verifyTurnstile } from "./_turnstile";

interface Ctx {
  request: Request;
  env: CommentEnv;
}

interface CommentRow {
  id: number;
  slug: string;
  parent_id: number | null;
  content: string;
  created_at: string;
  author: string;
  role: string;
  avatar: string;
  user_id: number;
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_CHARS = 1000;
const MIN_CHARS = 2;

function serialize(row: CommentRow, env: CommentEnv) {
  return {
    id: Number(row.id),
    parentId: row.parent_id === null ? null : Number(row.parent_id),
    author: row.author,
    role: row.role,
    avatar: row.avatar || "",
    owner: isOwnerName(env, row.author),
    content: row.content,
    createdAt: row.created_at,
  };
}

export async function onRequestGet(context: Ctx): Promise<Response> {
  const url = new URL(context.request.url);
  const slug = (url.searchParams.get("slug") || "").trim();
  if (!SLUG_RE.test(slug)) return jsonError("缺少文章 slug");

  const result = await context.env.DB.prepare(
    `SELECT c.id, c.slug, c.parent_id, c.content, c.created_at, c.user_id,
            u.name AS author, u.role AS role, u.avatar AS avatar
       FROM comments c JOIN users u ON u.id = c.user_id
      WHERE c.slug = ? AND c.deleted = 0
      ORDER BY c.id ASC
      LIMIT 500`,
  )
    .bind(slug)
    .all<CommentRow>();

  return json({ ok: true, comments: (result.results || []).map((row) => serialize(row, context.env)) });
}

export async function onRequestPost(context: Ctx): Promise<Response> {
  const { request, env } = context;
  const user = await currentUser(request, env.DB);
  if (!user) return jsonError("先登录再评论", 401);

  const body = await readJson(request);
  if (!body) return jsonError("请求格式不对");

  const slug = String(body.slug || "").trim();
  const content = String(body.content ?? "").replace(/\r\n/g, "\n").trim();
  if (!SLUG_RE.test(slug)) return jsonError("文章不对");
  if (content.length < MIN_CHARS) return jsonError("至少写 2 个字");
  if (content.length > MAX_CHARS) return jsonError(`最多 ${MAX_CHARS} 个字`);

  // 人机验证：配了 TURNSTILE_SECRET_KEY 才要求（管理员也一视同仁，不给自己留后门）
  const turnstile = await verifyTurnstile(request, env, body.turnstileToken, "comment");
  if (!turnstile.ok) return jsonError(turnstile.error || "人机验证没通过", 403);

  let parentId: number | null = null;
  const rawParent = Number(body.parentId);
  if (Number.isInteger(rawParent) && rawParent > 0) {
    const parent = await env.DB.prepare(
      "SELECT id FROM comments WHERE id = ? AND slug = ? AND deleted = 0",
    )
      .bind(rawParent, slug)
      .first<{ id: number }>();
    if (parent) parentId = Number(parent.id);
  }

  // 10 秒内同一个人只能发一条，防手滑连点
  const last = await env.DB.prepare(
    "SELECT created_at FROM comments WHERE user_id = ? ORDER BY id DESC LIMIT 1",
  )
    .bind(user.id)
    .first<{ created_at: string }>();
  if (last && Date.now() - new Date(last.created_at).getTime() < 10_000) {
    return jsonError("发得太快了，等几秒再发", 429);
  }

  const createdAt = new Date().toISOString();
  const result = await env.DB.prepare(
    "INSERT INTO comments (slug, user_id, parent_id, content, created_at) VALUES (?, ?, ?, ?, ?)",
  )
    .bind(slug, user.id, parentId, content, createdAt)
    .run();

  const id = Number(result.meta?.last_row_id || 0);
  return json({
    ok: true,
    comment: {
      id,
      parentId,
      author: user.name,
      role: user.role,
      owner: isOwnerName(env, user.name),
      content,
      createdAt,
    },
  });
}

export async function onRequestDelete(context: Ctx): Promise<Response> {
  const { request, env } = context;
  const user = await currentUser(request, env.DB);
  if (!user) return jsonError("先登录", 401);

  const url = new URL(request.url);
  const id = Number(url.searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) return jsonError("评论不对");

  const row = await env.DB.prepare("SELECT id, user_id FROM comments WHERE id = ? AND deleted = 0")
    .bind(id)
    .first<{ id: number; user_id: number }>();
  if (!row) return jsonError("这条评论已经不在了", 404);

  const canDelete = user.role === "admin" || Number(row.user_id) === user.id;
  if (!canDelete) return jsonError("只能删自己的评论", 403);

  await env.DB.prepare("UPDATE comments SET deleted = 1 WHERE id = ?").bind(id).run();
  return json({ ok: true });
}

/**
 * /api/talks —— 后台说说（D1；/admin 里写，和 content/talks.json 的构建期说说合并展示）
 * GET                → { ok, talks: [...] }
 * POST { id?, text, tags?, author?, date? } → 新建 / 更新（仅管理员）
 * DELETE ?id=123     → 删除（仅管理员）
 */
import { currentUser, json, jsonError, readJson, type CommentEnv } from "./_utils";

interface Ctx {
  request: Request;
  env: CommentEnv;
}

interface TalkRow {
  id: number;
  text: string;
  tags: string;
  author: string;
  date: string;
  created_at: string;
  updated_at: string;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}( \d{2}:\d{2})?$/;
const MAX_CHARS = 1000;
const MAX_TAGS = 6;

function parseTags(raw: string): string[] {
  try {
    const data = JSON.parse(raw || "[]") as unknown;
    if (Array.isArray(data)) return data.map((t) => String(t).trim()).filter(Boolean);
  } catch {
    /* 老数据格式不对就当空 */
  }
  return [];
}

function normalizeTags(raw: unknown): string[] {
  const list = Array.isArray(raw) ? raw : String(raw ?? "").split(/[,，、\s]+/);
  const out: string[] = [];
  for (const item of list) {
    const tag = String(item).trim().replace(/^#/, "");
    if (tag && !out.includes(tag)) out.push(tag.slice(0, 20));
    if (out.length >= MAX_TAGS) break;
  }
  return out;
}

function serialize(row: TalkRow) {
  return {
    id: Number(row.id),
    text: row.text,
    tags: parseTags(row.tags),
    author: row.author,
    date: row.date,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** 服务器兜底时间：东八区 "YYYY-MM-DD HH:MM"（客户端正常会自己带） */
function nowLocal(): string {
  return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 16).replace("T", " ");
}

async function requireAdmin(request: Request, env: CommentEnv): Promise<Response | null> {
  const user = await currentUser(request, env.DB);
  if (!user) return jsonError("先登录", 401);
  if (user.role !== "admin") return jsonError("只有博主能用后台", 403);
  return null;
}

export async function onRequestGet(context: Ctx): Promise<Response> {
  const result = await context.env.DB
    .prepare("SELECT * FROM talks ORDER BY date DESC, id DESC LIMIT 500")
    .all<TalkRow>();
  return json({ ok: true, talks: (result.results || []).map(serialize) });
}

export async function onRequestPost(context: Ctx): Promise<Response> {
  const { request, env } = context;
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  const body = await readJson(request);
  if (!body) return jsonError("请求格式不对");

  const text = String(body.text ?? "").replace(/\r\n/g, "\n").trim();
  if (!text) return jsonError("说点什么再发");
  if (text.length > MAX_CHARS) return jsonError(`最多 ${MAX_CHARS} 个字`);

  const date = String(body.date ?? "").trim() || nowLocal();
  if (!DATE_RE.test(date)) return jsonError("时间要写成 YYYY-MM-DD HH:MM");

  const tags = normalizeTags(body.tags);
  const author = String(body.author ?? "").trim().slice(0, 16);
  const now = new Date().toISOString();
  const db = env.DB;

  const id = Number(body.id);
  let savedId = 0;
  if (Number.isInteger(id) && id > 0) {
    const existing = await db.prepare("SELECT id FROM talks WHERE id = ?").bind(id).first<{ id: number }>();
    if (!existing) return jsonError("要改的那条说说找不到了", 404);
    await db
      .prepare("UPDATE talks SET text = ?, tags = ?, author = ?, date = ?, updated_at = ? WHERE id = ?")
      .bind(text, JSON.stringify(tags), author, date, now, id)
      .run();
    savedId = id;
  } else {
    const result = await db
      .prepare("INSERT INTO talks (text, tags, author, date, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(text, JSON.stringify(tags), author, date, now, now)
      .run();
    savedId = Number(result.meta?.last_row_id || 0);
  }

  const row = await db.prepare("SELECT * FROM talks WHERE id = ?").bind(savedId).first<TalkRow>();
  return json({ ok: true, talk: row ? serialize(row) : null });
}

export async function onRequestDelete(context: Ctx): Promise<Response> {
  const { request, env } = context;
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) return jsonError("id 不对");
  await env.DB.prepare("DELETE FROM talks WHERE id = ?").bind(id).run();
  return json({ ok: true });
}

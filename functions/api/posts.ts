/**
 * /api/posts —— 后台文章（D1；管理员在 /admin.html 里写）
 * GET    ?slug=xxx          → { ok, post }（草稿只给管理员看）
 * GET    ?all=1             → { ok, posts }（管理员带草稿；其他人只回已发布）
 * POST   { oldSlug?, slug?, title, date, summary?, tags?, content, cover?, draft? } → 新建 / 更新（仅管理员）
 * DELETE ?slug=xxx          → 删除（仅管理员）
 */
import { currentUser, json, jsonError, readJson, type CommentEnv } from "./_utils";

interface Ctx {
  request: Request;
  env: CommentEnv;
}

interface PostRow {
  slug: string;
  title: string;
  date: string;
  summary: string;
  tags: string;
  content: string;
  cover: string;
  author: string;
  draft: number;
  created_at: string;
  updated_at: string;
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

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
    if (out.length >= 10) break;
  }
  return out;
}

function serialize(row: PostRow) {
  return {
    slug: row.slug,
    title: row.title,
    date: row.date,
    summary: row.summary,
    tags: parseTags(row.tags),
    content: row.content,
    cover: row.cover,
    author: row.author || "",
    draft: Boolean(row.draft),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
}

function deriveSummary(content: string): string {
  const plain = content
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[#>*_`~\-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return `${plain.slice(0, 80)}${plain.length > 80 ? "…" : ""}`;
}

async function requireAdmin(request: Request, env: CommentEnv): Promise<Response | null> {
  const user = await currentUser(request, env.DB);
  if (!user) return jsonError("先登录", 401);
  if (user.role !== "admin") return jsonError("只有博主能用后台", 403);
  return null;
}

export async function onRequestGet(context: Ctx): Promise<Response> {
  const { request, env } = context;
  const url = new URL(request.url);
  const db = env.DB;
  const user = await currentUser(request, db);
  const isAdmin = user?.role === "admin";

  const slug = (url.searchParams.get("slug") || "").trim();
  if (slug) {
    if (!SLUG_RE.test(slug)) return jsonError("slug 格式不对");
    const row = await db.prepare("SELECT * FROM posts WHERE slug = ?").bind(slug).first<PostRow>();
    if (!row || (row.draft && !isAdmin)) return jsonError("没找到这篇文章", 404);
    return json({ ok: true, post: serialize(row) });
  }

  const wantAll = url.searchParams.get("all") === "1" && isAdmin;
  const result = await db
    .prepare(
      wantAll
        ? "SELECT * FROM posts ORDER BY date DESC, updated_at DESC LIMIT 500"
        : "SELECT * FROM posts WHERE draft = 0 ORDER BY date DESC, updated_at DESC LIMIT 500",
    )
    .all<PostRow>();
  return json({ ok: true, posts: (result.results || []).map(serialize) });
}

export async function onRequestPost(context: Ctx): Promise<Response> {
  const { request, env } = context;
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  const body = await readJson(request);
  if (!body) return jsonError("请求格式不对");

  const title = String(body.title ?? "").trim();
  if (!title) return jsonError("标题不能为空");
  if (title.length > 120) return jsonError("标题太长了（最多 120 字）");

  const date = String(body.date ?? "").trim() || new Date().toISOString().slice(0, 10);
  if (!DATE_RE.test(date)) return jsonError("日期要写成 YYYY-MM-DD");

  const content = String(body.content ?? "");
  if (!content.trim()) return jsonError("正文不能为空");

  let slug = String(body.slug ?? "").trim().toLowerCase();
  if (!slug) slug = slugify(title) || `post-${Date.now().toString(36)}`;
  if (!SLUG_RE.test(slug)) return jsonError("slug 只能是小写字母、数字和连字符");
  if (slug.length > 80) return jsonError("slug 太长了");

  const oldSlug = String(body.oldSlug ?? "").trim().toLowerCase();
  const summary = String(body.summary ?? "").trim().slice(0, 300) || deriveSummary(content);
  const tags = normalizeTags(body.tags);
  const cover = String(body.cover ?? "").trim().slice(0, 500);
  const author = String(body.author ?? "").trim().slice(0, 16);
  const draft = body.draft ? 1 : 0;
  const now = new Date().toISOString();
  const db = env.DB;

  const existing = await db.prepare("SELECT slug FROM posts WHERE slug = ?").bind(slug).first<{ slug: string }>();

  if (oldSlug && oldSlug !== slug) {
    const old = await db.prepare("SELECT slug FROM posts WHERE slug = ?").bind(oldSlug).first<{ slug: string }>();
    if (!old) return jsonError("要改的那篇文章找不到了", 404);
    if (existing) return jsonError("新 slug 已有文章在用", 409);
    await db
      .prepare(
        "UPDATE posts SET slug = ?, title = ?, date = ?, summary = ?, tags = ?, content = ?, cover = ?, author = ?, draft = ?, updated_at = ? WHERE slug = ?",
      )
      .bind(slug, title, date, summary, JSON.stringify(tags), content, cover, author, draft, now, oldSlug)
      .run();
  } else if (existing) {
    await db
      .prepare(
        "UPDATE posts SET title = ?, date = ?, summary = ?, tags = ?, content = ?, cover = ?, author = ?, draft = ?, updated_at = ? WHERE slug = ?",
      )
      .bind(title, date, summary, JSON.stringify(tags), content, cover, author, draft, now, slug)
      .run();
  } else {
    await db
      .prepare(
        "INSERT INTO posts (slug, title, date, summary, tags, content, cover, author, draft, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      )
      .bind(slug, title, date, summary, JSON.stringify(tags), content, cover, author, draft, now, now)
      .run();
  }

  const row = await db.prepare("SELECT * FROM posts WHERE slug = ?").bind(slug).first<PostRow>();
  return json({ ok: true, post: row ? serialize(row) : null });
}

export async function onRequestDelete(context: Ctx): Promise<Response> {
  const { request, env } = context;
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  const url = new URL(request.url);
  const slug = (url.searchParams.get("slug") || "").trim();
  if (!SLUG_RE.test(slug)) return jsonError("缺少文章 slug");
  await env.DB.prepare("DELETE FROM posts WHERE slug = ?").bind(slug).run();
  return json({ ok: true });
}

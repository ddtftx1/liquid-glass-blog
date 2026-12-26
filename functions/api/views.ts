/**
 * /api/views —— 文章阅读量（D1）
 * GET  ?slug=xxx → { ok, count }
 * POST { slug }  → 今天第一次看 +1，返回 { ok, count }
 */
import { json, jsonError, readJson, type CommentEnv } from "./_utils";

interface Ctx {
  request: Request;
  env: CommentEnv;
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

async function readCount(db: D1Database, slug: string): Promise<number> {
  const row = await db
    .prepare("SELECT count FROM views WHERE slug = ?")
    .bind(slug)
    .first<{ count: number }>();
  return Number(row?.count || 0);
}

export async function onRequestGet(context: Ctx): Promise<Response> {
  const url = new URL(context.request.url);
  const slug = (url.searchParams.get("slug") || "").trim();
  if (!SLUG_RE.test(slug)) return jsonError("缺少文章 slug");
  return json({ ok: true, count: await readCount(context.env.DB, slug) });
}

export async function onRequestPost(context: Ctx): Promise<Response> {
  const body = await readJson(context.request);
  const slug = String(body?.slug || "").trim();
  if (!SLUG_RE.test(slug)) return jsonError("缺少文章 slug");

  const now = new Date().toISOString();
  await context.env.DB.prepare(
    `INSERT INTO views (slug, count, updated_at) VALUES (?, 1, ?)
     ON CONFLICT(slug) DO UPDATE SET count = count + 1, updated_at = excluded.updated_at`,
  )
    .bind(slug, now)
    .run();

  return json({ ok: true, count: await readCount(context.env.DB, slug) });
}

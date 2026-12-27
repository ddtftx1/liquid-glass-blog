/**
 * /api/media —— 后台文章封面图（存 D1 `media` 表，base64）
 * POST   { name?, type, data } → { ok, url, id, size }（仅管理员；data 可为 base64 或 data URL）
 * GET    ?id=xxx               → 图片字节（长缓存）
 * DELETE ?id=xxx               → 删除（仅管理员）
 *
 * D1 单行上限 2MB，所以这里把图片限制在 1.4MB 以内；后台编辑器会把封面压到 1200×630 的 JPEG 再传。
 */
import { currentUser, json, jsonError, randomHex, readJson, type CommentEnv } from "./_utils";

interface Ctx {
  request: Request;
  env: CommentEnv;
}

interface MediaRow {
  id: string;
  name: string;
  mime: string;
  size: number;
  data: string;
  created_at: string;
}

const MIME_OK = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif", "image/svg+xml"]);
const MAX_BYTES = 1_400_000;
const MAX_BASE64_CHARS = 1_900_000;
const ID_RE = /^[a-f0-9]{16}$/;

async function requireAdmin(request: Request, env: CommentEnv): Promise<Response | null> {
  const user = await currentUser(request, env.DB);
  if (!user) return jsonError("先登录", 401);
  if (user.role !== "admin") return jsonError("只有博主能用后台", 403);
  return null;
}

function base64Bytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

export async function onRequestGet(context: Ctx): Promise<Response> {
  const { request, env } = context;
  const url = new URL(request.url);
  const id = url.searchParams.get("id") || "";
  if (!ID_RE.test(id)) return new Response("not found", { status: 404 });

  const row = await env.DB
    .prepare("SELECT id, mime, size, data FROM media WHERE id = ?")
    .bind(id)
    .first<Pick<MediaRow, "id" | "mime" | "size" | "data">>();
  if (!row) return new Response("not found", { status: 404 });

  const etag = `"m-${row.id}"`;
  const headers = new Headers({
    "content-type": row.mime,
    "cache-control": "public, max-age=31536000, immutable",
    etag,
  });
  // SVG 是原样存的：加一条 CSP，直接把 /api/media?id=… 打开时里面就算带了脚本也不会跑（<img> 里本来就不跑）
  if (row.mime === "image/svg+xml") {
    headers.set("content-security-policy", "default-src 'none'; style-src 'unsafe-inline'; img-src data:");
  }
  if (request.headers.get("if-none-match") === etag) {
    return new Response(null, { status: 304, headers });
  }
  headers.set("content-length", String(row.size));
  const bytes = base64Bytes(row.data);
  return new Response(bytes.buffer as ArrayBuffer, { status: 200, headers });
}

export async function onRequestPost(context: Ctx): Promise<Response> {
  const { request, env } = context;
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  const body = await readJson(request);
  if (!body) return jsonError("请求格式不对");

  const name = String(body.name ?? "").trim().slice(0, 120);
  let mime = String(body.type ?? "").trim().toLowerCase();
  let raw = String(body.data ?? "").trim();

  // 允许直接传 data URL
  const m = /^data:([^;,]+)?;base64,/i.exec(raw);
  if (m) {
    if (m[1]) mime = m[1].toLowerCase();
    raw = raw.slice(m[0].length);
  }
  if (!MIME_OK.has(mime)) return jsonError("只收 JPG / PNG / WebP / GIF / AVIF / SVG 图片");
  raw = raw.replace(/\s+/g, "");
  if (!raw || !/^[A-Za-z0-9+/]+={0,2}$/.test(raw)) return jsonError("图片数据不对");
  if (raw.length > MAX_BASE64_CHARS) return jsonError("图片太大了，压缩到 1.4MB 以内再传");

  let size: number;
  try {
    size = atob(raw).length;
  } catch {
    return jsonError("图片数据不对");
  }
  if (size <= 0) return jsonError("图片是空的");
  if (size > MAX_BYTES) return jsonError("图片太大了，压缩到 1.4MB 以内再传");

  const id = randomHex(8);
  const now = new Date().toISOString();
  await env.DB
    .prepare("INSERT INTO media (id, name, mime, size, data, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(id, name, mime, size, raw, now)
    .run();

  return json({ ok: true, id, url: `/api/media?id=${id}`, size, mime });
}

export async function onRequestDelete(context: Ctx): Promise<Response> {
  const { request, env } = context;
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  const id = new URL(request.url).searchParams.get("id") || "";
  if (!ID_RE.test(id)) return jsonError("id 不对");
  await env.DB.prepare("DELETE FROM media WHERE id = ?").bind(id).run();
  return json({ ok: true });
}

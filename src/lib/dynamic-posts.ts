import { marked } from "marked";
import { posts as staticPosts, type Post } from "./posts";

export interface RemotePostMeta {
  slug: string;
  title: string;
  date: string;
  summary: string;
  tags: string[];
  cover: string;
  author?: string;
  draft?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface RemotePost extends RemotePostMeta {
  content: string;
}

async function api(path: string): Promise<Record<string, unknown>> {
  const res = await fetch(path, { credentials: "same-origin", headers: { accept: "application/json" } });
  let data: Record<string, unknown> = {};
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    /* 非 JSON */
  }
  if (!res.ok || data.ok !== true) {
    const message = typeof data.error === "string" ? data.error : "加载失败";
    throw new Error(message);
  }
  return data;
}

/** 和构建期一样：GFM、外链自动加 target/rel */
export function renderMarkdown(md: string): string {
  return String(marked.parse(md, { gfm: true, breaks: false })).replace(
    /<a href="(https?:\/\/[^"]+)"/g,
    '<a href="$1" target="_blank" rel="noopener noreferrer"',
  );
}

function plainOf(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z]+;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function countWords(plain: string): number {
  const han = (plain.match(/[\u3400-\u9fff]/g) || []).length;
  const latin = (plain.replace(/[\u3400-\u9fff]/g, " ").match(/[A-Za-z0-9]+/g) || []).length;
  return han + latin;
}

function escapeXml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** 后台文章没填封面时，现场生成一张同款 SVG 封面（data URL） */
function coverDataUrl(meta: { title: string; date: string; tags: string[] }): string {
  const title = meta.title.slice(0, 16);
  const lines = title.length > 8 ? [title.slice(0, 8), title.slice(8)] : [title];
  const size = lines.length === 1 ? 104 : 90;
  const startY = lines.length === 1 ? 300 : 255;
  const serif = `font-family="'Noto Serif SC','Source Han Serif SC','Songti SC','SimSun',serif"`;
  const sans = `font-family="'Noto Sans SC','PingFang SC','Microsoft YaHei',sans-serif"`;
  const mono = `font-family="'JetBrains Mono','SFMono-Regular',Consolas,monospace"`;
  const titleSvg = lines
    .map(
      (line, i) =>
        `<text x="76" y="${startY + i * Math.round(size * 1.22)}" ${serif} font-size="${size}" font-weight="600" fill="#211C15" letter-spacing="2">${escapeXml(line)}</text>`,
    )
    .join("");
  const tags = meta.tags.length ? meta.tags.map((t) => `#${t}`).join("  ") : "#拾遗笺";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630">
  <rect width="1200" height="630" fill="#F2EBDD"/>
  <rect x="40" y="40" width="1120" height="550" fill="none" stroke="#C9BFAE" stroke-width="1.5"/>
  <text x="76" y="88" ${sans} font-size="18" letter-spacing="6" fill="#8A7F6D">拾遗笺 · 文章</text>
  <text x="1124" y="88" text-anchor="end" ${mono} font-size="17" letter-spacing="3" fill="#8A7F6D">${escapeXml(meta.date.replaceAll("-", " / "))}</text>
  <line x1="76" y1="108" x2="1124" y2="108" stroke="#C9BFAE" stroke-width="1"/>
  ${titleSvg}
  <text x="76" y="512" ${sans} font-size="19" letter-spacing="2" fill="#8A7F6D">文 / ddtftx1</text>
  <text x="76" y="550" ${mono} font-size="15" letter-spacing="2" fill="#9A6B3F">${escapeXml(tags)}</text>
  <g transform="translate(1032 428)">
    <rect width="66" height="66" rx="6" fill="none" stroke="#9A6B3F" stroke-width="2.5"/>
    <text x="33" y="24" text-anchor="middle" ${serif} font-size="17" fill="#9A6B3F">拾</text>
    <text x="33" y="42" text-anchor="middle" ${serif} font-size="17" fill="#9A6B3F">遗</text>
    <text x="33" y="60" text-anchor="middle" ${serif} font-size="17" fill="#9A6B3F">笺</text>
  </g>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function toPost(remote: RemotePost): Post {
  const html = renderMarkdown(remote.content || "");
  const plain = plainOf(html);
  const words = countWords(plain);
  const tags = Array.isArray(remote.tags) ? remote.tags : [];
  return {
    slug: remote.slug,
    title: remote.title,
    date: remote.date,
    updated: remote.updatedAt ? remote.updatedAt.slice(0, 10) : undefined,
    summary: remote.summary || `${plain.slice(0, 80)}${plain.length > 80 ? "…" : ""}`,
    tags,
    html,
    plain: plain.slice(0, 5000),
    readingMinutes: Math.max(1, Math.round(words / 320)),
    words,
    cover: remote.cover || coverDataUrl({ title: remote.title, date: remote.date, tags }),
    coverAlt: `${remote.title} · 封面`,
    author: remote.author || "",
  };
}

/** 后台（D1）里已发布的文章 */
export async function fetchRemotePosts(): Promise<Post[]> {
  try {
    const data = await api("/api/posts");
    const list = Array.isArray(data.posts) ? (data.posts as RemotePost[]) : [];
    return list.map(toPost);
  } catch {
    return [];
  }
}

export async function fetchRemotePost(slug: string): Promise<Post | null> {
  try {
    const data = await api(`/api/posts?slug=${encodeURIComponent(slug)}`);
    const post = data.post as RemotePost | undefined;
    return post ? toPost(post) : null;
  } catch {
    return null;
  }
}

/** 构建期文章 + 后台文章，合并去重、按日期倒序 */
export async function getAllPosts(): Promise<Post[]> {
  const remote = await fetchRemotePosts();
  const remoteSlugs = new Set(remote.map((p) => p.slug));
  const merged = [...remote, ...staticPosts.filter((p) => !remoteSlugs.has(p.slug))];
  return merged.sort((a, b) => b.date.localeCompare(a.date));
}

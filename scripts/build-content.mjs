// 构建期把 content/posts/*.md 渲染成 src/generated/posts.json
// 运行：npm run content（dev/build 会自动先跑）

import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { marked } from "marked";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const postsDir = path.join(root, "content", "posts");
const outDir = path.join(root, "src", "generated");
const outFile = path.join(outDir, "posts.json");
const publicDir = path.join(root, "public");

// 本地 .env 里的 SITE_URL 也能读到（没有 .env 就忽略；已存在的环境变量优先）
try {
  process.loadEnvFile(path.join(root, ".env"));
} catch {
  /* 没有 .env 文件 */
}

// 站点地址：RSS / sitemap 里的绝对链接要用。部署时在 Vercel 环境变量里配 SITE_URL。
const siteUrl = (process.env.SITE_URL || "https://mydesktop2026.dpdns.org").replace(/\/+$/, "");

const XML_ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" };

function escapeXml(value) {
  return String(value).replace(/[&<>"']/g, (ch) => XML_ESCAPES[ch]);
}

/** YYYY-MM-DD → RFC 822 的 pubDate（按 UTC 零点，避免时区漂一节） */
function rfc822(date) {
  return new Date(`${date}T00:00:00Z`).toUTCString();
}

function postLink(slug) {
  return `${siteUrl}/post.html?slug=${encodeURIComponent(slug)}`;
}

/** RSS 2.0：只输出摘要，不输出全文（全文在站内看） */
async function writeFeed(posts) {
  const items = posts
    .map(
      (p) => `    <item>
      <title>${escapeXml(p.title)}</title>
      <link>${escapeXml(postLink(p.slug))}</link>
      <guid isPermaLink="true">${escapeXml(postLink(p.slug))}</guid>
      <pubDate>${rfc822(p.date)}</pubDate>
      <description>${escapeXml(p.summary)}</description>
    </item>`,
    )
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>拾笺</title>
    <link>${escapeXml(siteUrl)}/</link>
    <description>一个人的书房：读书、排版、慢下来。</description>
    <language>zh-CN</language>
    <atom:link href="${escapeXml(siteUrl)}/feed.xml" rel="self" type="application/rss+xml"/>
    <lastBuildDate>${rfc822(posts[0]?.date ?? new Date().toISOString().slice(0, 10))}</lastBuildDate>
${items}
  </channel>
</rss>
`;
  await writeFile(path.join(publicDir, "feed.xml"), xml, "utf8");
}

/** sitemap.xml + robots.txt：都给搜索引擎看的，站内链接和图一样用 .html 路径 */
async function writeSitemap(posts) {
  const urls = [
    { loc: `${siteUrl}/`, lastmod: posts[0]?.date },
    ...posts.map((p) => ({ loc: postLink(p.slug), lastmod: p.date })),
    { loc: `${siteUrl}/about.html` },
    { loc: `${siteUrl}/archive.html` },
    { loc: `${siteUrl}/tags.html` },
    { loc: `${siteUrl}/talks.html` },
    { loc: `${siteUrl}/friends.html` },
  ];

  const body = urls
    .map((u) =>
      u.lastmod
        ? `  <url>\n    <loc>${escapeXml(u.loc)}</loc>\n    <lastmod>${u.lastmod}</lastmod>\n  </url>`
        : `  <url>\n    <loc>${escapeXml(u.loc)}</loc>\n  </url>`,
    )
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${body}
</urlset>
`;
  await writeFile(path.join(publicDir, "sitemap.xml"), xml, "utf8");
  await writeFile(
    path.join(publicDir, "robots.txt"),
    `User-agent: *\nAllow: /\n\nSitemap: ${siteUrl}/sitemap.xml\n`,
    "utf8",
  );
}

function stripQuotes(value) {
  const v = value.trim();
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
    return v.slice(1, -1);
  }
  return v;
}

/** 只解析我们用得到的 YAML 子集：key: value / key: [a, b] / key:\n  - a\n  - b */
function parseFrontMatter(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) return { data: {}, body: raw };

  const data = {};
  let currentKey = null;

  for (const line of match[1].split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const listItem = line.match(/^\s*-\s+(.+)$/);
    if (listItem && currentKey) {
      if (!Array.isArray(data[currentKey])) data[currentKey] = [];
      data[currentKey].push(stripQuotes(listItem[1]));
      continue;
    }

    const kv = line.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
    if (!kv) continue;
    currentKey = kv[1];
    const value = kv[2].trim();

    if (value === "") {
      data[currentKey] = "";
    } else if (value.startsWith("[") && value.endsWith("]")) {
      data[currentKey] = value
        .slice(1, -1)
        .split(",")
        .map((item) => stripQuotes(item))
        .filter(Boolean);
    } else {
      data[currentKey] = stripQuotes(value);
    }
  }

  return { data, body: raw.slice(match[0].length) };
}

function toTags(value) {
  if (Array.isArray(value)) return value.map(String).map((t) => t.trim()).filter(Boolean);
  if (typeof value === "string" && value.trim()) {
    return value.split(/[,，]/).map((t) => t.trim()).filter(Boolean);
  }
  return [];
}

function toPlainText(md) {
  return md
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_>`~-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function countWords(plain) {
  const han = (plain.match(/[\u3400-\u9fff]/g) || []).length;
  const latin = (plain.replace(/[\u3400-\u9fff]/g, " ").match(/[A-Za-z0-9]+/g) || []).length;
  return han + latin;
}

function slugFromFilename(filename) {
  return filename
    .replace(/\.md$/i, "")
    .replace(/^\d{4}-\d{2}-\d{2}-/, "")
    .toLowerCase();
}

/** 文章源文件的 git 历史：改了几次、第一次 / 最后一次是哪天（没有 git 就返回 null） */
function gitHistory(relFile) {
  try {
    const out = execFileSync("git", ["log", "--format=%cs", "--", relFile], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    const dates = out
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!dates.length) return null;
    return { commits: dates.length, first: dates[dates.length - 1], last: dates[0] };
  } catch {
    return null;
  }
}

/** 说说：content/talks.json → src/generated/talks.json（text 用 marked 转 html） */
async function buildTalks() {
  let raw = [];
  try {
    raw = JSON.parse(await readFile(path.join(root, "content", "talks.json"), "utf8"));
  } catch {
    raw = [];
  }
  const talks = [];
  for (const row of Array.isArray(raw) ? raw : []) {
    const text = String(row?.text ?? "").trim();
    if (!text) continue;
    const html = String(marked.parse(text)).replace(
      /<a href="(https?:\/\/[^"]+)"/g,
      '<a href="$1" target="_blank" rel="noopener noreferrer"',
    );
    talks.push({ date: String(row.date ?? "").trim(), tags: toTags(row.tags), html, text });
  }
  talks.sort((a, b) => b.date.localeCompare(a.date));
  await writeFile(path.join(outDir, "talks.json"), `${JSON.stringify({ talks }, null, 2)}\n`, "utf8");
  return talks;
}

/** 友链：content/friends.json → src/generated/friends.json */
async function buildFriends() {
  let raw = [];
  try {
    raw = JSON.parse(await readFile(path.join(root, "content", "friends.json"), "utf8"));
  } catch {
    raw = [];
  }
  const friends = [];
  for (const row of Array.isArray(raw) ? raw : []) {
    const name = String(row?.name ?? "").trim();
    const url = String(row?.url ?? "").trim();
    if (!name || !/^https?:\/\//i.test(url)) continue;
    friends.push({ name, url, desc: String(row?.desc ?? "").trim() });
  }
  await writeFile(path.join(outDir, "friends.json"), `${JSON.stringify({ friends }, null, 2)}\n`, "utf8");
  return friends;
}

async function build() {
  let files = [];
  try {
    files = (await readdir(postsDir)).filter((f) => f.toLowerCase().endsWith(".md"));
  } catch {
    files = [];
  }

  const posts = [];
  const seenSlugs = new Set();

  for (const filename of files.sort()) {
    const raw = await readFile(path.join(postsDir, filename), "utf8");
    const { data, body } = parseFrontMatter(raw);

    const slug = (data.slug || slugFromFilename(filename)).trim();
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      throw new Error(`[content] ${filename}: slug 只能是小写字母/数字/连字符，得到 "${slug}"`);
    }
    if (seenSlugs.has(slug)) {
      throw new Error(`[content] ${filename}: slug 重复 "${slug}"`);
    }
    seenSlugs.add(slug);

    const date = String(data.date || "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new Error(`[content] ${filename}: date 必须是 YYYY-MM-DD，得到 "${date}"`);
    }

    const title = String(data.title || "").trim();
    if (!title) throw new Error(`[content] ${filename}: 缺少 title`);

    if (data.draft === "true" || data.draft === true) continue;

    const html = String(marked.parse(body, { gfm: true, breaks: false })).replace(
      /<a href="(https?:\/\/[^"]+)"/g,
      '<a href="$1" target="_blank" rel="noopener noreferrer"',
    );

    const plain = toPlainText(body);
    const words = countWords(plain);
    const summary = String(data.summary || "").trim() || `${plain.slice(0, 80)}${plain.length > 80 ? "…" : ""}`;

    const post = {
      slug,
      title,
      date,
      summary,
      tags: toTags(data.tags),
      html,
      plain: plain.slice(0, 5000),
      readingMinutes: Math.max(1, Math.round(words / 320)),
      words,
    };
    if (data.updated) post.updated = String(data.updated).trim();
    const history = gitHistory(path.join("content", "posts", filename));
    if (history) post.history = history;

    posts.push(post);
  }

  posts.sort((a, b) => b.date.localeCompare(a.date));

  const tagSet = new Set();
  for (const post of posts) for (const tag of post.tags) tagSet.add(tag);

  const payload = {
    generatedAt: new Date().toISOString(),
    posts,
    tags: [...tagSet],
  };

  await mkdir(outDir, { recursive: true });
  await writeFile(outFile, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  console.log(`[content] ${posts.length} 篇文章 → src/generated/posts.json`);

  const [talks, friends] = await Promise.all([buildTalks(), buildFriends()]);
  console.log(`[content] ${talks.length} 条说说 / ${friends.length} 个友链 → src/generated/`);

  await mkdir(publicDir, { recursive: true });
  await writeFeed(posts);
  await writeSitemap(posts);
  console.log(`[content] feed.xml / sitemap.xml / robots.txt → public/（站点地址：${siteUrl}）`);
}

build().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

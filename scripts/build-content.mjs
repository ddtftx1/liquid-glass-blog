// 构建期把 content/posts/*.md 渲染成 src/generated/posts.json
// 运行：npm run content（dev/build 会自动先跑）

import { existsSync } from "node:fs";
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

/* ── 文章封面：每篇都要有；没在 front-matter 里指定 cover 就按主题生成一张 SVG ── */

function hashString(value) {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const COVER_PALETTES = {
  paper: {
    bg: "#EFE9DD",
    ink: "#211C15",
    soft: "rgba(33,28,21,.55)",
    line: "rgba(33,28,21,.3)",
    accent: "#9A6B3F",
  },
  ink: {
    bg: "#14181E",
    ink: "#F2EDE2",
    soft: "rgba(242,237,226,.55)",
    line: "rgba(242,237,226,.28)",
    accent: "#C8A27A",
  },
};

const COVER_WHALE =
  "M8 36C13 19 36 11 57 17c8 2 16 7 21 14 7-8 17-15 29-19-2 9-4 17-8 23 7 4 13 10 17 17-10-3-20-4-29-3-11 13-41 17-60 8C17 53 9 45 8 36Z";

function coverKind(post) {
  const text = `${post.title} ${post.tags.join(" ")} ${post.summary}`;
  if (/雨|雪|夜/.test(text)) return "rain";
  if (/茶|水|杯|咖啡/.test(text)) return "tea";
  if (/书|读|房|架/.test(text)) return "books";
  return "whale";
}

function coverTitleLines(title) {
  const chars = [...title.trim()];
  const perLine = chars.length <= 6 ? 7 : 8;
  const lines = [];
  for (let i = 0; i < chars.length && lines.length < 3; i += perLine) {
    lines.push(chars.slice(i, i + perLine).join(""));
  }
  if (chars.length > lines.length * perLine) {
    lines[lines.length - 1] = `${lines[lines.length - 1].slice(0, -1)}…`;
  }
  return lines;
}

function coverMotif(kind, p) {
  const ink = p.ink;
  const accent = p.accent;

  if (kind === "rain") {
    const drops = [];
    for (let i = 0; i < 14; i++) {
      const x = 760 + ((i * 37) % 380);
      const y = 128 + ((i * 53) % 240);
      drops.push(
        `<line x1="${x}" y1="${y}" x2="${x - 14}" y2="${y + 26}" stroke="${accent}" stroke-width="1.6" opacity=".45" stroke-linecap="round"/>`,
      );
    }
    return `<g>
      <rect x="830" y="150" width="230" height="260" fill="none" stroke="${ink}" stroke-width="2.5" opacity=".8"/>
      <line x1="945" y1="150" x2="945" y2="410" stroke="${ink}" stroke-width="2" opacity=".55"/>
      <line x1="830" y1="280" x2="1060" y2="280" stroke="${ink}" stroke-width="2" opacity=".55"/>
      ${drops.join("")}
      <ellipse cx="920" cy="468" rx="70" ry="9" fill="none" stroke="${accent}" stroke-width="1.6" opacity=".5"/>
      <ellipse cx="1030" cy="486" rx="40" ry="6" fill="none" stroke="${accent}" stroke-width="1.4" opacity=".35"/>
    </g>`;
  }

  if (kind === "tea") {
    return `<g fill="none" stroke="${ink}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
      <path d="M850 300h180c0 72-26 110-90 110s-90-38-90-110Z"/>
      <path d="M1030 320c42 2 44 58 2 62"/>
      <line x1="820" y1="438" x2="1080" y2="438" stroke-width="2" opacity=".45"/>
      <path d="M900 262c-14-24 14-38 0-62" stroke="${accent}" stroke-width="2" opacity=".55"/>
      <path d="M948 268c-14-24 14-38 0-62" stroke="${accent}" stroke-width="2" opacity=".55"/>
      <path d="M995 262c-14-24 14-38 0-62" stroke="${accent}" stroke-width="2" opacity=".55"/>
    </g>`;
  }

  if (kind === "books") {
    return `<g fill="none" stroke="${ink}" stroke-width="2.5" stroke-linejoin="round">
      <rect x="830" y="330" width="230" height="34"/>
      <rect x="850" y="292" width="190" height="34"/>
      <rect x="842" y="254" width="206" height="34"/>
      <rect x="990" y="178" width="40" height="76" transform="rotate(7 1010 216)"/>
      <path d="M770 392h300" stroke="${accent}" stroke-width="1.8" opacity=".45"/>
      <path d="M812 256v108M858 258v72M884 260v72" stroke="${accent}" stroke-width="1.4" opacity=".5"/>
    </g>`;
  }

  return `<g transform="translate(800 200) scale(2.1)" fill="none" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round">
      <path d="${COVER_WHALE}"/>
      <circle cx="35" cy="26" r="2.8" fill="${ink}" stroke="none"/>
      <path d="M14 58c32 16 78 12 108-10" stroke="${accent}" stroke-width="1.8" opacity=".5"/>
      <path d="M30 74c24 10 58 8 84-6" stroke="${accent}" stroke-width="1.5" opacity=".35"/>
    </g>`;
}

function buildCoverSvg(post) {
  const kind = coverKind(post);
  const hash = hashString(post.slug);
  const palette = kind === "rain" || hash % 3 === 0 ? COVER_PALETTES.ink : COVER_PALETTES.paper;
  const p = palette;
  const lines = coverTitleLines(post.title);
  const size = lines.length === 1 ? 104 : lines.length === 2 ? 90 : 78;
  const lineHeight = Math.round(size * 1.22);
  const startY = lines.length === 1 ? 300 : lines.length === 2 ? 255 : 215;
  const serif = `font-family="'Noto Serif SC','Source Han Serif SC','Songti SC','SimSun',serif"`;
  const sans = `font-family="'Noto Sans SC','PingFang SC','Microsoft YaHei',sans-serif"`;
  const mono = `font-family="'JetBrains Mono','SFMono-Regular',Consolas,monospace"`;

  const titleSvg = lines
    .map(
      (line, i) =>
        `<text x="76" y="${startY + i * lineHeight}" ${serif} font-size="${size}" font-weight="600" fill="${p.ink}" letter-spacing="2">${escapeXml(line)}</text>`,
    )
    .join("\n    ");

  const ruleY = startY + (lines.length - 1) * lineHeight + 38;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630" role="img" aria-label="${escapeXml(post.title)} · 封面">
  <title>${escapeXml(post.title)} · 拾遗笺</title>
  <rect width="1200" height="630" fill="${p.bg}"/>
  <rect x="40" y="40" width="1120" height="550" fill="none" stroke="${p.line}" stroke-width="1.5"/>
  <text x="76" y="88" ${sans} font-size="18" letter-spacing="6" fill="${p.soft}">拾遗笺 · 文章</text>
  <text x="1124" y="88" text-anchor="end" ${mono} font-size="17" letter-spacing="3" fill="${p.soft}">${escapeXml(post.date.replaceAll("-", " / "))}</text>
  <line x1="76" y1="108" x2="1124" y2="108" stroke="${p.line}" stroke-width="1"/>
  ${titleSvg}
  <line x1="76" y1="${ruleY}" x2="164" y2="${ruleY}" stroke="${p.accent}" stroke-width="2.5"/>
  ${coverMotif(kind, p)}
  <text x="76" y="512" ${sans} font-size="19" letter-spacing="2" fill="${p.soft}">文 / ddtftx1</text>
  <text x="76" y="550" ${mono} font-size="15" letter-spacing="2" fill="${p.accent}">${escapeXml(post.tags.map((t) => `#${t}`).join("  ") || "#拾遗笺")}</text>
  <g transform="translate(1032 428)">
    <rect width="66" height="66" rx="6" fill="none" stroke="${p.accent}" stroke-width="2.5"/>
    <text x="33" y="24" text-anchor="middle" ${serif} font-size="17" fill="${p.accent}">拾</text>
    <text x="33" y="42" text-anchor="middle" ${serif} font-size="17" fill="${p.accent}">遗</text>
    <text x="33" y="60" text-anchor="middle" ${serif} font-size="17" fill="${p.accent}">笺</text>
  </g>
  <g transform="translate(1024 508) scale(.44)" fill="${p.accent}" opacity=".9">
    <path d="${COVER_WHALE}"/>
  </g>
</svg>
`;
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
      <description>${escapeXml(p.summary)}</description>${p.cover ? `
      <enclosure url="${escapeXml(siteUrl + p.cover)}" length="0" type="image/svg+xml"/>` : ""}
    </item>`,
    )
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>拾遗笺</title>
    <link>${escapeXml(siteUrl)}/</link>
    <description>一人一鱼的书房：读书、排版、慢下来。</description>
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
    { loc: `${siteUrl}/moments.html` },
    { loc: `${siteUrl}/music.html` },
    { loc: `${siteUrl}/stats.html` },
    { loc: `${siteUrl}/guestbook.html` },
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
    talks.push({
      date: String(row.date ?? "").trim(),
      tags: toTags(row.tags),
      html,
      text,
      author: String(row.author ?? "").trim().slice(0, 16),
    });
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

/** 全仓库提交日期（按天计数）：给「创作日历」「提交折线图」用 */
function gitActivity() {
  try {
    const out = execFileSync("git", ["log", "--format=%cs"], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    const dates = out
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean)
      .sort();
    const days = {};
    for (const d of dates) days[d] = (days[d] || 0) + 1;
    return { days, total: dates.length, first: dates[0] || null, last: dates[dates.length - 1] || null };
  } catch {
    return { days: {}, total: 0, first: null, last: null };
  }
}

/* ── 朋友圈：构建期抓友链的 RSS，只留最近 15 天 ── */

const MOMENT_DAYS = 15;
const FEED_PATHS = ["/rss.xml", "/feed.xml", "/atom.xml", "/feed", "/rss"];

function decodeEntities(value) {
  return String(value)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&amp;/g, "&");
}

function stripHtml(html) {
  return decodeEntities(String(html).replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

function feedTag(block, names) {
  for (const name of names) {
    const m = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i"));
    if (m) return decodeEntities(m[1]).trim();
  }
  return "";
}

/** 同时认 RSS 2.0 的 <item> 与 Atom 的 <entry> */
function parseFeed(xml, friend) {
  const items = [];
  const blocks = [
    ...(xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || []),
    ...(xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || []),
  ];
  for (const block of blocks) {
    const title = feedTag(block, ["title"]);
    let url = feedTag(block, ["link"]);
    if (!/^https?:\/\//i.test(url)) {
      const href = block.match(/<link[^>]*href=["']([^"']+)["']/i);
      url = href ? decodeEntities(href[1]) : "";
    }
    const rawDate = feedTag(block, ["pubDate", "published", "updated", "dc:date"]);
    const time = new Date(rawDate);
    if (!title || !/^https?:\/\//i.test(url) || Number.isNaN(time.getTime())) continue;
    const summary = stripHtml(
      feedTag(block, ["description", "summary", "content:encoded", "content"]),
    ).slice(0, 120);
    items.push({
      friend: friend.name,
      friendUrl: friend.url,
      title,
      url,
      date: time.toISOString(),
      summary,
    });
  }
  return items;
}

async function fetchFriendFeed(friend) {
  const rootUrl = friend.url.replace(/\/+$/, "");
  const candidates = friend.feed ? [friend.feed] : FEED_PATHS.map((p) => rootUrl + p);
  for (const url of candidates) {
    try {
      const res = await fetch(url, {
        redirect: "follow",
        headers: { "user-agent": "Mozilla/5.0 (compatible; shijian-blog feed reader)" },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) continue;
      const xml = await res.text();
      if (!/<(rss|feed|rdf:RDF)/i.test(xml)) continue;
      const items = parseFeed(xml, friend);
      if (items.length) return { url, items };
    } catch {
      /* 这个候选地址不可用，试下一个 */
    }
  }
  return null;
}

/** 朋友圈：content/friends.json 的站点 → src/generated/moments.json */
async function buildMoments() {
  const momentsFile = path.join(outDir, "moments.json");
  let friends = [];
  try {
    friends = JSON.parse(await readFile(path.join(root, "content", "friends.json"), "utf8"));
  } catch {
    friends = [];
  }
  let previous = null;
  try {
    previous = JSON.parse(await readFile(momentsFile, "utf8"));
  } catch {
    previous = null;
  }

  const cutoff = Date.now() - MOMENT_DAYS * 86_400_000;
  const items = [];
  const sources = [];
  const failed = new Set();

  await Promise.all(
    (Array.isArray(friends) ? friends : []).map(async (row) => {
      const name = String(row?.name ?? "").trim();
      const url = String(row?.url ?? "").trim();
      if (!name || !/^https?:\/\//i.test(url)) return;
      const feed = row?.feed ? String(row.feed).trim() : "";
      const got = await fetchFriendFeed({ name, url, feed });
      if (got) {
        sources.push({ name, url, feed: got.url, ok: true });
        for (const item of got.items) {
          if (new Date(item.date).getTime() >= cutoff) items.push(item);
        }
      } else {
        failed.add(url);
        sources.push({ name, url, feed, ok: false });
      }
    }),
  );

  // 这次没抓到的友链：沿用上一次生成里还在 15 天内的条目
  for (const item of previous?.items ?? []) {
    if (!failed.has(item.friendUrl)) continue;
    if (new Date(item.date).getTime() < cutoff) continue;
    if (items.some((it) => it.url === item.url)) continue;
    items.push(item);
  }

  items.sort((a, b) => b.date.localeCompare(a.date));

  const payload = {
    generatedAt: new Date().toISOString(),
    days: MOMENT_DAYS,
    sources: sources.sort((a, b) => a.name.localeCompare(b.name)),
    items: items.slice(0, 60),
  };
  await writeFile(momentsFile, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  return payload;
}

/** 音乐清单：content/music.json → src/generated/music.json */
async function buildMusic() {
  let raw = [];
  try {
    raw = JSON.parse(await readFile(path.join(root, "content", "music.json"), "utf8"));
  } catch {
    raw = [];
  }
  const tracks = [];
  for (const row of Array.isArray(raw) ? raw : []) {
    const title = String(row?.title ?? "").trim();
    const src = String(row?.src ?? "").trim();
    if (!title || !/^https?:\/\//i.test(src)) continue;
    tracks.push({
      title,
      artist: String(row?.artist ?? "").trim(),
      src,
      note: String(row?.note ?? "").trim(),
    });
  }
  await writeFile(path.join(outDir, "music.json"), `${JSON.stringify({ tracks }, null, 2)}\n`, "utf8");
  return tracks;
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
    if (data.author) post.author = String(data.author).trim().slice(0, 16);
    if (data.cover) post.cover = String(data.cover).trim();
    const history = gitHistory(path.join("content", "posts", filename));
    if (history) post.history = history;

    posts.push(post);
  }

  posts.sort((a, b) => b.date.localeCompare(a.date));

  // 每篇文章都要有封面：front-matter 没写 cover 就按主题生成一张 SVG
  const coversDir = path.join(publicDir, "covers");
  await mkdir(coversDir, { recursive: true });
  for (const post of posts) {
    const coverMissing =
      !post.cover ||
      (post.cover.startsWith("/") && !existsSync(path.join(publicDir, post.cover)));
    if (coverMissing) {
      if (post.cover) console.warn(`[content] ${post.slug}: cover 文件不存在（${post.cover}），改成自动生成`);
      await writeFile(path.join(coversDir, `${post.slug}.svg`), buildCoverSvg(post), "utf8");
      post.cover = `/covers/${post.slug}.svg`;
    }
    if (!post.coverAlt) post.coverAlt = `${post.title} · 封面`;
  }
  console.log(`[content] ${posts.length} 张文章封面 → public/covers/`);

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

  const activity = gitActivity();
  await writeFile(
    path.join(outDir, "activity.json"),
    `${JSON.stringify({ ...activity, generatedAt: new Date().toISOString() }, null, 2)}\n`,
    "utf8",
  );
  console.log(
    `[content] ${activity.total} 次提交 / ${Object.keys(activity.days).length} 天有更新 → activity.json`,
  );

  const [talks, friends, moments, music] = await Promise.all([
    buildTalks(),
    buildFriends(),
    buildMoments(),
    buildMusic(),
  ]);
  console.log(`[content] ${talks.length} 条说说 / ${friends.length} 个友链 → src/generated/`);
  console.log(
    `[content] 朋友圈 ${moments.items.length} 条（${moments.sources.filter((s) => s.ok).length}/${moments.sources.length} 个订阅可用）→ moments.json`,
  );
  console.log(`[content] ${music.length} 首歌 → music.json`);

  await mkdir(publicDir, { recursive: true });
  await writeFeed(posts);
  await writeSitemap(posts);
  console.log(`[content] feed.xml / sitemap.xml / robots.txt → public/（站点地址：${siteUrl}）`);
}

build().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

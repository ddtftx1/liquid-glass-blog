// 构建期把 content/posts/*.md 渲染成 src/generated/posts.json
// 运行：npm run content（dev/build 会自动先跑）

import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { marked } from "marked";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const postsDir = path.join(root, "content", "posts");
const outDir = path.join(root, "src", "generated");
const outFile = path.join(outDir, "posts.json");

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
      readingMinutes: Math.max(1, Math.round(words / 320)),
      words,
    };
    if (data.updated) post.updated = String(data.updated).trim();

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
}

build().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

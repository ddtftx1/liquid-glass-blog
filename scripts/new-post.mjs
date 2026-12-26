#!/usr/bin/env node
// 新建一篇文章：npm run new -- "文章标题" [英文slug]
// 会在 content/posts/ 生成 YYYY-MM-DD-slug.md（含 front-matter 骨架）

import { existsSync } from "node:fs";
import { readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const postsDir = path.join(root, "content", "posts");

const args = process.argv.slice(2);
const title = (args[0] || "").trim();
if (!title) {
  console.log('用法：npm run new -- "文章标题" [英文slug]');
  console.log('示例：npm run new -- "冬天的书桌" dong-tian-de-shu-zhuo');
  process.exit(1);
}

function pad(n) {
  return String(n).padStart(2, "0");
}

function slugify(value) {
  return String(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const now = new Date();
const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
let slug = args[1] ? slugify(args[1]) : "";
if (!slug) slug = `post-${date.replaceAll("-", "")}`;

let existing = [];
try {
  existing = await readdir(postsDir);
} catch {
  existing = [];
}

let filename = `${date}-${slug}.md`;
let n = 2;
while (existing.includes(filename) || existsSync(path.join(postsDir, filename))) {
  filename = `${date}-${slug}-${n}.md`;
  n += 1;
}

const safeTitle = title.replace(/[:#\n\r]/g, " ").replace(/\s+/g, " ").trim();
const template = `---
title: ${safeTitle}
date: ${date}
slug: ${slug}
summary: 
tags: []
cover: 
---

在这里写正文。写完后运行 \`npm run publish\` 就会重新构建并发布；没写 cover 会自动生成一张主题封面。
`;

await writeFile(path.join(postsDir, filename), template, "utf8");
console.log(`[new] 已创建 content/posts/${filename}`);
console.log("[new] 写完正文后：npm run publish（构建 + 发布）");

import "./styles/fonts.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/wallpaper.css";
import "./styles/glass.css";
import "./styles/layout.css";
import "./styles/post.css";
import "./styles/artalk-override.css";

import { escapeHtml } from "./lib/dom";
import { mountComments } from "./lib/comments";
import { posts, postUrl, type Post } from "./lib/posts";
import { initShell } from "./lib/shell";
import { initWallpaperUi } from "./lib/wallpaper-ui";
import { applyWallpaper } from "./lib/wallpaper/index";

const head = document.getElementById("post-head");
const body = document.getElementById("post-body");
const siblings = document.getElementById("post-siblings");

function setMetaDescription(text: string): void {
  document.querySelector('meta[name="description"]')?.setAttribute("content", text);
}

function renderHead(post: Post): void {
  if (!head) return;
  const tags = post.tags.length
    ? `<ul class="tags">${post.tags.map((t) => `<li class="tag">${escapeHtml(t)}</li>`).join("")}</ul>`
    : "";
  head.innerHTML = `
    <p class="meta"><time datetime="${post.date}">${post.date}</time> · ${post.readingMinutes} 分钟</p>
    <h1 class="post__title">${escapeHtml(post.title)}</h1>
    ${tags}
  `;
}

function renderSiblings(post: Post): void {
  if (!siblings) return;
  const asc = [...posts].sort((a, b) => a.date.localeCompare(b.date));
  const index = asc.findIndex((p) => p.slug === post.slug);
  const older = index > 0 ? asc[index - 1] : null;
  const newer = index >= 0 && index < asc.length - 1 ? asc[index + 1] : null;

  const parts: string[] = [];
  if (older) {
    parts.push(
      `<a class="sibling" href="${postUrl(older.slug)}"><span>上一篇</span><strong>${escapeHtml(older.title)}</strong></a>`,
    );
  }
  if (newer) {
    parts.push(
      `<a class="sibling sibling--next" href="${postUrl(newer.slug)}"><span>下一篇</span><strong>${escapeHtml(newer.title)}</strong></a>`,
    );
  }
  if (!parts.length) {
    siblings.hidden = true;
    return;
  }
  siblings.innerHTML = parts.join("");
}

function renderMissing(): void {
  document.title = "没找到文章 · 拾笺";
  if (siblings) siblings.hidden = true;
  if (head) {
    head.innerHTML = `
      <p class="meta">404</p>
      <h1 class="post__title">没找到这篇文章</h1>
    `;
  }
  if (body) {
    body.innerHTML = `<p class="post-missing">可能是链接写错了，或者这篇文章还没写。 <a href="/">回首页看看</a></p>`;
  }
  document.getElementById("comments")?.remove();
}

function main(): void {
  const slug = new URLSearchParams(window.location.search).get("slug") ?? "";
  const post = posts.find((p) => p.slug === slug);

  if (!post) {
    renderMissing();
  } else {
    document.title = `${post.title} · 拾笺`;
    setMetaDescription(post.summary);
    renderHead(post);
    if (body) body.innerHTML = post.html;
    renderSiblings(post);
  }

  // 放在 renderMissing 之后：没有评论区时 dock 的「评」才会被隐藏
  initShell("post");

  initWallpaperUi();
  void applyWallpaper();

  if (post) mountComments(post.slug, post.title);
}

main();

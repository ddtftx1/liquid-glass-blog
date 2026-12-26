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
import { initPostExtras } from "./lib/post-extras";
import { posts, postUrl, type Post } from "./lib/posts";
import { initCommon } from "./lib/boot";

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
  const history = post.history
    ? `<p class="meta post__history">文章历史 · 修改 ${post.history.commits} 次 · 最后更改于 <time datetime="${post.history.last}">${post.history.last}</time></p>`
    : "";
  head.innerHTML = `
    <p class="meta"><time datetime="${post.date}">${post.date}</time> · ${post.readingMinutes} 分钟</p>
    <h1 class="post__title">${escapeHtml(post.title)}</h1>
    ${tags}
    ${history}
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
    if (body) {
      body.innerHTML = post.html;
      initPostExtras(body);
    }
    renderSiblings(post);
  }

  // 放在 renderMissing 之后：没有评论区时 dock 的「评」才会被隐藏
  initCommon("post");

  if (post) mountComments(post.slug, post.title);
}

main();

import "./styles/fonts.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/wallpaper.css";
import "./styles/glass.css";
import "./styles/layout.css";
import "./styles/post.css";

import { escapeHtml } from "./lib/dom";
import { mountComments } from "./lib/comments";
import { initPostExtras } from "./lib/post-extras";
import { posts, postUrl, type Post } from "./lib/posts";
import { fetchRemotePost, getAllPosts } from "./lib/dynamic-posts";
import { initCommon } from "./lib/boot";
import { initSideWidgets } from "./lib/side-widgets";

const head = document.getElementById("post-head");
const body = document.getElementById("post-body");
const siblings = document.getElementById("post-siblings");

function setMetaDescription(text: string): void {
  document.querySelector('meta[name="description"]')?.setAttribute("content", text);
  setMeta("property", "og:description", text);
  setMeta("name", "twitter:description", text);
}

function setMeta(attr: "name" | "property", key: string, content: string): void {
  let el = document.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function renderHead(post: Post): void {
  if (!head) return;
  const tags = post.tags.length
    ? `<ul class="tags">${post.tags.map((t) => `<li class="tag">${escapeHtml(t)}</li>`).join("")}</ul>`
    : "";
  const history = post.history
    ? `<p class="meta post__history">文章历史 · 修改 ${post.history.commits} 次 · 最后更改于 <time datetime="${post.history.last}">${post.history.last}</time></p>`
    : "";
  const cover = post.cover
    ? `<figure class="post__cover"><img src="${escapeHtml(post.cover)}" alt="${escapeHtml(post.coverAlt ?? `${post.title} 的封面`)}" decoding="async" fetchpriority="high"></figure>`
    : "";
  head.innerHTML = `
    <p class="meta"><time datetime="${post.date}">${post.date}</time> · ${post.readingMinutes} 分钟<span id="post-views"></span></p>
    <h1 class="post__title">${escapeHtml(post.title)}</h1>
    ${tags}
    ${history}
    ${cover}
  `;
}

/** 阅读量：同一天只算一次（localStorage 记日期，刷新不重复 +1） */
async function initViews(slug: string): Promise<void> {
  const el = document.getElementById("post-views");
  if (!el) return;
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const key = `viewed:${slug}`;
  let seen = "";
  try {
    seen = localStorage.getItem(key) || "";
  } catch {
    seen = "";
  }
  try {
    const res = seen === today
      ? await fetch(`/api/views?slug=${encodeURIComponent(slug)}`)
      : await fetch("/api/views", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ slug }),
        });
    if (!res.ok) return;
    const data = (await res.json()) as { ok?: boolean; count?: number };
    if (!data.ok || typeof data.count !== "number") return;
    el.textContent = ` · ${data.count} 次阅读`;
    try {
      localStorage.setItem(key, today);
    } catch {
      /* 隐私模式无所谓 */
    }
  } catch {
    /* 统计失败不影响看文章 */
  }
}

function renderSiblings(post: Post, list: Post[]): void {
  if (!siblings) return;
  const asc = [...list].sort((a, b) => a.date.localeCompare(b.date));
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
  document.title = "没找到文章 · 拾遗笺";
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
  // 没找到文章时，两侧侧栏没东西可放，直接藏掉
  document.getElementById("side-left")?.setAttribute("hidden", "");
  document.getElementById("side-right")?.setAttribute("hidden", "");
}

async function main(): Promise<void> {
  const slug = new URLSearchParams(window.location.search).get("slug") ?? "";
  let post: Post | null = posts.find((p) => p.slug === slug) ?? null;
  if (!post && slug) post = await fetchRemotePost(slug);

  if (!post) {
    renderMissing();
  } else {
    const pageTitle = `${post.title} · 拾遗笺`;
    document.title = pageTitle;
    setMetaDescription(post.summary);
    setMeta("property", "og:site_name", "拾遗笺");
    setMeta("property", "og:title", pageTitle);
    setMeta("property", "og:type", "article");
    setMeta("property", "og:url", window.location.href);
    setMeta("property", "article:published_time", post.date);
    setMeta("name", "twitter:card", "summary_large_image");
    setMeta("name", "twitter:title", pageTitle);
    if (post.cover) setMeta("property", "og:image", new URL(post.cover, window.location.origin).href);
    renderHead(post);
    if (body) {
      body.innerHTML = post.html;
      // 文末署名：front-matter / 后台的 author 字段；留空就是博主本人
      const sign = document.createElement("p");
      sign.className = "post__sign";
      sign.innerHTML = `文 / <strong>${escapeHtml((post.author || "").trim() || "AdroitHare8579")}</strong>`;
      body.appendChild(sign);
      initPostExtras(body);
    }

    const all = await getAllPosts();
    renderSiblings(post, all);
    initSideWidgets(all);
  }

  // 放在 renderMissing 之后：没有评论区时 dock 的「评」才会被隐藏
  initCommon("post");

  if (post) {
    mountComments(post.slug, post.title);
    void initViews(post.slug);
  }
}

void main();

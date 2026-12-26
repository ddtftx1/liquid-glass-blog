import "./styles/fonts.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/wallpaper.css";
import "./styles/glass.css";
import "./styles/layout.css";

import { escapeHtml } from "./lib/dom";
import { posts, postUrl } from "./lib/posts";
import { initShell } from "./lib/shell";
import { initWallpaperUi } from "./lib/wallpaper-ui";
import { applyWallpaper } from "./lib/wallpaper/index";

function renderHero(): void {
  const hero = document.getElementById("hero");
  if (!hero) return;

  const first = posts[0];
  if (!first) {
    hero.innerHTML = `<p class="hero__lead">书房刚收拾出来，第一篇文章还在路上。</p>`;
    return;
  }

  const tag = first.tags[0] ? ` · ${escapeHtml(first.tags[0])}` : "";
  hero.innerHTML = `
    <p class="meta"><time datetime="${first.date}">${first.date}</time> · ${first.readingMinutes} 分钟${tag}</p>
    <h1 class="hero__title"><a href="${postUrl(first.slug)}">${escapeHtml(first.title)}</a></h1>
    <p class="hero__lead">${escapeHtml(first.summary)}</p>
    <a class="hero__more" href="${postUrl(first.slug)}">继续读 →</a>
  `;
}

function renderList(): void {
  const list = document.getElementById("list");
  if (!list) return;

  const rest = posts.slice(1);
  if (!rest.length) {
    list.innerHTML = `<p class="list__lead">下面还没有更多文章。</p>`;
    return;
  }

  const items = rest
    .map((p) => {
      const tags = p.tags.length
        ? `<ul class="tags">${p.tags.map((t) => `<li class="tag">${escapeHtml(t)}</li>`).join("")}</ul>`
        : "";
      return `
      <li class="list__item">
        <time datetime="${p.date}">${p.date}</time>
        <h2><a href="${postUrl(p.slug)}">${escapeHtml(p.title)}</a></h2>
        <p class="list__lead">${escapeHtml(p.summary)}</p>
        ${tags}
      </li>`;
    })
    .join("");

  list.innerHTML = `<ol class="list__items">${items}</ol>`;
}

renderHero();
renderList();
initShell("home");
initWallpaperUi();
void applyWallpaper();

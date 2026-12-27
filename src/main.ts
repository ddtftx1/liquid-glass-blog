import "./styles/fonts.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/wallpaper.css";
import "./styles/glass.css";
import "./styles/layout.css";

import { escapeHtml } from "./lib/dom";
import { postUrl, type Post } from "./lib/posts";
import { getAllPosts } from "./lib/dynamic-posts";
import { initCommon } from "./lib/boot";
import { initSideWidgets } from "./lib/side-widgets";

function renderHero(list: Post[]): void {
  const hero = document.getElementById("hero");
  if (!hero) return;

  const first = list[0];
  if (!first) {
    hero.innerHTML = `<p class="hero__lead">书房刚收拾出来，第一篇文章还在路上。</p>`;
    return;
  }

  const tag = first.tags[0] ? ` · ${escapeHtml(first.tags[0])}` : "";
  const cover = first.cover
    ? `<figure class="hero__cover"><img src="${escapeHtml(first.cover)}" alt="${escapeHtml(first.title)}" decoding="async" fetchpriority="high"></figure>`
    : "";
  hero.innerHTML = `
    <p class="meta"><time datetime="${first.date}">${first.date}</time> · ${first.readingMinutes} 分钟${tag}</p>
    <h1 class="hero__title"><a href="${postUrl(first.slug)}">${escapeHtml(first.title)}</a></h1>
    <p class="hero__lead">${escapeHtml(first.summary)}</p>
    ${cover}
    <a class="hero__more" href="${postUrl(first.slug)}">继续读 →</a>
  `;
}

function renderList(list: Post[]): void {
  const listEl = document.getElementById("list");
  if (!listEl) return;

  const rest = list.slice(1);
  if (!rest.length) {
    listEl.innerHTML = `<p class="list__lead">下面还没有更多文章。</p>`;
    return;
  }

  const items = rest
    .map((p) => {
      const tags = p.tags.length
        ? `<ul class="tags">${p.tags.map((t) => `<li class="tag">${escapeHtml(t)}</li>`).join("")}</ul>`
        : "";
      return `
      <li class="list__item${p.cover ? " list__item--cover" : ""}">
        <div class="list__main">
          <time datetime="${p.date}">${p.date}</time>
          <h2><a href="${postUrl(p.slug)}">${escapeHtml(p.title)}</a></h2>
          <p class="list__lead">${escapeHtml(p.summary)}</p>
          ${tags}
        </div>
        ${p.cover ? `<a class="list__thumb" href="${postUrl(p.slug)}" aria-hidden="true" tabindex="-1"><img src="${escapeHtml(p.cover)}" alt="" loading="lazy" decoding="async"></a>` : ""}
      </li>`;
    })
    .join("");

  listEl.innerHTML = `<ol class="list__items">${items}</ol>`;
}

async function init(): Promise<void> {
  const list = await getAllPosts();
  renderHero(list);
  renderList(list);
  initSideWidgets(list);
}

void init();
initCommon("home");

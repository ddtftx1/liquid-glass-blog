import "./styles/fonts.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/wallpaper.css";
import "./styles/glass.css";
import "./styles/layout.css";

import { escapeHtml } from "./lib/dom";
import { posts, postUrl, type Post } from "./lib/posts";
import { initCommon } from "./lib/boot";

const countEl = document.getElementById("archive-count");
if (countEl) countEl.textContent = `共 ${posts.length} 篇`;

const box = document.getElementById("archive-list");
if (box) {
  const byYear = new Map<string, Post[]>();
  for (const post of posts) {
    const year = post.date.slice(0, 4);
    const list = byYear.get(year) ?? [];
    list.push(post);
    byYear.set(year, list);
  }

  const html = [...byYear.keys()]
    .sort((a, b) => b.localeCompare(a))
    .map((year) => {
      const list = byYear.get(year) ?? [];
      const items = list
        .map(
          (p) =>
            `<li class="archive__item"><time datetime="${p.date}">${p.date}</time><a href="${postUrl(p.slug)}">${escapeHtml(p.title)}</a><span class="archive__words">${p.words} 字</span></li>`,
        )
        .join("");
      return `<section class="archive__year"><h2>${year}<span>${list.length} 篇</span></h2><ol class="archive__list">${items}</ol></section>`;
    })
    .join("");

  box.innerHTML = html || `<p class="page__lead">还没有文章。</p>`;
}

initCommon("archive");

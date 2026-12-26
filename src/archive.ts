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

async function init(): Promise<void> {
  const list = await getAllPosts();
  const countEl = document.getElementById("archive-count");
  if (countEl) countEl.textContent = `共 ${list.length} 篇`;

  const box = document.getElementById("archive-list");
  if (box) {
    const byYear = new Map<string, Post[]>();
    for (const post of list) {
      const year = post.date.slice(0, 4);
      const yearList = byYear.get(year) ?? [];
      yearList.push(post);
      byYear.set(year, yearList);
    }

    const html = [...byYear.keys()]
      .sort((a, b) => b.localeCompare(a))
      .map((year) => {
        const yearList = byYear.get(year) ?? [];
        const items = yearList
          .map(
            (p) =>
              `<li class="archive__item"><time datetime="${p.date}">${p.date}</time><a href="${postUrl(p.slug)}">${escapeHtml(p.title)}</a><span class="archive__words">${p.words} 字</span></li>`,
          )
          .join("");
        return `<section class="archive__year"><h2>${year}<span>${yearList.length} 篇</span></h2><ol class="archive__list">${items}</ol></section>`;
      })
      .join("");

    box.innerHTML = html || `<p class="page__lead">还没有文章。</p>`;
  }
}

void init();
initCommon("archive");

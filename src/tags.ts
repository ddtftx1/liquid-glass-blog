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
  const byTag = new Map<string, Post[]>();
  for (const post of list) {
    for (const tag of post.tags) {
      const tagList = byTag.get(tag) ?? [];
      tagList.push(post);
      byTag.set(tag, tagList);
    }
  }
  const tags = [...byTag.keys()].sort((a, b) => (byTag.get(b)?.length ?? 0) - (byTag.get(a)?.length ?? 0));

  const cloud = document.getElementById("tag-cloud");
  if (cloud) {
    cloud.innerHTML = tags.length
      ? tags
          .map(
            (tag) =>
              `<a class="tag tag--link" href="#tag-${escapeHtml(tag)}">#${escapeHtml(tag)} <span>${byTag.get(tag)?.length ?? 0}</span></a>`,
          )
          .join("")
      : `<p class="page__lead">还没有标签。</p>`;
  }

  const sections = document.getElementById("tag-sections");
  if (sections) {
    sections.innerHTML = tags
      .map((tag) => {
        const tagList = byTag.get(tag) ?? [];
        const items = tagList
          .map(
            (p) =>
              `<li class="tag-sec__item"><time datetime="${p.date}">${p.date}</time><a href="${postUrl(p.slug)}">${escapeHtml(p.title)}</a></li>`,
          )
          .join("");
        return `<section class="tag-sec" id="tag-${escapeHtml(tag)}"><h2>#${escapeHtml(tag)}<span>${tagList.length}</span></h2><ol class="tag-sec__list">${items}</ol></section>`;
      })
      .join("");
  }
}

void init();
initCommon("tags");

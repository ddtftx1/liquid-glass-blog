import "./styles/fonts.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/wallpaper.css";
import "./styles/glass.css";
import "./styles/layout.css";

import { escapeHtml } from "./lib/dom";
import { initCommon } from "./lib/boot";
import friendsData from "./generated/friends.json";

interface Friend {
  name: string;
  url: string;
  desc: string;
}

const all = ((friendsData as { friends?: Friend[] }).friends ?? []).slice();
const listEl = document.getElementById("friend-list");
const searchEl = document.getElementById("friend-search") as HTMLInputElement | null;
const countEl = document.getElementById("friend-count");
const shuffleEl = document.getElementById("friend-shuffle");

let shown = all.slice();

function render(): void {
  if (!listEl) return;
  if (!shown.length) {
    listEl.innerHTML = `<li class="friends__empty">没有找到匹配的友链。</li>`;
    if (countEl) countEl.textContent = `共 ${all.length} 位 · 当前 0 位`;
    return;
  }
  listEl.innerHTML = shown
    .map(
      (f) => `<li class="friend">
        <a class="friend__name" href="${escapeHtml(f.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(f.name)}</a>
        <span class="friend__url">${escapeHtml(f.url.replace(/^https?:\/\//, "").replace(/\/$/, ""))}</span>
        ${f.desc ? `<p class="friend__desc">${escapeHtml(f.desc)}</p>` : ""}
      </li>`,
    )
    .join("");
  if (countEl) countEl.textContent = `共 ${all.length} 位 · 当前 ${shown.length} 位`;
}

function filter(): void {
  const q = (searchEl?.value ?? "").trim().toLowerCase();
  if (!q) {
    shown = all.slice();
  } else {
    shown = all.filter((f) => `${f.name} ${f.url} ${f.desc}`.toLowerCase().includes(q));
  }
  render();
}

searchEl?.addEventListener("input", filter);
shuffleEl?.addEventListener("click", () => {
  shown = [...shown].sort(() => Math.random() - 0.5);
  render();
});

render();
initCommon("friends");

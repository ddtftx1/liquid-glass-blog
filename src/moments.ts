import "./styles/fonts.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/wallpaper.css";
import "./styles/glass.css";
import "./styles/layout.css";

import { escapeHtml } from "./lib/dom";
import { initCommon } from "./lib/boot";
import momentsData from "./generated/moments.json";

interface MomentSource {
  name: string;
  url: string;
  feed: string;
  ok: boolean;
}

interface Moment {
  friend: string;
  friendUrl: string;
  title: string;
  url: string;
  date: string;
  summary: string;
}

interface MomentsData {
  generatedAt: string;
  days: number;
  sources: MomentSource[];
  items: Moment[];
}

const data = momentsData as MomentsData;
const items = data.items ?? [];
const sources = data.sources ?? [];

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function dayText(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const meta = document.getElementById("moments-meta");
const note = document.getElementById("moments-note");
const list = document.getElementById("moment-list");

if (meta) {
  const friends = new Set(items.map((i) => i.friendUrl)).size;
  const at = new Date(data.generatedAt);
  const syncText = Number.isNaN(at.getTime())
    ? ""
    : ` · 同步于 ${at.toLocaleString("zh-CN", { hour12: false, month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}`;
  meta.textContent = `近 ${data.days} 天 · ${items.length} 篇 · ${friends} 位朋友${syncText}`;
}

if (note) {
  const failed = sources.filter((s) => !s.ok);
  if (failed.length) {
    note.textContent = `${failed.map((s) => s.name).join("、")} 的订阅这次没抓到，先留着上一次的缓存。`;
  } else if (!sources.length) {
    note.textContent = "还没在 content/friends.json 里配置友链，朋友圈暂时空着。";
  }
}

if (list) {
  if (!items.length) {
    list.innerHTML = `<li class="moments__empty">近 ${data.days} 天，朋友们还没发新文章。</li>`;
  } else {
    list.innerHTML = items
      .map(
        (m) => `<li class="moment">
          <time datetime="${escapeHtml(m.date)}">${dayText(m.date)}</time>
          <div class="moment__body">
            <a class="moment__title" href="${escapeHtml(m.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(m.title)}</a>
            ${m.summary ? `<p class="moment__summary">${escapeHtml(m.summary)}</p>` : ""}
            <p class="moment__from">来自 <a href="${escapeHtml(m.friendUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(m.friend)}</a></p>
          </div>
        </li>`,
      )
      .join("");
  }
}

initCommon("moments");

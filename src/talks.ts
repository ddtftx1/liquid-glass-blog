import "./styles/fonts.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/wallpaper.css";
import "./styles/glass.css";
import "./styles/layout.css";

import { marked } from "marked";
import { escapeHtml } from "./lib/dom";
import { initCommon } from "./lib/boot";
import talksData from "./generated/talks.json";

interface Talk {
  date: string;
  tags: string[];
  html: string;
  text: string;
  /** 可选署名：不填就是博主本人；写「大肥鱼」就是它的号发的 */
  author?: string;
}

interface RemoteTalk {
  id: number;
  text: string;
  tags: string[];
  author: string;
  date: string;
}

const staticTalks = ((talksData as { talks?: Talk[] }).talks ?? []).filter((t) => t.text && t.text.trim());

/** 和构建脚本同口径：marked 转 html + 外链加 target/rel */
function renderMarkdown(text: string): string {
  return String(marked.parse(text, { gfm: true, breaks: false })).replace(
    /<a href="(https?:\/\/[^"]+)"/g,
    '<a href="$1" target="_blank" rel="noopener noreferrer"',
  );
}

/** 后台写的说说（D1，/api/talks）；取不到就当没有，不影响构建期那批 */
async function fetchRemoteTalks(): Promise<Talk[]> {
  try {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 5000);
    const res = await fetch("/api/talks", {
      credentials: "same-origin",
      headers: { accept: "application/json" },
      signal: ctrl.signal,
    });
    window.clearTimeout(timer);
    const data = (await res.json()) as { ok?: boolean; talks?: RemoteTalk[] };
    if (!res.ok || !data.ok || !Array.isArray(data.talks)) return [];
    return data.talks
      .filter((t) => t && typeof t.text === "string" && t.text.trim())
      .map((t) => ({
        date: String(t.date ?? "").trim(),
        tags: Array.isArray(t.tags) ? t.tags.map(String) : [],
        html: renderMarkdown(t.text.trim()),
        text: t.text.trim(),
        author: String(t.author ?? "").trim(),
      }));
  } catch {
    return [];
  }
}

function renderTalks(talks: Talk[]): void {
  const box = document.getElementById("talk-list");
  if (!box) return;
  if (!talks.length) {
    box.innerHTML = `<li class="talks__empty">还没有说说。</li>`;
    return;
  }
  box.innerHTML = talks
    .map((talk) => {
      const who = talk.author ? `<span class="talk__who">${escapeHtml(talk.author)}</span> · ` : "";
      const tagText = talk.tags.length ? ` · ${talk.tags.map((t) => "#" + escapeHtml(t)).join(" ")}` : "";
      return `<li class="talk">
          <p class="talk__meta">${who}<time>${escapeHtml(talk.date)}</time>${tagText}</p>
          <div class="talk__body">${talk.html}</div>
        </li>`;
    })
    .join("");
}

async function main(): Promise<void> {
  const remote = await fetchRemoteTalks();
  const merged = [...staticTalks, ...remote].sort((a, b) => b.date.localeCompare(a.date));
  renderTalks(merged);
}

initCommon("talks");
void main();

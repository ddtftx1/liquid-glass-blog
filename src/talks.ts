import "./styles/fonts.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/wallpaper.css";
import "./styles/glass.css";
import "./styles/layout.css";

import { escapeHtml } from "./lib/dom";
import { initCommon } from "./lib/boot";
import talksData from "./generated/talks.json";

interface Talk {
  date: string;
  tags: string[];
  html: string;
  text: string;
}

const talks = (talksData as { talks?: Talk[] }).talks ?? [];
const box = document.getElementById("talk-list");

if (box) {
  if (!talks.length) {
    box.innerHTML = `<li class="talks__empty">还没有说说。</li>`;
  } else {
    box.innerHTML = talks
      .map((talk) => {
        const tags = talk.tags.length
          ? `<ul class="tags">${talk.tags.map((t) => `<li class="tag">${escapeHtml(t)}</li>`).join("")}</ul>`
          : "";
        return `<li class="talk">
          <p class="talk__meta"><time>${escapeHtml(talk.date)}</time>${tags ? ` · ${talk.tags.map((t) => "#" + escapeHtml(t)).join(" ")}` : ""}</p>
          <div class="talk__body">${talk.html}</div>
        </li>`;
      })
      .join("");
  }
}

initCommon("talks");

import "./styles/fonts.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/wallpaper.css";
import "./styles/glass.css";
import "./styles/layout.css";

import { escapeHtml } from "./lib/dom";
import { initCommon } from "./lib/boot";
import musicData from "./generated/music.json";

interface Track {
  title: string;
  artist: string;
  src: string;
  note: string;
}

const tracks = (musicData as { tracks?: Track[] }).tracks ?? [];
const audio = document.getElementById("player-audio") as HTMLAudioElement | null;
const listEl = document.getElementById("playlist");
const titleEl = document.getElementById("player-title");
const artistEl = document.getElementById("player-artist");
const shuffleBtn = document.getElementById("music-shuffle");

/** 当前播放列表的顺序（打乱只改顺序，不改曲目） */
let order = tracks.map((_, i) => i);
let current = -1;

function renderList(): void {
  if (!listEl) return;
  if (!tracks.length) {
    listEl.innerHTML = `<li class="moments__empty">content/music.json 里还没有歌。</li>`;
    return;
  }
  listEl.innerHTML = order
    .map((index, position) => {
      const t = tracks[index];
      const active = index === current;
      return `<li class="track${active ? " is-current" : ""}">
        <button class="track__btn" type="button" data-index="${index}" aria-pressed="${active ? "true" : "false"}">
          <span class="track__no">${String(position + 1).padStart(2, "0")}</span>
          <span class="track__title">${escapeHtml(t.title)}</span>
          <span class="track__artist">${escapeHtml(t.artist || "未知作者")}</span>
        </button>
        ${t.note ? `<p class="track__note">${escapeHtml(t.note)}</p>` : ""}
      </li>`;
    })
    .join("");
}

function select(index: number, autoplay: boolean): void {
  const track = tracks[index];
  if (!track || !audio) return;
  current = index;
  if (titleEl) titleEl.textContent = track.title;
  if (artistEl) artistEl.textContent = track.artist || "";
  audio.src = track.src;
  renderList();
  if (autoplay) {
    audio.play().catch(() => {
      /* 浏览器拦截自动播放时，等用户再点一下播放键 */
    });
  }
}

function next(): void {
  if (!tracks.length) return;
  const position = order.indexOf(current);
  const nextIndex = order[(position + 1 + order.length) % order.length] ?? order[0];
  select(nextIndex, true);
}

listEl?.addEventListener("click", (event) => {
  const btn = (event.target as HTMLElement).closest<HTMLButtonElement>(".track__btn");
  if (!btn) return;
  const index = Number(btn.dataset.index);
  if (Number.isInteger(index) && tracks[index]) select(index, true);
});

shuffleBtn?.addEventListener("click", () => {
  order = [...order].sort(() => Math.random() - 0.5);
  renderList();
});

audio?.addEventListener("ended", next);
audio?.addEventListener("error", () => {
  if (artistEl) artistEl.textContent = "这首放不出来，可能是音源站没响应";
});

renderList();
initCommon("music");

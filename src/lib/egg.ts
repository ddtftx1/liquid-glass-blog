/**
 * 小彩蛋：大肥鱼从书页底下游过去。
 * 触发方式：键盘敲 ↑↑↓↓←→←→BA，或者 1.2 秒内连点页脚站名 5 次。
 */

const KONAMI = [
  "ArrowUp",
  "ArrowUp",
  "ArrowDown",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "ArrowLeft",
  "ArrowRight",
  "b",
  "a",
];

const WHALE_SVG = `<svg viewBox="0 0 140 64" focusable="false">
  <path d="M8 36C13 19 36 11 57 17c8 2 16 7 21 14 7-8 17-15 29-19-2 9-4 17-8 23 7 4 13 10 17 17-10-3-20-4-29-3-11 13-41 17-60 8C17 53 9 45 8 36Z" fill="currentColor"/>
  <circle cx="35" cy="26" r="3" fill="var(--wallpaper-base)"/>
  <path d="M66 46c2 5 7 8 12 8" fill="none" stroke="var(--wallpaper-base)" stroke-opacity=".35" stroke-width="2" stroke-linecap="round"/>
</svg>`;

function playWhale(): void {
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

  const whale = document.createElement("div");
  whale.className = "egg-whale";
  whale.setAttribute("aria-hidden", "true");
  whale.innerHTML = WHALE_SVG;
  document.body.appendChild(whale);

  const line = document.createElement("p");
  line.className = "egg-line panel panel--pill";
  line.setAttribute("role", "status");
  line.textContent = "书页底下有条大肥鱼游过去了。";
  document.body.appendChild(line);

  if (reduce) {
    whale.remove();
    window.setTimeout(() => line.remove(), 3200);
    return;
  }

  let cleaned = false;
  const done = (): void => {
    if (cleaned) return;
    cleaned = true;
    whale.remove();
    window.setTimeout(() => line.remove(), 800);
  };
  whale.addEventListener("animationend", done);
  window.setTimeout(done, 9000);
}

export function initEasterEgg(): void {
  try {
    console.log(
      "%c拾遗笺",
      "font-size:16px;color:#C8A27A;letter-spacing:.08em",
      "\n书页底下有条大肥鱼。↑↑↓↓←→←→BA 能把它叫出来。",
    );
  } catch {
    /* 控制台不给用就算了 */
  }

  let pos = 0;
  window.addEventListener("keydown", (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (key === KONAMI[pos]) {
      pos += 1;
      if (pos === KONAMI.length) {
        pos = 0;
        playWhale();
      }
    } else {
      pos = key === KONAMI[0] ? 1 : 0;
    }
  });

  let clicks = 0;
  let last = 0;
  document.querySelectorAll<HTMLElement>(".foot__note").forEach((el) => {
    el.addEventListener("click", () => {
      const now = Date.now();
      clicks = now - last < 1200 ? clicks + 1 : 1;
      last = now;
      if (clicks >= 5) {
        clicks = 0;
        playWhale();
      }
    });
  });
}

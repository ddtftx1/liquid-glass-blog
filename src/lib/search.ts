import { posts, postUrl } from "./posts";
import { escapeHtml } from "./dom";

interface Entry {
  slug: string;
  title: string;
  date: string;
  summary: string;
  tags: string[];
  hay: string;
}

let cached: Entry[] | null = null;

function index(): Entry[] {
  if (cached) return cached;
  cached = posts.map((p) => ({
    slug: p.slug,
    title: p.title,
    date: p.date,
    summary: p.summary,
    tags: p.tags,
    hay: [p.title, p.summary, p.tags.join(" "), p.plain ?? "", p.date].join("\n").toLowerCase(),
  }));
  return cached;
}

/** 命令面板搜索：Ctrl/⌘+K 或 / 呼出（仿 moyingyilang 的命令面板） */
export function initSearch(): void {
  if (document.getElementById("search-palette")) return;

  const dialog = document.createElement("dialog");
  dialog.id = "search-palette";
  dialog.className = "search-panel panel panel--strong";
  dialog.setAttribute("aria-label", "搜索文章");
  dialog.innerHTML = `
    <div class="search-panel__head">
      <input class="search-panel__input" id="search-input" type="search" placeholder="搜索标题、标签或正文…"
        autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="搜索文章">
      <button class="search-panel__close" type="button" data-search-close aria-label="关闭搜索">×</button>
    </div>
    <div class="search-panel__results" id="search-results" role="listbox" aria-label="搜索结果"></div>
    <p class="search-panel__hint">↑↓ 选择 · Enter 打开 · Esc 关闭 · Ctrl / ⌘ + K 或 / 呼出</p>
  `;
  document.body.appendChild(dialog);

  const input = dialog.querySelector<HTMLInputElement>("#search-input");
  const results = dialog.querySelector<HTMLDivElement>("#search-results");
  if (!input || !results) return;

  let active = 0;
  let shown: Entry[] = [];

  function query(q: string): Entry[] {
    const all = index();
    const text = q.trim().toLowerCase();
    if (!text) return all.slice(0, 8);
    const terms = text.split(/\s+/).filter(Boolean);
    const hits: Array<{ e: Entry; score: number }> = [];
    for (const e of all) {
      if (!terms.every((t) => e.hay.includes(t))) continue;
      let score = 1;
      if (e.title.toLowerCase().includes(text)) score += 10;
      if (e.tags.some((tag) => tag.toLowerCase().includes(text))) score += 5;
      if (e.summary.toLowerCase().includes(text)) score += 3;
      hits.push({ e, score });
    }
    hits.sort((a, b) => b.score - a.score || b.e.date.localeCompare(a.e.date));
    return hits.slice(0, 10).map((h) => h.e);
  }

  function render(): void {
    if (!shown.length) {
      results!.innerHTML = `<p class="search-panel__empty">没有找到相关的文章。</p>`;
      return;
    }
    results!.innerHTML = shown
      .map(
        (e, i) => `
      <a class="search-panel__item${i === active ? " is-active" : ""}" role="option" aria-selected="${i === active}"
         href="${postUrl(e.slug)}" data-index="${i}">
        <span class="search-panel__date">${escapeHtml(e.date)}</span>
        <span class="search-panel__title">${escapeHtml(e.title)}</span>
        <span class="search-panel__tags">${e.tags.map((t) => `#${escapeHtml(t)}`).join(" ")}</span>
      </a>`,
      )
      .join("");
  }

  function refresh(): void {
    shown = query(input!.value);
    active = 0;
    render();
  }

  function open(): void {
    if (dialog.open) return;
    input!.value = "";
    refresh();
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    input!.focus();
  }

  function close(): void {
    if (typeof dialog.close === "function") dialog.close();
    else dialog.removeAttribute("open");
  }

  input.addEventListener("input", refresh);

  dialog.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      active = Math.min(active + 1, Math.max(shown.length - 1, 0));
      render();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      active = Math.max(active - 1, 0);
      render();
    } else if (event.key === "Enter") {
      const pick = shown[active];
      if (pick) {
        event.preventDefault();
        window.location.href = postUrl(pick.slug);
      }
    }
  });

  results.addEventListener("click", (event) => {
    const item = (event.target as Element | null)?.closest?.(".search-panel__item");
    if (item) close();
  });

  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) close();
  });
  dialog.querySelector("[data-search-close]")?.addEventListener("click", close);

  document.querySelectorAll<HTMLElement>("[data-search-open]").forEach((el) => {
    el.addEventListener("click", open);
  });

  document.addEventListener("keydown", (event) => {
    const target = event.target as HTMLElement | null;
    const typing =
      !!target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      if (dialog.open) close();
      else open();
    } else if (event.key === "/" && !typing && !dialog.open) {
      event.preventDefault();
      open();
    }
  });
}

import { site } from "../data/site";
import {
  currentWallpaper,
  onWallpaperChange,
  refreshWallpaper,
  setWallpaperSource,
  type WallpaperState,
} from "./wallpaper/index";

/** 壁纸弹层 + 导航/dock 上的「换」按钮，所有页面共用 */
export function initWallpaperUi(): void {
  const dialog = document.getElementById("wallpaper-sheet") as HTMLDialogElement | null;
  if (!dialog) return;
  const sheet: HTMLDialogElement = dialog;

  const sourcesBox = document.getElementById("wallpaper-sources");
  const statusEl = document.getElementById("wallpaper-status");
  const creditEl = document.getElementById("wallpaper-credit");
  const nextBtn = dialog.querySelector<HTMLButtonElement>("[data-wallpaper-next]");
  const sourceButtons = new Map<string, HTMLButtonElement>();
  let busy = false;

  if (sourcesBox) {
    sourcesBox.replaceChildren();
    for (const conf of site.wallpaper.sources) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "wp-source";
      btn.textContent = conf.label;
      btn.dataset.source = conf.id;
      btn.setAttribute("aria-pressed", "false");
      btn.addEventListener("click", () => void chooseSource(conf.id));
      sourcesBox.appendChild(btn);
      sourceButtons.set(conf.id, btn);
    }
  }

  function setStatus(text: string): void {
    if (statusEl) statusEl.textContent = text;
  }

  function setBusy(next: boolean): void {
    busy = next;
    for (const btn of sourceButtons.values()) btn.disabled = next;
    if (nextBtn) nextBtn.disabled = next;
  }

  function updateCredit(state: WallpaperState | null): void {
    if (!creditEl) return;
    if (!state) {
      creditEl.textContent = "";
      return;
    }
    const parts: string[] = [];
    if (state.credit?.author) parts.push(`图：${state.credit.author}`);
    if (state.credit?.license) parts.push(state.credit.license);
    const text = parts.join(" · ");

    if (state.credit?.link) {
      const link = document.createElement("a");
      link.href = state.credit.link;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "原图";
      creditEl.replaceChildren(
        document.createTextNode(text ? `${text} · ` : ""),
        link,
      );
    } else {
      creditEl.textContent = text;
    }
  }

  function updatePressed(state: WallpaperState | null): void {
    for (const [id, btn] of sourceButtons) {
      btn.setAttribute("aria-pressed", state && id === state.source ? "true" : "false");
    }
  }

  async function chooseSource(id: string): Promise<void> {
    if (busy) return;
    setBusy(true);
    setStatus("正在换壁纸…");
    try {
      const state = await setWallpaperSource(id);
      if (state && state.provider && state.provider !== id) {
        setStatus("远程源这会儿不通，先用本地图顶上了。");
      } else {
        setStatus(state ? "" : "没换成功，先留着上一张。");
      }
    } finally {
      setBusy(false);
    }
  }

  async function next(): Promise<void> {
    if (busy) return;
    setBusy(true);
    setStatus("正在换一张…");
    try {
      const state = await refreshWallpaper();
      setStatus(state ? "" : "没换成，先留着上一张。");
    } finally {
      setBusy(false);
    }
  }

  function openSheet(): void {
    updatePressed(currentWallpaper());
    updateCredit(currentWallpaper());
    if (typeof sheet.showModal === "function") {
      if (!sheet.open) sheet.showModal();
    } else {
      sheet.setAttribute("open", "");
    }
  }

  function closeSheet(): void {
    if (typeof sheet.close === "function") sheet.close();
    else sheet.removeAttribute("open");
  }

  document.querySelectorAll<HTMLElement>("[data-wallpaper-open]").forEach((el) => {
    el.addEventListener("click", openSheet);
  });
  dialog.querySelectorAll<HTMLElement>("[data-wallpaper-close]").forEach((el) => {
    el.addEventListener("click", closeSheet);
  });
  nextBtn?.addEventListener("click", () => void next());

  // 点遮罩关闭（点击事件目标是 dialog 本身时说明点在 ::backdrop 上）
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) closeSheet();
  });

  onWallpaperChange((state) => {
    updatePressed(state);
    updateCredit(state);
  });
  updatePressed(currentWallpaper());
  updateCredit(currentWallpaper());
}

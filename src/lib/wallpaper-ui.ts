import { site, type WallpaperOrientation } from "../data/site";
import {
  allSourceIds,
  dropUnavailableSources,
  currentWallpaper,
  onWallpaperChange,
  refreshWallpaper,
  setWallpaperOrientation,
  setWallpaperSources,
  type WallpaperState,
} from "./wallpaper/index";
import { fetchAvailableSources } from "./wallpaper/meta";
import {
  AUTO_MINUTES,
  getWallpaperPrefs,
  resetWallpaperPrefs,
  setWallpaperPrefs,
} from "./wallpaper/prefs";

const ORIENTATIONS: WallpaperOrientation[] = ["landscape", "portrait", "any"];
const ORIENTATION_LABEL: Record<WallpaperOrientation, string> = {
  landscape: "横屏",
  portrait: "竖屏",
  any: "任意",
};

/** 壁纸弹层 + 导航/dock 上的「换」按钮，所有页面共用 */
export function initWallpaperUi(): void {
  const dialog = document.getElementById("wallpaper-sheet") as HTMLDialogElement | null;
  if (!dialog) return;
  const sheet: HTMLDialogElement = dialog;

  const sourcesBox = document.getElementById("wallpaper-sources");
  const orientationsBox = document.getElementById("wallpaper-orientations");
  const statusEl = document.getElementById("wallpaper-status");
  const creditEl = document.getElementById("wallpaper-credit");
  const nextBtn = dialog.querySelector<HTMLButtonElement>("[data-wallpaper-next]");
  const sourceButtons = new Map<string, HTMLButtonElement>();
  const orientationButtons = new Map<WallpaperOrientation, HTMLButtonElement>();
  const allBtn = document.createElement("button");
  let busy = false;
  /** 服务端报告不可用的源（如 unsplash 没配 key） */
  const unavailable = new Set<string>();

  function sourceLabel(id: string): string {
    return site.wallpaper.sources.find((s) => s.id === id)?.label ?? id;
  }

  function isCompatible(id: string, orientation: WallpaperOrientation): boolean {
    if (id === "local" || orientation === "any") return true;
    const allowed = site.wallpaper.sources.find((s) => s.id === id)?.orientations;
    return !allowed || allowed.includes(orientation);
  }

  if (sourcesBox) {
    sourcesBox.replaceChildren();

    allBtn.type = "button";
    allBtn.className = "wp-source wp-source--all";
    allBtn.textContent = "全选 · 完全随机";
    allBtn.title = "所有能出当前方向的源都勾上，每次随机";
    allBtn.addEventListener("click", () => void chooseAll());
    sourcesBox.appendChild(allBtn);

    for (const conf of site.wallpaper.sources) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "wp-source";
      btn.dataset.source = conf.id;
      btn.setAttribute("aria-pressed", "false");
      if (conf.note) btn.title = conf.note;
      btn.addEventListener("click", () => void toggleSource(conf.id));
      sourcesBox.appendChild(btn);
      sourceButtons.set(conf.id, btn);
    }
  }

  if (orientationsBox) {
    orientationsBox.replaceChildren();
    for (const orientation of ORIENTATIONS) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "wp-source";
      btn.textContent = ORIENTATION_LABEL[orientation];
      btn.dataset.orientation = orientation;
      btn.setAttribute("aria-pressed", "false");
      btn.addEventListener("click", () => void chooseOrientation(orientation));
      orientationsBox.appendChild(btn);
      orientationButtons.set(orientation, btn);
    }
  }

  /* ── 体验项：模糊 / 压暗 / 缓慢缩放 / 自动换 / 纯渐变 ── */
  const prefsBox = document.createElement("div");
  prefsBox.className = "wp-prefs";
  prefsBox.innerHTML = `
    <p class="wallpaper-sheet__label">效果</p>
    <div class="wp-ranges">
      <label class="wp-range"><span>模糊</span><input type="range" min="0" max="20" step="1" data-wp-range="blur" aria-label="壁纸模糊程度"><output data-wp-out="blur">0px</output></label>
      <label class="wp-range"><span>压暗</span><input type="range" min="0" max="100" step="1" data-wp-range="dim" aria-label="壁纸压暗程度"><output data-wp-out="dim">0%</output></label>
    </div>
    <div class="wp-toggles">
      <button type="button" class="wp-source" data-wp-toggle="motion" aria-pressed="false" title="像电影镜头一样，慢慢地推近">缓慢缩放</button>
      <button type="button" class="wp-source" data-wp-toggle="gradient" aria-pressed="false" title="不显示照片，只留一层跟壁纸主色走的渐变底">纯渐变</button>
    </div>
    <p class="wallpaper-sheet__label">自动换</p>
    <div class="wallpaper-sheet__sources" data-wp-auto-group role="group" aria-label="自动换壁纸间隔"></div>
    <p class="wp-prefs__foot"><button type="button" class="wp-reset" data-wp-reset>恢复默认效果</button></p>
  `;
  const actionsEl = dialog.querySelector(".wallpaper-sheet__actions");
  if (actionsEl?.parentNode) actionsEl.parentNode.insertBefore(prefsBox, actionsEl);
  else dialog.appendChild(prefsBox);

  const blurInput = prefsBox.querySelector<HTMLInputElement>('[data-wp-range="blur"]');
  const dimInput = prefsBox.querySelector<HTMLInputElement>('[data-wp-range="dim"]');
  const blurOut = prefsBox.querySelector<HTMLOutputElement>('[data-wp-out="blur"]');
  const dimOut = prefsBox.querySelector<HTMLOutputElement>('[data-wp-out="dim"]');
  const motionBtn = prefsBox.querySelector<HTMLButtonElement>('[data-wp-toggle="motion"]');
  const gradientBtn = prefsBox.querySelector<HTMLButtonElement>('[data-wp-toggle="gradient"]');
  const autoBox = prefsBox.querySelector<HTMLElement>("[data-wp-auto-group]");
  const autoButtons = new Map<number, HTMLButtonElement>();

  for (const minutes of AUTO_MINUTES) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "wp-source";
    btn.textContent = minutes === 0 ? "关" : `${minutes} 分`;
    btn.setAttribute("aria-pressed", "false");
    btn.addEventListener("click", () => {
      setWallpaperPrefs({ autoMinutes: minutes });
      syncPrefsUi();
      setStatus(minutes ? `每 ${minutes} 分钟换一张（页面开着的时候）。` : "自动换已关。");
    });
    autoBox?.appendChild(btn);
    autoButtons.set(minutes, btn);
  }

  function syncPrefsUi(): void {
    const prefs = getWallpaperPrefs();
    if (blurInput) blurInput.value = String(prefs.blur);
    if (dimInput) dimInput.value = String(prefs.dim);
    if (blurOut) blurOut.textContent = `${prefs.blur}px`;
    if (dimOut) dimOut.textContent = `${prefs.dim}%`;
    motionBtn?.setAttribute("aria-pressed", prefs.motion ? "true" : "false");
    gradientBtn?.setAttribute("aria-pressed", prefs.mode === "gradient" ? "true" : "false");
    for (const [minutes, btn] of autoButtons) {
      btn.setAttribute("aria-pressed", prefs.autoMinutes === minutes ? "true" : "false");
    }
  }

  blurInput?.addEventListener("input", () => {
    setWallpaperPrefs({ blur: Number(blurInput.value) });
    syncPrefsUi();
  });
  dimInput?.addEventListener("input", () => {
    setWallpaperPrefs({ dim: Number(dimInput.value) });
    syncPrefsUi();
  });
  motionBtn?.addEventListener("click", () => {
    const next = !getWallpaperPrefs().motion;
    setWallpaperPrefs({ motion: next });
    syncPrefsUi();
    setStatus(next ? "缓慢缩放已开：图会慢慢推近。" : "缓慢缩放已关。");
  });
  gradientBtn?.addEventListener("click", () => {
    const gradient = getWallpaperPrefs().mode !== "gradient";
    setWallpaperPrefs({ mode: gradient ? "gradient" : "image" });
    syncPrefsUi();
    setStatus(gradient ? "已切到纯渐变：不显示照片，只留渐变底。" : "已切回图片壁纸。");
  });
  prefsBox.querySelector("[data-wp-reset]")?.addEventListener("click", () => {
    resetWallpaperPrefs();
    syncPrefsUi();
    setStatus("壁纸效果已恢复默认。");
  });

  function setStatus(text: string): void {
    if (statusEl) statusEl.textContent = text;
  }

  function setBusy(next: boolean): void {
    busy = next;
    for (const btn of sourceButtons.values()) btn.disabled = next;
    for (const btn of orientationButtons.values()) btn.disabled = next;
    allBtn.disabled = next;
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
    const selected = state?.sources ?? site.wallpaper.defaultSources;
    const orientation = state?.orientation ?? site.wallpaper.defaultOrientation;

    for (const [id, btn] of sourceButtons) {
      const dead = unavailable.has(id);
      const on = selected.includes(id) && !dead;
      const ok = isCompatible(id, orientation);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      btn.classList.toggle("is-off-orientation", !ok);
      btn.classList.toggle("is-unavailable", dead);
      btn.textContent = id === "nekos" && ok ? "二次元 · 竖" : sourceLabel(id);
      btn.title =
        (site.wallpaper.sources.find((s) => s.id === id)?.note ?? "") +
        (dead ? "（服务端没配 key，现在用不了）" : "") +
        (ok ? "" : `（当前是${ORIENTATION_LABEL[orientation]}，这个源只有竖图）`);
    }
    for (const [key, btn] of orientationButtons) {
      btn.setAttribute("aria-pressed", key === orientation ? "true" : "false");
    }
    const all = allSourceIds(orientation).slice(0, 6);
    const allSelected = all.every((id) => selected.includes(id));
    allBtn.setAttribute("aria-pressed", allSelected ? "true" : "false");
    allBtn.classList.toggle("is-off-orientation", false);
  }

  function fallbackText(state: WallpaperState): string {
    const names = state.sources.filter((id) => id !== "local").map(sourceLabel).join(" / ");
    return `${names || "远程源"} 这会儿取不到图，先用本地图顶上了。`;
  }

  async function run(task: () => Promise<WallpaperState | null>, okExtra?: (state: WallpaperState) => string): Promise<void> {
    if (busy) return;
    setBusy(true);
    setStatus("正在换壁纸…");
    try {
      const state = await task();
      if (!state) {
        setStatus("没换成功，先留着上一张。");
      } else if (state.provider === "local" && !state.sources.includes("local")) {
        setStatus(fallbackText(state));
      } else {
        setStatus(okExtra ? okExtra(state) : "");
      }
    } finally {
      setBusy(false);
    }
  }

  async function toggleSource(id: string): Promise<void> {
    const cur = currentWallpaper();
    const orientation = cur?.orientation ?? site.wallpaper.defaultOrientation;
    const selected = cur?.sources ?? site.wallpaper.defaultSources;

    let nextOrientation = orientation;
    if (!isCompatible(id, orientation)) nextOrientation = "portrait"; // 这个源只有竖图

    let next: string[];
    if (selected.includes(id) && isCompatible(id, orientation)) {
      next = selected.filter((s) => s !== id);
      if (!next.length) {
        setStatus("至少留一个源。");
        return;
      }
    } else {
      next = [...new Set([...selected.filter((s) => isCompatible(s, nextOrientation)), id])];
    }

    await run(async () => {
      if (nextOrientation !== orientation) await setWallpaperOrientation(nextOrientation);
      return setWallpaperSources(next);
    }, () => (nextOrientation !== orientation ? `${sourceLabel(id)} 只有竖图，方向已经跟着切到竖屏。` : ""));
  }

  async function chooseAll(): Promise<void> {
    const cur = currentWallpaper();
    const orientation = cur?.orientation ?? site.wallpaper.defaultOrientation;
    await run(() => setWallpaperSources(allSourceIds(orientation)));
  }

  async function chooseOrientation(orientation: WallpaperOrientation): Promise<void> {
    await run(() => setWallpaperOrientation(orientation));
  }

  async function next(): Promise<void> {
    await run(() => refreshWallpaper());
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

  // 每次打开或状态变化都刷新一次勾选态
  dialog.addEventListener("toggle", () => {
    updatePressed(currentWallpaper());
    updateCredit(currentWallpaper());
  });
  onWallpaperChange((state) => {
    updatePressed(state);
    updateCredit(state);
  });
  updatePressed(currentWallpaper());
  updateCredit(currentWallpaper());

  // 服务端通了之后，把没配 key / 不可用的源标出来
  void fetchAvailableSources().then((available) => {
    const setIds = new Set(available);
    const missing: string[] = [];
    for (const conf of site.wallpaper.sources) {
      if (!setIds.has(conf.id)) {
        unavailable.add(conf.id);
        missing.push(conf.id);
      }
    }
    if (missing.length) dropUnavailableSources(missing);
    updatePressed(currentWallpaper());
  });
}

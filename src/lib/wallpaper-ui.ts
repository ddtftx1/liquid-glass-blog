import { site, type WallpaperOrientation } from "../data/site";
import { escapeHtml } from "./dom";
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
const AUTO_LABEL: Record<number, string> = {
  0: "关闭",
  5: "每 5 分钟",
  15: "每 15 分钟",
  30: "每 30 分钟",
  60: "每 1 小时",
};

function creditText(state: WallpaperState | null): string {
  if (!state) return "";
  const parts: string[] = [];
  if (state.credit?.author) parts.push(`图：${state.credit.author}`);
  if (state.credit?.license) parts.push(state.credit.license);
  return parts.join(" · ");
}

/**
 * 壁纸设置抽屉（右侧滑出）+「只看壁纸」查看器，所有页面共用。
 * 结构参考 moyingyilang.github.io 的外观设置：来源 / 方向 / 效果 / 自动更换 + 底部操作。
 */
export function initWallpaperUi(): void {
  const dialog = document.getElementById("wallpaper-sheet") as HTMLDialogElement | null;
  if (!dialog) return;
  const sheet: HTMLDialogElement = dialog;

  const sourceConfs = site.wallpaper.sources;
  sheet.innerHTML = `
    <div class="wps">
      <header class="wps__head">
        <div>
          <p class="wps__eyebrow">外观</p>
          <h2 class="wps__title" id="wallpaper-sheet-title">壁纸设置</h2>
        </div>
        <button class="wps__close" type="button" data-wallpaper-close aria-label="关闭">×</button>
      </header>
      <div class="wps__body">
        <section class="wps__group">
          <h3 class="wps__group-title">壁纸来源 <span class="wps__hint">可多选，换一张时在勾选的源里随机</span></h3>
          <div class="wps__options" data-wp-sources role="group" aria-label="壁纸来源"></div>
          <p class="wps__allrow"><button type="button" class="wps__linkbtn" data-wp-all>全选 · 完全随机</button></p>
        </section>
        <section class="wps__group">
          <h3 class="wps__group-title">方向</h3>
          <div class="wps__options" data-wp-orient role="group" aria-label="壁纸方向"></div>
        </section>
        <section class="wps__group">
          <h3 class="wps__group-title">效果</h3>
          <label class="wps__range"><span>模糊</span><input type="range" min="0" max="20" step="1" data-wp-range="blur" aria-label="壁纸模糊程度"><output data-wp-out="blur">0px</output></label>
          <label class="wps__range"><span>压暗</span><input type="range" min="0" max="100" step="1" data-wp-range="dim" aria-label="壁纸压暗程度"><output data-wp-out="dim">0%</output></label>
          <label class="wps__switch">
            <span class="wps__switch-label">缓慢缩放<small>像电影镜头一样，慢慢地推近</small></span>
            <input type="checkbox" data-wp-switch="motion">
          </label>
          <label class="wps__switch">
            <span class="wps__switch-label">纯渐变<small>不显示照片，只留一层跟壁纸主色走的渐变底</small></span>
            <input type="checkbox" data-wp-switch="gradient">
          </label>
        </section>
        <section class="wps__group">
          <h3 class="wps__group-title">自动更换</h3>
          <label class="wps__select-row">
            <span>间隔</span>
            <select class="wps__select" data-wp-auto aria-label="自动换壁纸间隔">
              ${AUTO_MINUTES.map((m) => `<option value="${m}">${AUTO_LABEL[m]}</option>`).join("")}
            </select>
          </label>
          <p class="wps__note">自动更换只在当前页面停留期间生效，不会跨访问记录。</p>
        </section>
      </div>
      <footer class="wps__foot">
        <div class="wps__actions">
          <button class="wps__btn wps__btn--accent" type="button" data-wallpaper-next>换一张壁纸</button>
          <button class="wps__btn" type="button" data-wp-view>只看壁纸</button>
          <button class="wps__btn" type="button" data-wp-reset>恢复默认</button>
        </div>
        <p class="wps__status" data-wallpaper-status role="status"></p>
        <p class="wps__credit" data-wallpaper-credit></p>
      </footer>
    </div>`;

  const sourcesBox = sheet.querySelector<HTMLElement>("[data-wp-sources]");
  const orientBox = sheet.querySelector<HTMLElement>("[data-wp-orient]");
  const statusEl = sheet.querySelector<HTMLElement>("[data-wallpaper-status]");
  const creditEl = sheet.querySelector<HTMLElement>("[data-wallpaper-credit]");
  const nextBtn = sheet.querySelector<HTMLButtonElement>("[data-wallpaper-next]");
  const allBtn = sheet.querySelector<HTMLButtonElement>("[data-wp-all]");
  const viewBtn = sheet.querySelector<HTMLButtonElement>("[data-wp-view]");
  const resetBtn = sheet.querySelector<HTMLButtonElement>("[data-wp-reset]");
  const blurInput = sheet.querySelector<HTMLInputElement>('[data-wp-range="blur"]');
  const dimInput = sheet.querySelector<HTMLInputElement>('[data-wp-range="dim"]');
  const blurOut = sheet.querySelector<HTMLOutputElement>('[data-wp-out="blur"]');
  const dimOut = sheet.querySelector<HTMLOutputElement>('[data-wp-out="dim"]');
  const motionSwitch = sheet.querySelector<HTMLInputElement>('[data-wp-switch="motion"]');
  const gradientSwitch = sheet.querySelector<HTMLInputElement>('[data-wp-switch="gradient"]');
  const autoSelect = sheet.querySelector<HTMLSelectElement>("[data-wp-auto]");

  const sourceInputs = new Map<string, HTMLInputElement>();
  const sourceRows = new Map<string, HTMLElement>();
  const orientInputs = new Map<WallpaperOrientation, HTMLInputElement>();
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

  /* ── 来源：复选框行（名称 + 说明） ── */
  if (sourcesBox) {
    sourcesBox.replaceChildren();
    for (const conf of sourceConfs) {
      const row = document.createElement("label");
      row.className = "wps__option";
      row.dataset.source = conf.id;
      const label = conf.id === "nekos" ? `${conf.label} · 竖` : conf.label;
      row.innerHTML = `<span class="wps__option-body"><span class="wps__option-label">${escapeHtml(label)}</span><span class="wps__option-desc">${escapeHtml(conf.note ?? "")}</span></span><input type="checkbox" value="${escapeHtml(conf.id)}">`;
      const input = row.querySelector<HTMLInputElement>("input");
      input?.addEventListener("change", () => void toggleSource(conf.id));
      sourcesBox.appendChild(row);
      if (input) sourceInputs.set(conf.id, input);
      sourceRows.set(conf.id, row);
    }
  }

  /* ── 方向：单选行 ── */
  if (orientBox) {
    orientBox.replaceChildren();
    for (const orientation of ORIENTATIONS) {
      const row = document.createElement("label");
      row.className = "wps__option wps__option--orient";
      row.innerHTML = `<span class="wps__option-body"><span class="wps__option-label">${ORIENTATION_LABEL[orientation]}</span></span><input type="radio" name="wps-orient" value="${orientation}">`;
      const input = row.querySelector<HTMLInputElement>("input");
      input?.addEventListener("change", () => void chooseOrientation(orientation));
      orientBox.appendChild(row);
      if (input) orientInputs.set(orientation, input);
    }
  }

  /* ── 效果 / 自动换：控件 ── */
  function syncPrefsUi(): void {
    const prefs = getWallpaperPrefs();
    if (blurInput) blurInput.value = String(prefs.blur);
    if (dimInput) dimInput.value = String(prefs.dim);
    if (blurOut) blurOut.textContent = `${prefs.blur}px`;
    if (dimOut) dimOut.textContent = `${prefs.dim}%`;
    if (motionSwitch) motionSwitch.checked = prefs.motion;
    if (gradientSwitch) gradientSwitch.checked = prefs.mode === "gradient";
    if (autoSelect) autoSelect.value = String(prefs.autoMinutes);
  }

  blurInput?.addEventListener("input", () => {
    setWallpaperPrefs({ blur: Number(blurInput.value) });
    syncPrefsUi();
  });
  dimInput?.addEventListener("input", () => {
    setWallpaperPrefs({ dim: Number(dimInput.value) });
    syncPrefsUi();
  });
  motionSwitch?.addEventListener("change", () => {
    const on = motionSwitch.checked;
    setWallpaperPrefs({ motion: on });
    setStatus(on ? "缓慢缩放已开：图会慢慢推近。" : "缓慢缩放已关。");
  });
  gradientSwitch?.addEventListener("change", () => {
    const on = gradientSwitch.checked;
    setWallpaperPrefs({ mode: on ? "gradient" : "image" });
    setStatus(on ? "已切到纯渐变：不显示照片，只留渐变底。" : "已切回图片壁纸。");
  });
  autoSelect?.addEventListener("change", () => {
    const minutes = Number(autoSelect.value) || 0;
    setWallpaperPrefs({ autoMinutes: minutes });
    setStatus(minutes ? `每 ${AUTO_LABEL[minutes]?.replace(/^每 /, "") || minutes + " 分钟"}换一张（页面开着的时候）。` : "自动换已关。");
  });
  resetBtn?.addEventListener("click", () => {
    resetWallpaperPrefs();
    syncPrefsUi();
    setStatus("壁纸效果已恢复默认。");
  });

  function setStatus(text: string): void {
    if (statusEl) statusEl.textContent = text;
  }

  function setBusy(next: boolean): void {
    busy = next;
    for (const input of sourceInputs.values()) input.disabled = next;
    for (const input of orientInputs.values()) input.disabled = next;
    if (allBtn) allBtn.disabled = next;
    if (nextBtn) nextBtn.disabled = next;
  }

  function updateCredit(state: WallpaperState | null): void {
    if (!creditEl) return;
    const text = creditText(state);
    if (state?.credit?.link) {
      const link = document.createElement("a");
      link.href = state.credit.link;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "原图";
      creditEl.replaceChildren(document.createTextNode(text ? `${text} · ` : ""), link);
    } else {
      creditEl.textContent = text;
    }
  }

  function updatePressed(state: WallpaperState | null): void {
    const selected = state?.sources ?? site.wallpaper.defaultSources;
    const orientation = state?.orientation ?? site.wallpaper.defaultOrientation;

    for (const [id, input] of sourceInputs) {
      const dead = unavailable.has(id);
      const on = selected.includes(id) && !dead;
      const ok = isCompatible(id, orientation);
      input.checked = on;
      input.disabled = busy || dead;
      const row = sourceRows.get(id);
      if (row) {
        row.classList.toggle("is-off-orientation", !ok);
        row.classList.toggle("is-unavailable", dead);
        row.title = dead ? "服务端没配 key，现在用不了" : ok ? (site.wallpaper.sources.find((s) => s.id === id)?.note ?? "") : `当前是${ORIENTATION_LABEL[orientation]}，这个源只有竖图`;
      }
    }
    for (const [key, input] of orientInputs) {
      input.checked = key === orientation;
    }
    if (allBtn) {
      const all = allSourceIds(orientation);
      allBtn.setAttribute("aria-pressed", all.every((id) => selected.includes(id)) ? "true" : "false");
    }
  }

  function fallbackText(state: WallpaperState): string {
    const names = state.sources.filter((id) => id !== "local").map(sourceLabel).join(" / ");
    return `${names || "远程源"} 这会儿取不到图，先用本地图顶上了。`;
  }

  /** 忙的时候又点了一次「换一张」：记一笔，等当前这次落地后再补一次 */
  let queuedNext = false;

  async function run(
    task: () => Promise<WallpaperState | null>,
    okExtra?: (state: WallpaperState) => string,
    opts: { queue?: boolean } = {},
  ): Promise<boolean> {
    if (busy) {
      if (opts.queue) queuedNext = true;
      return false;
    }
    setBusy(true);
    setStatus("正在换壁纸…");
    let changed = false;
    try {
      const state = await task();
      if (!state) {
        setStatus("没换成功，先留着上一张。");
      } else if (state.provider === "local" && !state.sources.includes("local")) {
        setStatus(fallbackText(state));
        changed = true;
      } else {
        setStatus(okExtra ? okExtra(state) : "");
        changed = true;
      }
    } finally {
      setBusy(false);
      updatePressed(currentWallpaper());
      if (queuedNext) {
        queuedNext = false;
        void run(() => refreshWallpaper(), undefined, { queue: true });
      }
    }
    return changed;
  }

  async function toggleSource(id: string): Promise<void> {
    const cur = currentWallpaper();
    const orientation = cur?.orientation ?? site.wallpaper.defaultOrientation;
    const selected = cur?.sources ?? site.wallpaper.defaultSources;

    let nextOrientation = orientation;
    if (!isCompatible(id, orientation)) nextOrientation = "portrait";

    let next: string[];
    if (selected.includes(id) && isCompatible(id, orientation)) {
      next = selected.filter((s) => s !== id);
      if (!next.length) {
        setStatus("至少留一个源。");
        updatePressed(cur);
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
    await run(() => refreshWallpaper(), undefined, { queue: true });
  }

  /* ── 只看壁纸：全屏查看器 ── */
  const viewer = document.createElement("div");
  viewer.className = "wpview";
  viewer.id = "wp-viewer";
  viewer.hidden = true;
  viewer.setAttribute("role", "dialog");
  viewer.setAttribute("aria-modal", "true");
  viewer.setAttribute("aria-label", "壁纸查看");
  viewer.innerHTML = `
    <img class="wpview__img" id="wp-viewer-img" alt="" decoding="async">
    <div class="wpview__foot">
      <p class="wpview__meta"><span id="wp-viewer-credit"></span><span class="wpview__size" id="wp-viewer-size"></span></p>
      <div class="wpview__bar">
        <button type="button" class="wpview__btn" data-wp-viewer-prev>上一张</button>
        <button type="button" class="wpview__btn" data-wp-viewer-next>下一张</button>
        <button type="button" class="wpview__btn wpview__btn--accent" data-wp-viewer-download>下载</button>
        <button type="button" class="wpview__btn" data-wp-viewer-close>关闭</button>
      </div>
    </div>`;
  document.body.appendChild(viewer);

  const viewerImg = viewer.querySelector<HTMLImageElement>("#wp-viewer-img");
  const viewerCredit = viewer.querySelector<HTMLElement>("#wp-viewer-credit");
  const viewerSize = viewer.querySelector<HTMLElement>("#wp-viewer-size");

  let history: WallpaperState[] = [];
  let historyIndex = -1;

  function showViewerState(state: WallpaperState | null): void {
    if (!state || !viewerImg) return;
    viewerImg.src = state.url;
    if (viewerCredit) viewerCredit.textContent = creditText(state) || "—";
    if (viewerSize) viewerSize.textContent = "";
  }

  function openViewer(): void {
    const cur = currentWallpaper();
    if (!cur) return;
    history = [cur];
    historyIndex = 0;
    viewer.hidden = false;
    document.documentElement.classList.add("wpview-open");
    showViewerState(cur);
  }

  function closeViewer(): void {
    viewer.hidden = true;
    document.documentElement.classList.remove("wpview-open");
  }

  viewerImg?.addEventListener("load", () => {
    if (viewerSize && viewerImg.naturalWidth) viewerSize.textContent = `${viewerImg.naturalWidth}×${viewerImg.naturalHeight}`;
  });
  viewer.querySelector("[data-wp-viewer-close]")?.addEventListener("click", closeViewer);
  viewer.querySelector("[data-wp-viewer-prev]")?.addEventListener("click", () => {
    if (historyIndex > 0) {
      historyIndex -= 1;
      showViewerState(history[historyIndex]);
    }
  });
  function pushHistory(state: WallpaperState): void {
    const cur = history[historyIndex];
    if (cur && (cur.id || cur.url) === (state.id || state.url)) return;
    history = history.slice(0, historyIndex + 1);
    history.push(state);
    historyIndex = history.length - 1;
  }

  viewer.querySelector("[data-wp-viewer-next]")?.addEventListener("click", () => {
    // 新图到了会通过 onWallpaperChange 自动进历史；这里只管发起
    void run(() => refreshWallpaper(), undefined, { queue: true });
  });
  viewer.querySelector("[data-wp-viewer-download]")?.addEventListener("click", () => {
    const cur = history[historyIndex];
    if (!cur) return;
    const name = `wallpaper-${cur.id || Date.now()}`;
    void fetch(cur.url)
      .then((res) => res.blob())
      .then((blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${name}.${(blob.type.split("/")[1] || "jpg").replace("jpeg", "jpg")}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
      })
      .catch(() => window.open(cur.url, "_blank", "noopener"));
  });
  viewer.addEventListener("click", (event) => {
    if (event.target === viewer) closeViewer();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !viewer.hidden) closeViewer();
  });

  /* ── 打开 / 关闭抽屉 ── */
  function openSheet(): void {
    updatePressed(currentWallpaper());
    updateCredit(currentWallpaper());
    syncPrefsUi();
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
  sheet.querySelectorAll<HTMLElement>("[data-wallpaper-close]").forEach((el) => {
    el.addEventListener("click", closeSheet);
  });
  nextBtn?.addEventListener("click", () => void next());
  allBtn?.addEventListener("click", () => void chooseAll());
  viewBtn?.addEventListener("click", () => {
    closeSheet();
    openViewer();
  });

  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) closeSheet();
  });
  dialog.addEventListener("toggle", () => {
    updatePressed(currentWallpaper());
    updateCredit(currentWallpaper());
  });
  onWallpaperChange((state) => {
    updatePressed(state);
    updateCredit(state);
    if (!viewer.hidden) {
      pushHistory(state);
      showViewerState(state);
    }
  });
  updatePressed(currentWallpaper());
  updateCredit(currentWallpaper());
  syncPrefsUi();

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

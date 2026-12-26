import { site } from "../../data/site";
import { localAdapter } from "./local";
import { createRemoteAdapter } from "./remote";
import { preload } from "./preload";
import type { Wallpaper, WallpaperAdapter, WallpaperCredit } from "./types";

const STORE_KEY = "wp";
const SHOWN_KEY = "wp:shown";
const LAST_ID_KEY = "wp:last-id";

export interface WallpaperState {
  /** 用户选择的源（偏好；失败回退时也保留，下次还会先试它） */
  source: string;
  /** 实际出图的 adapter 名（可能是兜底源） */
  provider?: string;
  tag?: string;
  url: string;
  thumb?: string;
  id?: string;
  credit?: WallpaperCredit;
  color?: string;
}

export interface ApplyWallpaperOptions {
  source?: string;
  tag?: string;
  /** true = 强制换一张（「换一张」/ 换源时用） */
  refresh?: boolean;
}

type Listener = (state: WallpaperState) => void;
const listeners = new Set<Listener>();
let current: WallpaperState | null = null;

export function onWallpaperChange(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function currentWallpaper(): WallpaperState | null {
  return current;
}

function emit(state: WallpaperState): void {
  current = state;
  for (const fn of listeners) {
    try {
      fn(state);
    } catch (err) {
      console.warn("[wallpaper] listener", err);
    }
  }
}

function sourceConf(id: string) {
  return site.wallpaper.sources.find((s) => s.id === id);
}

function makeAdapter(id: string): WallpaperAdapter {
  return id === "local" ? localAdapter : createRemoteAdapter(id);
}

function readState(): WallpaperState | null {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as Partial<WallpaperState>;
    if (!data || typeof data.source !== "string" || typeof data.url !== "string") return null;
    return data as WallpaperState;
  } catch {
    return null;
  }
}

function readPref(): { source: string; tag?: string } | null {
  const saved = readState();
  if (!saved) return null;
  if (!sourceConf(saved.source)) return null;
  return { source: saved.source, tag: saved.tag };
}

function persist(state: WallpaperState): void {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
  } catch {
    /* 隐私模式等场景写不进去，不影响当前显示 */
  }
  try {
    sessionStorage.setItem(SHOWN_KEY, state.url);
    const key = state.id || state.url;
    if (key) sessionStorage.setItem(LAST_ID_KEY, key);
  } catch {
    /* 同上 */
  }
}

function show(state: WallpaperState, instant: boolean): void {
  const img = document.querySelector<HTMLImageElement>("img[data-wallpaper]");
  const layer = img?.closest<HTMLElement>(".wallpaper-layer");
  if (!img || !layer) return;

  document.documentElement.style.setProperty("--wp-color", state.color || "#0E1014");

  if (instant) {
    // 同一会话内跨页：同一张图直接显示，不再淡入一次
    layer.classList.add("is-instant");
    img.src = state.url;
    img.alt = "";
    layer.classList.add("is-ready");
    requestAnimationFrame(() => {
      requestAnimationFrame(() => layer.classList.remove("is-instant"));
    });
    return;
  }

  layer.classList.remove("is-ready");
  img.src = state.url;
  img.alt = "";
  // 两帧之后再触发 opacity 过渡，确保 src 已经提交
  requestAnimationFrame(() => {
    requestAnimationFrame(() => layer.classList.add("is-ready"));
  });
}

/** 同源内尽量不重复上一张（最多再要一次） */
async function loadDistinct(adapter: WallpaperAdapter, tag?: string): Promise<Wallpaper> {
  const last = (() => {
    try {
      return sessionStorage.getItem(LAST_ID_KEY);
    } catch {
      return null;
    }
  })();

  let wp = await adapter.load({ tag, orientation: "landscape" });
  if (!last || (wp.id || wp.url) !== last) return wp;

  try {
    const again = await adapter.load({ tag, orientation: "landscape" });
    if ((again.id || again.url) !== last) wp = again;
  } catch {
    /* 第二次失败就用第一张 */
  }
  return wp;
}

/**
 * 应用壁纸：
 * 1) 非刷新时优先复用 localStorage 里的上一张（跨页不重新取图）；
 * 2) 否则按「首选源 → nekos 远程兜底 → 本地兜底」依次尝试；
 * 3) 每张图先 preload 再淡入，失败自动换下一个源。
 */
export async function applyWallpaper(opts: ApplyWallpaperOptions = {}): Promise<WallpaperState | null> {
  const conf = opts.source ? sourceConf(opts.source) : undefined;
  const pref = opts.source
    ? { source: opts.source, tag: opts.tag ?? conf?.tag }
    : readPref() ?? { source: site.wallpaper.defaultSource, tag: sourceConf(site.wallpaper.defaultSource)?.tag };
  const want = { source: pref.source, tag: pref.tag ?? sourceConf(pref.source)?.tag };

  if (!opts.refresh) {
    const saved = readState();
    if (saved && saved.source === want.source && saved.url) {
      try {
        await preload(saved.url, 3500);
        const state: WallpaperState = {
          ...saved,
          tag: want.tag,
          provider: saved.provider || saved.source,
        };
        show(state, sessionStorage.getItem(SHOWN_KEY) === state.url);
        persist(state);
        emit(state);
        return state;
      } catch {
        /* 上次的图失效了，往下重新取 */
      }
    }
  }

  const chain: string[] = [want.source];
  if (!chain.includes("nekos")) chain.push("nekos");
  if (!chain.includes("local")) chain.push("local");

  for (const sourceId of chain) {
    const adapter = makeAdapter(sourceId);
    const tag = sourceId === want.source ? want.tag : sourceConf(sourceId)?.tag;
    try {
      const wp = await loadDistinct(adapter, tag);
      await preload(wp.url, 8000);
      const state: WallpaperState = {
        source: want.source,
        provider: wp.source,
        tag: want.tag,
        url: wp.url,
        thumb: wp.thumb,
        id: wp.id,
        credit: wp.credit,
        color: wp.color,
      };
      show(state, sessionStorage.getItem(SHOWN_KEY) === state.url);
      persist(state);
      emit(state);
      return state;
    } catch (err) {
      console.warn("[wallpaper] 源失败：", sourceId, err);
    }
  }
  return null;
}

export async function setWallpaperSource(id: string): Promise<WallpaperState | null> {
  const conf = sourceConf(id);
  if (!conf) return null;
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({ source: id, tag: conf.tag }));
  } catch {
    /* ignore */
  }
  return applyWallpaper({ source: id, tag: conf.tag, refresh: true });
}

export async function refreshWallpaper(): Promise<WallpaperState | null> {
  const pref = readPref() ?? { source: site.wallpaper.defaultSource };
  return applyWallpaper({ source: pref.source, tag: pref.tag, refresh: true });
}

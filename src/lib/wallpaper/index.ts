import { site } from "../../data/site";
import { localAdapter } from "./local";
import { createRemoteAdapter } from "./remote";
import { preload } from "./preload";
import type { Wallpaper, WallpaperAdapter, WallpaperCredit } from "./types";
import type { WallpaperOrientation } from "../../data/site";

const STORE_KEY = "wp";
const SHOWN_KEY = "wp:shown";
const LAST_ID_KEY = "wp:last-id";
/** 最近看过的几张（最多 12 个 id）：换一张时优先避开 */
const RECENT_KEY = "wp:recent";

export type { WallpaperOrientation };

export interface WallpaperState {
  /** 用户勾选的源（可多选；点「换一张」在这些源里随机挑） */
  sources: string[];
  /** 实际出图的源（兜底时是 local） */
  provider?: string;
  orientation: WallpaperOrientation;
  url: string;
  thumb?: string;
  id?: string;
  credit?: WallpaperCredit;
  color?: string;
}

export interface ApplyWallpaperOptions {
  sources?: string[];
  orientation?: WallpaperOrientation;
  /** true = 强制换一张（「换一张」/ 换源 / 换方向时用） */
  refresh?: boolean;
}

type Listener = (state: WallpaperState) => void;
const listeners = new Set<Listener>();
let current: WallpaperState | null = null;
let generation = 0;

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

function normalizeOrientation(value: unknown): WallpaperOrientation {
  return value === "portrait" || value === "any" ? value : "landscape";
}

function compatible(id: string, orientation: WallpaperOrientation): boolean {
  if (id === "local") return true;
  const allowed = sourceConf(id)?.orientations;
  if (!allowed || orientation === "any") return true;
  return allowed.includes(orientation);
}

/** 只保留站点里存在、且能出该方向的源；空列表退回默认 */
function normalizeSources(input: unknown, orientation: WallpaperOrientation): string[] {
  const list = Array.isArray(input) ? input.filter((x): x is string => typeof x === "string") : [];
  const known = list.filter((id) => id === "local" || Boolean(sourceConf(id)));
  const usable = known.filter((id) => compatible(id, orientation));
  if (usable.length) return usable;
  const fallback = site.wallpaper.defaultSources.filter((id) => compatible(id, orientation));
  return fallback.length ? fallback : ["local"];
}

function readState(): WallpaperState | null {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as Record<string, unknown>;
    if (!data || typeof data.url !== "string") return null;

    // 旧版本存的是 { source: "nekos" }，迁移成 sources: ["nekos"]
    const orientation = normalizeOrientation(data.orientation);
    const sources = Array.isArray(data.sources)
      ? data.sources
      : typeof data.source === "string"
        ? [data.source]
        : site.wallpaper.defaultSources;

    return {
      ...(data as unknown as WallpaperState),
      sources: normalizeSources(sources, orientation),
      orientation,
    };
  } catch {
    return null;
  }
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
    if (key) {
      sessionStorage.setItem(LAST_ID_KEY, key);
      const recent = recentIds().filter((x) => x !== key);
      recent.unshift(key);
      sessionStorage.setItem(RECENT_KEY, JSON.stringify(recent.slice(0, 12)));
    }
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

function lastId(): string | null {
  try {
    return sessionStorage.getItem(LAST_ID_KEY);
  } catch {
    return null;
  }
}

function recentIds(): string[] {
  try {
    const raw = sessionStorage.getItem(RECENT_KEY);
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    if (Array.isArray(list)) return list.filter((x): x is string => typeof x === "string");
  } catch {
    /* 坏了就当没有 */
  }
  const last = lastId();
  return last ? [last] : [];
}

/** 预加载；直连失败（被墙 / 防盗链 / WebView 拦截）就退到同源图片代理 */
async function preloadOrProxy(url: string): Promise<string> {
  try {
    await preload(url, 6000);
    return url;
  } catch {
    // 走代理：nekos 的单张 PNG 有 2.5–3.7MB，本机网络 5–10 秒，超时给足
    const proxied = `${site.wallpaper.endpoint}?img=${encodeURIComponent(url)}`;
    await preload(proxied, 30000);
    return proxied;
  }
}

/** 尽量不重复上一张（最多再要一次） */
async function loadDistinct(
  adapter: WallpaperAdapter,
  orientation: WallpaperOrientation,
  tag?: string,
): Promise<Wallpaper> {
  const recent = recentIds();
  let wp = await adapter.load({ tag, orientation, exclude: recent });
  // 服务端会尽量避开 exclude；但本地源 / 老源可能不认，回来还是看过的就再要 1 次
  if (!recent.includes(wp.id || wp.url)) return wp;

  try {
    const again = await adapter.load({ tag, orientation, exclude: recent });
    if (!recent.includes(again.id || again.url)) wp = again;
  } catch {
    /* 第二次失败就用第一张 */
  }
  return wp;
}

interface Candidate {
  state: WallpaperState;
  provider: string;
}

/** 一个源：取图 → 预加载（失败走代理）→ 返回候选 */
async function attemptSource(id: string, orientation: WallpaperOrientation): Promise<Candidate> {
  const adapter = makeAdapter(id);
  const wp = await loadDistinct(adapter, orientation, sourceConf(id)?.tag);
  const url = await preloadOrProxy(wp.url);
  return {
    provider: wp.source || id,
    state: {
      sources: [],
      provider: wp.source || id,
      orientation,
      url,
      thumb: wp.thumb,
      id: wp.id,
      credit: wp.credit,
      color: wp.color,
    },
  };
}

function shuffle<T>(list: T[]): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * 多源选择：**先随机洗牌，再按顺序试**。
 * 不用「谁快谁赢」的并行竞速 —— 那样必应 / 摄影永远赢，二次元根本没机会。
 * 随机顺序保证每个勾选的源被选中的概率一样；某个源挂了就顺延到下一个。
 */
async function pickSources(
  sources: string[],
  orientation: WallpaperOrientation,
): Promise<Candidate | null> {
  for (const id of shuffle(sources)) {
    try {
      return await attemptSource(id, orientation);
    } catch (err) {
      console.warn("[wallpaper] 源失败：", id, err);
    }
  }
  return null;
}

/**
 * 应用壁纸：
 * 1) 非刷新时优先复用 localStorage 里的上一张（跨页不重新取图）；
 * 2) 刷新时把勾选的源随机排序后依次试，谁先成谁上；
 * 3) 全失败 → 本地默认图兜底。
 */
export async function applyWallpaper(opts: ApplyWallpaperOptions = {}): Promise<WallpaperState | null> {
  const saved = readState();
  const orientation = opts.orientation ?? saved?.orientation ?? site.wallpaper.defaultOrientation;
  const sources = normalizeSources(opts.sources ?? saved?.sources, orientation);
  const token = ++generation;

  if (!opts.refresh && saved) {
    const sameSet = saved.sources.join(",") === sources.join(",");
    if (sameSet && saved.orientation === orientation && saved.url) {
      try {
        await preload(saved.url, 3500);
        if (token !== generation) return current;
        const state: WallpaperState = { ...saved, sources, orientation, provider: saved.provider || saved.sources[0] };
        show(state, sessionStorage.getItem(SHOWN_KEY) === state.url);
        persist(state);
        emit(state);
        return state;
      } catch {
        /* 上次的图失效了，往下重新取 */
      }
    }
  }

  // 勾了「本地」又勾了远程源时：远程源优先（本地是兜底，不能让它每次都秒赢）
  const remote = sources.filter((id) => id !== "local");
  let result = remote.length ? await pickSources(remote, orientation) : null;

  // 勾选的源全挂了：退回本地图（并且把本地也标成当前源，方便下次直接用）
  if (!result) {
    try {
      const wp = await localAdapter.load({ orientation });
      result = {
        provider: "local",
        state: {
          sources: [],
          provider: "local",
          orientation,
          url: wp.url,
          id: wp.id,
          credit: wp.credit,
        },
      };
    } catch {
      return current;
    }
  }

  if (token !== generation) return current; // 有更新的请求先落地了，丢弃这次结果

  const state: WallpaperState = { ...result.state, sources };
  show(state, sessionStorage.getItem(SHOWN_KEY) === state.url);
  persist(state);
  emit(state);
  return state;
}

export async function setWallpaperSources(sources: string[]): Promise<WallpaperState | null> {
  const saved = readState();
  return applyWallpaper({
    sources,
    orientation: saved?.orientation,
    refresh: true,
  });
}

export async function setWallpaperOrientation(
  orientation: WallpaperOrientation,
): Promise<WallpaperState | null> {
  return applyWallpaper({ orientation: normalizeOrientation(orientation), refresh: true });
}

export async function refreshWallpaper(): Promise<WallpaperState | null> {
  const saved = readState();
  return applyWallpaper({
    sources: saved?.sources,
    orientation: saved?.orientation,
    refresh: true,
  });
}

/** 把不可用的源从当前勾选里剔除（如服务端没配 unsplash key），不重新取图 */
export function dropUnavailableSources(ids: string[]): void {
  const saved = readState();
  if (!saved) return;
  const drop = new Set(ids);
  const next = saved.sources.filter((id) => !drop.has(id));
  if (next.length === saved.sources.length) return;
  const state: WallpaperState = { ...saved, sources: normalizeSources(next, saved.orientation) };
  persist(state);
  if (current) emit(state);
}

/** 给 UI 用：当前方向下所有可用的远程源（「全选 · 完全随机」用，不含本地与需要 key 的源） */
export function allSourceIds(orientation: WallpaperOrientation): string[] {
  return site.wallpaper.sources
    .filter((s) => s.id !== "local" && !s.needsKey && compatible(s.id, orientation))
    .map((s) => s.id);
}

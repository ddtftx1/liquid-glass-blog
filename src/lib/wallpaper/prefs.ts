import { refreshWallpaper, currentWallpaper } from "./index";

/**
 * 壁纸「体验项」：模糊 / 压暗 / 缓慢缩放 / 自动换 / 纯渐变。
 * 和「选源、选方向」分开存（localStorage 的 wp:prefs），互不覆盖。
 */
export interface WallpaperPrefs {
  /** 图片模糊，0–20 px */
  blur: number;
  /** 额外压暗，0–100（0 = 不动原有亮度） */
  dim: number;
  /** Ken Burns 缓慢缩放 */
  motion: boolean;
  /** 自动更换间隔（分钟）；0 = 关，可选 5 / 15 / 30 / 60 */
  autoMinutes: number;
  /** 纯渐变：不显示图片，只留一层随壁纸主色变的渐变底 */
  mode: "image" | "gradient";
}

export const AUTO_MINUTES = [0, 5, 15, 30, 60] as const;
const KEY = "wp:prefs";
const DEFAULTS: WallpaperPrefs = { blur: 0, dim: 0, motion: false, autoMinutes: 0, mode: "image" };

let timer = 0;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));
}

function normalize(raw: unknown): WallpaperPrefs {
  const data = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const auto = Number(data.autoMinutes);
  return {
    blur: Math.round(clamp(Number(data.blur), 0, 20)),
    dim: Math.round(clamp(Number(data.dim), 0, 100)),
    motion: data.motion === true,
    autoMinutes: (AUTO_MINUTES as readonly number[]).includes(auto) ? auto : 0,
    mode: data.mode === "gradient" ? "gradient" : "image",
  };
}

export function getWallpaperPrefs(): WallpaperPrefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULTS };
    return normalize(JSON.parse(raw));
  } catch {
    return { ...DEFAULTS };
  }
}

/** 把偏好写到 <html> 上（dataset + CSS 变量），CSS 负责真正生效 */
export function applyWallpaperPrefs(prefs: WallpaperPrefs = getWallpaperPrefs()): void {
  const root = document.documentElement;
  root.dataset.wpMotion = prefs.motion ? "1" : "";
  root.dataset.wpGradient = prefs.mode === "gradient" ? "1" : "";
  root.style.setProperty("--wp-blur", `${prefs.blur}px`);
  // 1 → 0.25：压暗拉满时再乘 0.25
  root.style.setProperty("--wp-dim", String(1 - prefs.dim * 0.0075));
  // 模糊会把图片边缘虚出透明缝，略放大一点盖住
  root.style.setProperty("--wp-blur-scale", prefs.blur > 0 ? "1.05" : "1");
}

function armAuto(prefs: WallpaperPrefs): void {
  window.clearInterval(timer);
  timer = 0;
  if (!prefs.autoMinutes) return;
  timer = window.setInterval(() => {
    if (document.visibilityState !== "visible") return;
    if (getWallpaperPrefs().mode === "gradient") return;
    void refreshWallpaper();
  }, prefs.autoMinutes * 60_000);
}

export function setWallpaperPrefs(patch: Partial<WallpaperPrefs>): WallpaperPrefs {
  const next = normalize({ ...getWallpaperPrefs(), ...patch });
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* 隐私模式写不进去，本次页面内仍然生效 */
  }
  applyWallpaperPrefs(next);
  armAuto(next);
  return next;
}

export function resetWallpaperPrefs(): WallpaperPrefs {
  return setWallpaperPrefs({ ...DEFAULTS });
}

/** 启动时调用一次：恢复偏好 + 挂上自动换的定时器 */
export function initWallpaperPrefs(): void {
  const prefs = getWallpaperPrefs();
  applyWallpaperPrefs(prefs);
  armAuto(prefs);
  // 渐变模式也要跟着壁纸主色走：换底色时重新套一次
  if (prefs.mode === "gradient") {
    const state = currentWallpaper();
    if (state?.color) document.documentElement.style.setProperty("--wp-color", state.color);
  }
}

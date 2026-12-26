import { site } from "../../data/site";
import type { WallpaperAdapter, WallpaperQuery, WallpaperCredit } from "./types";

interface ApiResponse {
  ok?: boolean;
  error?: string;
  source?: string;
  url?: string;
  thumb?: string;
  id?: string;
  color?: string;
  credit?: WallpaperCredit;
}

/**
 * 远程壁纸 adapter：统一走后端 /api/wallpaper（同源或 VITE_WALLPAPER_ENDPOINT）。
 * 前端不接触任何第三方 key，也永远只带 sfw=1。
 */
export function createRemoteAdapter(source: string): WallpaperAdapter {
  return {
    name: source,
    async load(query: WallpaperQuery = {}) {
      const q = new URLSearchParams({ source, sfw: "1" });
      if (query.tag) q.set("tag", query.tag);
      if (query.orientation && query.orientation !== "any") q.set("orientation", query.orientation);

      const ctrl = new AbortController();
      const timer = window.setTimeout(() => ctrl.abort(), 8000);
      try {
        const res = await fetch(`${site.wallpaper.endpoint}?${q.toString()}`, {
          signal: ctrl.signal,
          headers: { accept: "application/json" },
        });
        const data = (await res.json()) as ApiResponse;
        if (!data.ok || !data.url) throw new Error(data.error || "wallpaper_failed");
        return {
          source,
          url: data.url,
          thumb: data.thumb,
          id: data.id,
          credit: data.credit,
          color: data.color,
        };
      } finally {
        window.clearTimeout(timer);
      }
    },
  };
}

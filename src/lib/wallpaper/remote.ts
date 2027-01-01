import { site } from "../../data/site";
import type { WallpaperAdapter, WallpaperQuery, WallpaperCredit } from "./types";

interface ApiResponse {
  ok?: boolean;
  error?: string;
  source?: string;
  provider?: string;
  url?: string;
  thumb?: string;
  id?: string;
  color?: string;
  credit?: WallpaperCredit;
}

/**
 * 远程壁纸 adapter：统一走后端 /api/wallpaper（同源或 VITE_WALLPAPER_ENDPOINT）。
 * 前端不接触任何第三方 key，也永远只带 sfw=1。
 * source 传 "random" 时，服务端会在可用源里随机挑一个，用 provider 告诉前端实际是谁。
 */
export function createRemoteAdapter(source: string): WallpaperAdapter {
  return {
    name: source,
    async load(query: WallpaperQuery = {}) {
      const q = new URLSearchParams({ source, sfw: "1" });
      if (query.tag) q.set("tag", query.tag);
      if (query.orientation && query.orientation !== "any") q.set("orientation", query.orientation);
      if (query.exclude && query.exclude.length) q.set("exclude", query.exclude.slice(0, 12).join(","));

      const ctrl = new AbortController();
      const timer = window.setTimeout(() => ctrl.abort(), 10000);
      try {
        const res = await fetch(`${site.wallpaper.endpoint}?${q.toString()}`, {
          signal: ctrl.signal,
          headers: { accept: "application/json" },
          cache: "no-store",
        });
        const data = (await res.json()) as ApiResponse;
        if (!data.ok || !data.url) throw new Error(data.error || "wallpaper_failed");
        return {
          source: data.provider || data.source || source,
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

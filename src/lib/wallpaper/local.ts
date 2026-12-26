import { site } from "../../data/site";
import type { WallpaperAdapter } from "./types";

const LAST_KEY = "wp:last-local";

/** 本地默认壁纸：随机挑一张，尽量不重复上一张。永远可用，是链条里的最后一环。 */
export const localAdapter: WallpaperAdapter = {
  name: "local",
  async load() {
    const list = site.wallpaper.local;
    const last = sessionStorage.getItem(LAST_KEY);
    const pool = list.length > 1 ? list.filter((u) => u !== last) : list;
    const url = pool[Math.floor(Math.random() * pool.length)] ?? list[0];
    sessionStorage.setItem(LAST_KEY, url);
    return {
      source: "local",
      url,
      id: url,
      credit: { author: "本地默认壁纸", license: "站点素材" },
    };
  },
};

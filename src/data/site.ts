export type WallpaperOrientation = "landscape" | "portrait" | "any";

export interface WallpaperSourceConf {
  id: string;
  label: string;
  tag?: string;
  /** 只能出某个方向的源写在这里（如 nekos 只有竖图）；不写表示横竖都行 */
  orientations?: WallpaperOrientation[];
  /** 需要在服务端配 key 才能用（如 unsplash）；没配时 UI 会标灰、也不进「全选」 */
  needsKey?: boolean;
  /** 弹层里鼠标悬停 / 长按的说明 */
  note?: string;
}

export interface SiteConfig {
  name: string;
  description: string;
  comments: { server: string; site: string };
  wallpaper: {
    endpoint: string;
    local: string[];
    sources: WallpaperSourceConf[];
    /** 首次进站默认勾选的源（可多选） */
    defaultSources: string[];
    defaultOrientation: WallpaperOrientation;
  };
}

export const site: SiteConfig = {
  name: "拾遗笺",
  description: "一人一鱼的书房：读书、排版、慢下来。",
  comments: {
    server: import.meta.env.VITE_COMMENTS_SERVER || "",
    site: import.meta.env.VITE_COMMENTS_SITE || "拾遗笺",
  },
  wallpaper: {
    endpoint: import.meta.env.VITE_WALLPAPER_ENDPOINT || "/api/wallpaper",
    local: [
      "/wallpapers/default-01.svg",
      "/wallpapers/default-02.svg",
      "/wallpapers/default-03.svg",
    ],
    // 弹层里按这个顺序显示；可以多选，点「换一张」时在勾选的源里随机挑。
    // api/wallpaper.ts 里这些都支持（想删哪个删一行即可）。
    sources: [
      { id: "local", label: "本地", note: "站点自带的默认图，离线可用" },
      { id: "bing", label: "必应每日", note: "必应首页每日壁纸，横竖都有" },
      { id: "picsum", label: "摄影随机", note: "Lorem Picsum 的 Unsplash 摄影图，横竖都有" },
      { id: "nekos", label: "二次元 · nekos", tag: "waifu", orientations: ["portrait"], note: "nekos.best，只有竖图" },
      { id: "nekosapi", label: "二次元 · nekosapi", note: "nekosapi.com 的 rating=safe 图，横竖都有" },
      { id: "alcy", label: "二次元 · alcy", note: "t.alcy.cc 随机二次元壁纸，横竖都有" },
      { id: "wallhaven", label: "Wallhaven", note: "Wallhaven SFW（purity=100），横竖都有" },
      { id: "unsplash", label: "Unsplash", needsKey: true, note: "需要服务端配置 UNSPLASH_ACCESS_KEY" },
    ],
    defaultSources: ["bing", "picsum"],
    defaultOrientation: "landscape",
  },
};

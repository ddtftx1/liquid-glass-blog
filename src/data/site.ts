export interface WallpaperSourceConf {
  id: string;
  label: string;
  tag?: string;
}

export interface SiteConfig {
  name: string;
  description: string;
  comments: { server: string; site: string };
  wallpaper: {
    endpoint: string;
    local: string[];
    sources: WallpaperSourceConf[];
    defaultSource: string;
  };
}

export const site: SiteConfig = {
  name: "拾笺",
  description: "一个人的书房：读书、排版、慢下来。",
  comments: {
    server: import.meta.env.VITE_COMMENTS_SERVER || "",
    site: import.meta.env.VITE_COMMENTS_SITE || "拾笺",
  },
  wallpaper: {
    endpoint: import.meta.env.VITE_WALLPAPER_ENDPOINT || "/api/wallpaper",
    local: [
      "/wallpapers/default-01.svg",
      "/wallpapers/default-02.svg",
      "/wallpapers/default-03.svg",
    ],
    // 默认只启用「本地 + 一个远程源（nekos.best）」。
    // 想加 Wallhaven / Unsplash，往这里加一行即可（api/wallpaper.ts 已支持）。
    sources: [
      { id: "local", label: "本地" },
      { id: "nekos", label: "二次元", tag: "waifu" },
    ],
    defaultSource: "local",
  },
};

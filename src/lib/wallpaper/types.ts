export interface WallpaperCredit {
  author?: string;
  link?: string;
  license?: string;
}

export interface Wallpaper {
  source: string;
  url: string;
  thumb?: string;
  id?: string;
  credit?: WallpaperCredit;
  color?: string;
}

export interface WallpaperQuery {
  tag?: string;
  orientation?: "landscape" | "portrait" | "any";
  /** 最近看过的 id：源里还有别的就尽量不重复 */
  exclude?: string[];
}

export interface WallpaperAdapter {
  readonly name: string;
  load(query?: WallpaperQuery): Promise<Wallpaper>;
}

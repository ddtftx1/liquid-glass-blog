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
}

export interface WallpaperAdapter {
  readonly name: string;
  load(query?: WallpaperQuery): Promise<Wallpaper>;
}

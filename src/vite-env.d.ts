/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_COMMENTS_SERVER?: string;
  readonly VITE_COMMENTS_SITE?: string;
  readonly VITE_WALLPAPER_ENDPOINT?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

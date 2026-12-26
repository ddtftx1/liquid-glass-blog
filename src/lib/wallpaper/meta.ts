import { site } from "../../data/site";

export interface RemoteMeta {
  ok?: boolean;
  sources?: string[];
}

let cache: Promise<string[]> | null = null;

/** 问一下服务端：现在哪些源能用（unsplash 没配 key 时会被排除） */
export function fetchAvailableSources(): Promise<string[]> {
  if (cache) return cache;
  cache = (async () => {
    try {
      const res = await fetch(`${site.wallpaper.endpoint}?meta=1`, {
        headers: { accept: "application/json" },
      });
      const data = (await res.json()) as RemoteMeta;
      if (data.ok && Array.isArray(data.sources) && data.sources.length) return data.sources;
    } catch {
      /* 拿不到就认为全都可用，交给后面的失败兜底处理 */
    }
    return site.wallpaper.sources.map((s) => s.id);
  })();
  return cache;
}

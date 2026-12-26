/**
 * Cloudflare Pages Function：/api/wallpaper → 共用 api/wallpaper.ts
 *
 * Pages 的 Functions 路由由文件名决定：functions/api/wallpaper.ts → /api/wallpaper
 * 处理器同时兼容 Vercel 的 (req, res) 与 Web Request → Response 两种调用方式；
 * 这里直接把 Pages 的 context.request 传进去，拿 Web Response 原样返回。
 */
import wallpaperHandler from "../../api/wallpaper";

interface PagesContext {
  request: Request;
}

export async function onRequest(context: PagesContext): Promise<Response> {
  const result = await wallpaperHandler(context.request);
  return result as Response;
}

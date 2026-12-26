import { defineConfig, type Plugin } from "vite";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));

/**
 * 本地 dev 时把 /api/wallpaper 交给同一个 serverless 处理器执行，
 * 这样 `npm run dev` 不用装 vercel CLI 也能测壁纸代理。
 */
function wallpaperDevApi(): Plugin {
  return {
    name: "wallpaper-dev-api",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url || !req.url.startsWith("/api/wallpaper")) return next();
        try {
          const mod = await server.ssrLoadModule("/api/wallpaper.ts");
          const handler = mod.default as (request: Request) => Promise<Response>;
          const url = new URL(req.url, "http://localhost");
          const response = await handler(new Request(url));
          res.statusCode = response.status;
          response.headers.forEach((value, key) => res.setHeader(key, value));
          // 二进制（?img= 代理回来的图）必须走 arrayBuffer，用 text() 会把字节搞坏
          const type = response.headers.get("content-type") || "";
          if (type.startsWith("image/")) {
            res.end(Buffer.from(await response.arrayBuffer()));
          } else {
            res.end(await response.text());
          }
        } catch (err) {
          res.statusCode = 500;
          res.setHeader("content-type", "application/json; charset=utf-8");
          res.end(JSON.stringify({ ok: false, error: "dev_api_error" }));
          console.error("[wallpaper-dev]", err);
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [wallpaperDevApi()],
  server: { host: true, port: 5173 },
  build: {
    target: "es2022",
    rollupOptions: {
      input: {
        index: path.resolve(root, "index.html"),
        post: path.resolve(root, "post.html"),
        about: path.resolve(root, "about.html"),
        archive: path.resolve(root, "archive.html"),
        tags: path.resolve(root, "tags.html"),
        talks: path.resolve(root, "talks.html"),
        friends: path.resolve(root, "friends.html"),
        moments: path.resolve(root, "moments.html"),
        music: path.resolve(root, "music.html"),
        stats: path.resolve(root, "stats.html"),
        guestbook: path.resolve(root, "guestbook.html"),
        login: path.resolve(root, "login.html"),
        admin: path.resolve(root, "admin.html"),
        notfound: path.resolve(root, "404.html"),
      },
    },
  },
});

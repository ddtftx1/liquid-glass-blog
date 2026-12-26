import { site } from "../data/site";
import { initCommentLimits } from "./comment-limits";

let scriptPromise: Promise<void> | null = null;

function loadArtalkScript(): Promise<void> {
  if (window.Artalk) return Promise.resolve();
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "/vendor/artalk/Artalk.js";
    script.async = true;
    script.dataset.artalk = "1";
    script.onload = () => resolve();
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error("artalk_script_failed"));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

function showFallback(container: HTMLElement, text: string): void {
  const p = document.createElement("p");
  p.className = "comments__empty";
  p.textContent = text;
  container.replaceChildren(p);
}

/**
 * 挂载 Artalk 评论区：
 * - 滚动到评论区附近才加载 230KB 的 Artalk.js（IntersectionObserver 懒加载）
 * - pageKey 用相对路径，换域名不丢历史评论
 * - 后端地址 / 站点名全部来自 src/data/site.ts
 */
export function mountComments(slug: string, title: string): void {
  const section = document.getElementById("comments");
  const container = document.getElementById("artalk-comments");
  if (!section || !container) return;

  const server = site.comments.server;
  if (!server) {
    showFallback(container, "评论服务还没接上：在 .env 里填 VITE_COMMENTS_SERVER 后重新构建。");
    return;
  }

  let started = false;
  const start = async (): Promise<void> => {
    if (started) return;
    started = true;
    try {
      await loadArtalkScript();
      const Artalk = window.Artalk;
      if (!Artalk) throw new Error("artalk_missing");
      Artalk.init({
        el: "#artalk-comments",
        server,
        site: site.comments.site,
        pageKey: `/post.html?slug=${encodeURIComponent(slug)}`,
        pageTitle: title,
        darkMode: true,
        locale: "zh-CN",
      });
      initCommentLimits(container);
    } catch (err) {
      console.warn("[comments]", err);
      showFallback(container, "评论加载失败，刷新一下再试试。");
    }
  };

  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          io.disconnect();
          void start();
        }
      },
      { rootMargin: "400px 0px" },
    );
    io.observe(section);
  } else {
    void start();
  }
}

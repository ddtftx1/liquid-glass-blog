import { lockOverscroll } from "./overscroll";

export type PageKey =
  | "home"
  | "post"
  | "about"
  | "archive"
  | "tags"
  | "talks"
  | "friends"
  | "moments"
  | "music"
  | "stats"
  | "guestbook"
  | "login"
  | "admin"
  | "notfound";

function navLink(href: string, label: string, key: string): string {
  return `<a class="sidebar__link" href="${href}" data-nav="${key}">${label}</a>`;
}

/** 侧边栏：所有页面入口 + 换壁纸 / 账户 / 后台（窄屏不再挤顶栏和页脚） */
function initSidebar(page: PageKey): void {
  if (document.getElementById("sidebar")) return;
  const next = encodeURIComponent(window.location.pathname + window.location.search);

  const wrap = document.createElement("div");
  wrap.className = "sidebar";
  wrap.id = "sidebar";
  wrap.hidden = true;
  wrap.innerHTML = `
    <div class="sidebar__scrim" data-sidebar-close></div>
    <aside class="sidebar__panel" role="dialog" aria-modal="true" aria-label="菜单">
      <header class="sidebar__head">
        <p class="sidebar__eyebrow">菜单</p>
        <button class="sidebar__close" type="button" data-sidebar-close aria-label="关闭">×</button>
      </header>
      <div class="sidebar__body">
        <p class="sidebar__label">页面</p>
        <nav class="sidebar__group" aria-label="页面">
          ${navLink("/", "文章", "home")}
          ${navLink("/archive.html", "归档", "archive")}
          ${navLink("/tags.html", "标签", "tags")}
          ${navLink("/talks.html", "说说", "talks")}
          ${navLink("/friends.html", "友链", "friends")}
          ${navLink("/about.html", "关于", "about")}
        </nav>
        <p class="sidebar__label">更多</p>
        <nav class="sidebar__group" aria-label="更多">
          <a class="sidebar__link" href="/feed.xml">订阅</a>
          <a class="sidebar__link" href="/moments.html">朋友圈</a>
          <a class="sidebar__link" href="/music.html">音乐</a>
          <a class="sidebar__link" href="/stats.html">统计</a>
          <a class="sidebar__link" href="/guestbook.html">留言</a>
          <a class="sidebar__link" href="https://www.travellings.cn/go.html" target="_blank" rel="noopener noreferrer">开往</a>
        </nav>
        <p class="sidebar__label">功能</p>
        <div class="sidebar__group">
          <button class="sidebar__link" type="button" data-wallpaper-open>换壁纸</button>
          <a class="sidebar__link" data-sidebar-account href="/login?next=${next}">登录 / 账号</a>
          <a class="sidebar__link" data-sidebar-admin href="/admin.html" hidden>后台</a>
        </div>
      </div>
    </aside>`;

  document.body.appendChild(wrap);

  const navKey = page === "post" || page === "notfound" ? "home" : page;
  wrap.querySelectorAll<HTMLAnchorElement>(".sidebar__link[data-nav]").forEach((a) => {
    if (a.dataset.nav === navKey) a.setAttribute("aria-current", "page");
  });

  const open = (): void => {
    wrap.hidden = false;
    document.documentElement.classList.add("sidebar-open");
  };
  const close = (): void => {
    wrap.hidden = true;
    document.documentElement.classList.remove("sidebar-open");
  };

  document.querySelectorAll<HTMLElement>("[data-sidebar-open]").forEach((btn) => {
    btn.addEventListener("click", open);
  });
  wrap.querySelectorAll<HTMLElement>("[data-sidebar-close]").forEach((el) => {
    el.addEventListener("click", close);
  });
  wrap.querySelector("[data-wallpaper-open]")?.addEventListener("click", close);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !wrap.hidden) close();
  });

  void fetch("/api/auth", { credentials: "same-origin", headers: { accept: "application/json" } })
    .then((res) => (res.ok ? res.json() : null))
    .then((data: { ok?: boolean; user?: { name?: string; role?: string } | null } | null) => {
      if (!data || !data.ok || !data.user) return;
      const acc = wrap.querySelector<HTMLAnchorElement>("[data-sidebar-account]");
      if (acc) {
        acc.textContent = `账号 · ${data.user.name || ""}`;
        acc.href = "/login";
      }
      if (data.user.role === "admin") {
        const adm = wrap.querySelector<HTMLElement>("[data-sidebar-admin]");
        if (adm) adm.hidden = false;
      }
    })
    .catch(() => undefined);
}

/** 所有页面共用的外壳小逻辑：导航高亮、侧边栏、dock 的「评」显隐、锁越界回弹 */
export function initShell(page: PageKey): void {
  lockOverscroll();
  initSidebar(page);

  const navKey = page === "post" || page === "notfound" ? "home" : page;
  document.querySelectorAll<HTMLAnchorElement>('.nav__links a[data-nav]').forEach((a) => {
    if (a.dataset.nav === navKey) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });

  if (!document.getElementById("comments")) {
    document.querySelectorAll<HTMLElement>("[data-dock-comments]").forEach((el) => {
      el.hidden = true;
    });
  }
}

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

/* ── 刊头（参照 upxuu.com 的 banner）：站名 + 打字机，大部分页面顶栏下都有 ── */
const MASTHEAD_SKIP: PageKey[] = ["login", "admin", "notfound"];
const MASTHEAD_LINES = ["I am AdroitHare8579", "DeepSleep", "I am 蓝色大肥鱼"];

function initTypewriter(el: HTMLElement | null): void {
  if (!el) return;
  let reduced = false;
  try {
    reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    /* ignore */
  }
  if (reduced) {
    el.textContent = MASTHEAD_LINES[0];
    return;
  }
  let ti = 0;
  let i = 0;
  let dir: 1 | -1 = 1;
  const tick = (): void => {
    const text = MASTHEAD_LINES[ti];
    if (dir > 0) {
      i++;
      el.textContent = text.slice(0, i);
      if (i >= text.length) {
        dir = -1;
        window.setTimeout(tick, 2200);
        return;
      }
      window.setTimeout(tick, 80);
    } else {
      i--;
      el.textContent = text.slice(0, i);
      if (i <= 0) {
        dir = 1;
        ti = (ti + 1) % MASTHEAD_LINES.length;
        window.setTimeout(tick, 350);
        return;
      }
      window.setTimeout(tick, 40);
    }
  };
  el.textContent = "";
  window.setTimeout(tick, 500);
}

function initMasthead(page: PageKey): void {
  if (MASTHEAD_SKIP.includes(page)) return;
  if (document.querySelector(".masthead")) return;
  const main = document.querySelector("main");
  if (!main || !main.parentNode) return;

  const sec = document.createElement("section");
  sec.className = "masthead";
  sec.setAttribute("aria-label", "刊头");
  sec.innerHTML = `
    <div class="masthead__inner panel panel--strong panel--panel" data-panel>
      <p class="masthead__kicker">一人一鱼的书房</p>
      <p class="masthead__title">拾遗笺</p>
      <p class="masthead__type" aria-label="${MASTHEAD_LINES.join(" / ")}">
        <span class="masthead__typed" data-typewriter aria-hidden="true">${MASTHEAD_LINES[0]}</span><span class="masthead__caret" aria-hidden="true"></span>
      </p>
    </div>`;
  main.parentNode.insertBefore(sec, main);
  initTypewriter(sec.querySelector<HTMLElement>("[data-typewriter]"));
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
    <aside class="sidebar__panel panel panel--strong" role="dialog" aria-modal="true" aria-label="菜单">
      <header class="sidebar__head">
        <div class="sidebar__who">
          <img class="sidebar__avatar" src="https://avatars.githubusercontent.com/u/308030053?v=4" alt="" width="36" height="36" loading="lazy" onerror="this.onerror=null;this.src='/avatar.svg'">
          <div>
            <p class="sidebar__name">AdroitHare8579</p>
            <p class="sidebar__eyebrow">一人一鱼的书房</p>
          </div>
        </div>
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

  const panel = wrap.querySelector<HTMLElement>(".sidebar__panel");
  const toggles = document.querySelectorAll<HTMLElement>("[data-sidebar-open]");
  const setExpanded = (on: boolean): void => {
    toggles.forEach((btn) => btn.setAttribute("aria-expanded", on ? "true" : "false"));
  };
  const open = (): void => {
    wrap.hidden = false;
    if (panel) panel.scrollTop = 0; // 每次打开都从顶部开始（不然会停在上次滑到的位置）
    document.documentElement.classList.add("sidebar-open");
    setExpanded(true);
  };
  const close = (): void => {
    wrap.hidden = true;
    document.documentElement.classList.remove("sidebar-open");
    setExpanded(false);
  };

  // 再点一次「侧栏」按钮 = 收起（浮层的常规行为）
  toggles.forEach((btn) => {
    btn.setAttribute("aria-expanded", "false");
    btn.setAttribute("aria-controls", "sidebar");
    btn.addEventListener("click", () => {
      if (wrap.hidden) open();
      else close();
    });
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
  document.body.dataset.page = page;
  lockOverscroll();
  initSidebar(page);
  initMasthead(page);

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

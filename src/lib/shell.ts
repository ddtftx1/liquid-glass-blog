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
  | "notfound";

/** 导航里的「登录 / 账号」入口：没登录显示「登录」，登录了显示「账号」 */
function initAccountNav(): void {
  const links = document.querySelector<HTMLElement>(".nav__links");
  if (!links) return;
  let a = links.querySelector<HTMLAnchorElement>("[data-nav-account]");
  if (!a) {
    a = document.createElement("a");
    a.dataset.navAccount = "";
    a.dataset.nav = "login";
    links.appendChild(a);
  }
  const onLoginPage = window.location.pathname.startsWith("/login");
  a.textContent = "登录";
  a.title = "登录 / 账号";
  a.href = onLoginPage
    ? "/login"
    : `/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;

  void fetch("/api/auth", { credentials: "same-origin", headers: { accept: "application/json" } })
    .then((res) => (res.ok ? res.json() : null))
    .then((data: { ok?: boolean; user?: { name?: string } | null } | null) => {
      if (!data || !data.ok) return;
      if (data.user && data.user.name) {
        a!.textContent = "账号";
        a!.title = `已登录：${data.user.name}`;
      }
    })
    .catch(() => undefined);
}

/** 所有页面共用的外壳小逻辑：导航高亮、dock 的「评」显隐、锁越界回弹 */
export function initShell(page: PageKey): void {
  lockOverscroll();
  initAccountNav();

  const navKey = page === "post" || page === "notfound" ? "home" : page;
  document.querySelectorAll<HTMLAnchorElement>(".nav__links a[data-nav]").forEach((a) => {
    if (a.dataset.nav === navKey) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });

  if (!document.getElementById("comments")) {
    document.querySelectorAll<HTMLElement>("[data-dock-comments]").forEach((el) => {
      el.hidden = true;
    });
  }
}

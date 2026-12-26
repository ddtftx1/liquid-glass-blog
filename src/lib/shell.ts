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
  | "notfound";

/** 所有页面共用的外壳小逻辑：导航高亮、dock 的「评」显隐、锁越界回弹 */
export function initShell(page: PageKey): void {
  lockOverscroll();

  const navKey = page === "post" || page === "notfound" ? "home" : page === "moments" ? "friends" : page;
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

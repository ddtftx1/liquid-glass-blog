import { lockOverscroll } from "./overscroll";

/** 所有页面共用的外壳小逻辑：导航高亮、dock 的「评」显隐、锁越界回弹 */
export function initShell(page: "home" | "about" | "post"): void {
  lockOverscroll();

  const navKey = page === "about" ? "about" : "home";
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

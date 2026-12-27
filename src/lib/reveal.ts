/**
 * 滚动驱动入场（照 upxuu.com 的做法）：
 *  - html.rv-ready 时，[data-reveal]（文字块：淡入 + 上移 + 去模糊）
 *  - [data-reveal-card]（卡片：淡入 + 上移 + 轻微缩放，弹簧缓动）
 *  - IntersectionObserver 进视口就播；首屏波次有交错延迟，滚动触发的为 0 延迟
 *  - 可循环：完全滚出视口就把 .rv-in 摘掉，下次再滚进来重新播
 * 只动 opacity / transform / filter，不改布局（不偏移原 UI）。
 */
const CARD_SELECTORS = [
  ".list__item",
  ".archive__year",
  ".tag-sec",
  ".talk",
  ".friend",
  ".moment",
  ".track",
  ".stats-block",
  ".svc__item",
];
const TEXT_SELECTORS = ["main > *"];

let booted = false;

function revealNow(el: HTMLElement, delayMs: number): void {
  el.style.setProperty("--rv-delay", `${delayMs}ms`);
  el.classList.add("rv-in");
  if (typeof el.animate !== "function") return;
  const isCard = el.hasAttribute("data-reveal-card");
  const spring = "cubic-bezier(0.34, 1.56, 0.64, 1)";
  el.animate(
    isCard
      ? [
          { opacity: 0, transform: "translateY(25px) scale(0.96)" },
          { opacity: 1, transform: "none" },
        ]
      : [
          { opacity: 0, transform: "translateY(12px)", filter: "blur(3px)" },
          { opacity: 1, transform: "none", filter: "blur(0px)" },
        ],
    { duration: 450, delay: delayMs, easing: spring, fill: "backwards" },
  );
}

export function initReveal(): void {
  if (booted) return;
  booted = true;
  let reduced = false;
  try {
    reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    /* ignore */
  }
  if (reduced || !("IntersectionObserver" in window)) return;
  document.documentElement.classList.add("rv-ready");

  let waveDone = false;
  const io = new IntersectionObserver(
    (entries) => {
      let batch = 0;
      for (const en of entries) {
        const el = en.target as HTMLElement;
        if (en.isIntersecting) {
          if (el.classList.contains("rv-in")) continue;
          revealNow(el, waveDone ? 0 : Math.min(batch * 60, 300));
          batch++;
        } else {
          // 完全滚出视口 → 复位；下次滚回来重新播（循环）
          el.classList.remove("rv-in");
        }
      }
      waveDone = true;
    },
    { rootMargin: "0px", threshold: 0 },
  );

  const seen = new WeakSet<HTMLElement>();

  const scan = (): void => {
    for (const sel of TEXT_SELECTORS) {
      document.querySelectorAll<HTMLElement>(sel).forEach((el) => {
        if (!el.hasAttribute("data-reveal") && !el.hasAttribute("data-reveal-card")) el.setAttribute("data-reveal", "");
      });
    }
    for (const sel of CARD_SELECTORS) {
      document.querySelectorAll<HTMLElement>(sel).forEach((el) => {
        if (!el.hasAttribute("data-reveal") && !el.hasAttribute("data-reveal-card")) el.setAttribute("data-reveal-card", "");
      });
    }
    document.querySelectorAll<HTMLElement>("[data-reveal]:not(.rv-in),[data-reveal-card]:not(.rv-in)").forEach((el) => {
      if (seen.has(el)) return;
      seen.add(el);
      io.observe(el);
    });
  };

  scan();
  let queued = false;
  const mo = new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      scan();
    });
  });
  mo.observe(document.body, { childList: true, subtree: true });
}

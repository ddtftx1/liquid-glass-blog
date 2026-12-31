import { escapeHtml } from "./dom";

/** 文章页的增强：本页目录、阅读进度条、图片灯箱、代码块复制 */
export function initPostExtras(body: HTMLElement): void {
  initToc(body);
  initProgress();
  initLightbox(body);
  initCodeCopy(body);
}

function tocHtml(headings: HTMLHeadingElement[]): string {
  return `
    <p class="toc__title">本页目录</p>
    <ol class="toc__list">
      ${headings
        .map(
          (h) =>
            `<li class="toc__item toc__item--${h.tagName.toLowerCase()}"><a href="#${h.id}">${escapeHtml(h.textContent ?? "")}</a></li>`,
        )
        .join("")}
    </ol>`;
}

function initToc(body: HTMLElement): void {
  const box = document.getElementById("post-toc");
  const aside = document.getElementById("post-toc-aside");
  const headings = Array.from(body.querySelectorAll<HTMLHeadingElement>("h2, h3"));
  headings.forEach((h, i) => {
    if (!h.id) h.id = `sec-${i + 1}`;
  });

  const hasToc = headings.length >= 2;
  if (box) {
    if (hasToc) {
      box.innerHTML = tocHtml(headings);
      box.hidden = false;
    } else {
      box.hidden = true;
    }
  }
  if (aside) {
    if (hasToc) {
      aside.innerHTML = tocHtml(headings);
      aside.hidden = false;
    } else {
      aside.hidden = true;
    }
  }
}

function initProgress(): void {
  const bar = document.createElement("div");
  bar.className = "read-progress";
  bar.setAttribute("aria-hidden", "true");
  document.body.appendChild(bar);

  let ticking = false;
  const update = (): void => {
    ticking = false;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const ratio = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    bar.style.transform = `scaleX(${ratio})`;
  };
  const onScroll = (): void => {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(update);
    }
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  update();
}

function initLightbox(body: HTMLElement): void {
  const images = Array.from(body.querySelectorAll<HTMLImageElement>("img"));
  if (!images.length) return;

  const dialog = document.createElement("dialog");
  dialog.className = "lightbox";
  dialog.setAttribute("aria-label", "查看大图");
  dialog.innerHTML = `<img class="lightbox__img" alt="" decoding="async">`;
  document.body.appendChild(dialog);

  const big = dialog.querySelector<HTMLImageElement>(".lightbox__img");
  if (!big) return;

  for (const img of images) {
    img.classList.add("is-zoomable");
    img.addEventListener("click", () => {
      big.src = img.currentSrc || img.src;
      big.alt = img.alt || "";
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
    });
  }

  dialog.addEventListener("click", () => {
    if (typeof dialog.close === "function") dialog.close();
    else dialog.removeAttribute("open");
  });
}

function initCodeCopy(body: HTMLElement): void {
  for (const pre of Array.from(body.querySelectorAll<HTMLPreElement>("pre"))) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "code-copy";
    btn.textContent = "复制";
    btn.addEventListener("click", async () => {
      const text = pre.querySelector("code")?.textContent ?? pre.textContent ?? "";
      try {
        await navigator.clipboard.writeText(text);
        btn.textContent = "已复制";
      } catch {
        btn.textContent = "复制失败";
      }
      window.setTimeout(() => {
        btn.textContent = "复制";
      }, 1500);
    });
    pre.appendChild(btn);
  }
}

/** 深浅色主题：初始值由 /theme-boot.js 写进 <html data-theme>，这里只负责切换和记忆 */
const KEY = "theme";

type Theme = "light" | "dark";

function currentTheme(): Theme {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

export function initTheme(): void {
  const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-theme-toggle]"));

  const render = (): void => {
    const t = currentTheme();
    for (const btn of buttons) {
      btn.textContent = t === "light" ? "明" : "暗";
      btn.title = t === "light" ? "现在是亮色，点击切到暗色" : "现在是暗色，点击切到亮色";
      btn.setAttribute("aria-pressed", t === "light" ? "true" : "false");
    }
  };

  for (const btn of buttons) {
    btn.addEventListener("click", () => {
      const next: Theme = currentTheme() === "light" ? "dark" : "light";
      document.documentElement.dataset.theme = next;
      try {
        localStorage.setItem(KEY, next);
      } catch {
        /* 隐身模式之类写不了 localStorage 也没关系 */
      }
      render();
    });
  }

  // 没手动选过主题时，跟着系统走
  try {
    if (!localStorage.getItem(KEY) && window.matchMedia) {
      window.matchMedia("(prefers-color-scheme: light)").addEventListener?.("change", (event) => {
        document.documentElement.dataset.theme = event.matches ? "light" : "dark";
        render();
      });
    }
  } catch {
    /* ignore */
  }

  render();
}

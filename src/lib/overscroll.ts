/**
 * 锁住越界回弹（overscroll bounce）。
 *
 * CSS 已经设了 `overscroll-behavior-y: none`，但部分浏览器（尤其 Edge / 旧 WebView）
 * 仍会在页面到顶时把整页「往下拉一截」——这时 fixed 的壁纸层也会跟着被拉伸变形。
 * 这里再补一道 JS 保险：在页面顶部还继续往下拉时阻止 touchmove 的默认行为。
 */
export function lockOverscroll(): void {
  let startY = 0;
  let locked = false;

  const isAtTop = (): boolean => {
    const el = document.scrollingElement || document.documentElement;
    return (el?.scrollTop ?? 0) <= 0;
  };

  document.addEventListener(
    "touchstart",
    (event) => {
      locked = false;
      if (event.touches.length !== 1) return;
      // 弹层/评论编辑器/侧边栏抽屉/侧栏等自己会滚动的区域不拦
      const target = event.target as Element | null;
      if (target?.closest("dialog, .atk-layer-wrap, .sidebar, .side, textarea, input, select")) {
        locked = true;
        return;
      }
      startY = event.touches[0].clientY;
    },
    { passive: true },
  );

  document.addEventListener(
    "touchmove",
    (event) => {
      if (locked || event.touches.length !== 1) return;
      const dy = event.touches[0].clientY - startY;
      if (dy > 0 && isAtTop() && event.cancelable) {
        event.preventDefault();
      }
    },
    { passive: false },
  );
}

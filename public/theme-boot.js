/* 首屏前定好深浅主题（防闪烁）：localStorage 有记录用记录，没有就跟系统 */
(function () {
  try {
    var t = localStorage.getItem("theme");
    if (t !== "light" && t !== "dark") {
      t = window.matchMedia && matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
    }
    document.documentElement.dataset.theme = t;
  } catch (e) {
    document.documentElement.dataset.theme = "dark";
  }

  /* 壁纸效果也提前套上：模糊 / 压暗 / 缩放 / 渐变，避免首屏闪一下原图 */
  try {
    var raw = localStorage.getItem("wp:prefs");
    var p = raw ? JSON.parse(raw) : null;
    if (p && typeof p === "object") {
      var blur = Math.max(0, Math.min(20, Number(p.blur) || 0));
      var dim = Math.max(0, Math.min(100, Number(p.dim) || 0));
      var root = document.documentElement;
      root.style.setProperty("--wp-blur", blur + "px");
      root.style.setProperty("--wp-dim", String(1 - dim * 0.0075));
      root.style.setProperty("--wp-blur-scale", blur > 0 ? "1.05" : "1");
      if (p.motion === true) root.dataset.wpMotion = "1";
      if (p.mode === "gradient") root.dataset.wpGradient = "1";
    }
  } catch (e) {
    /* 偏好坏了就当没有 */
  }
})();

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

/* 纪念日：整站变黑白 + 右下角提示（要加减日子就改下面这张表） */
(function () {
  var MEMORIAL = [
    { md: "05-12", title: "汶川大地震纪念日", line: "逝者安息 · 生者奋进" },
    { md: "07-07", title: "七七事变纪念日", line: "勿忘国耻 · 警钟长鸣" },
    { md: "09-03", title: "中国人民抗日战争胜利纪念日", line: "铭记历史 · 缅怀先烈" },
    { md: "09-18", title: "九一八事变纪念日", line: "勿忘国耻 · 警钟长鸣" },
    { md: "09-30", title: "烈士纪念日", line: "人民英雄 · 永垂不朽" },
    { md: "10-25", title: "抗美援朝纪念日", line: "铭记伟大胜利 · 捍卫和平正义" },
    { md: "12-13", title: "南京大屠杀死难者国家公祭日", line: "勿忘国耻 · 警钟长鸣" }
  ];

  function todayMemorial() {
    var d = new Date();
    var md = ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
    for (var i = 0; i < MEMORIAL.length; i++) {
      if (MEMORIAL[i].md === md) return MEMORIAL[i];
    }
    return null;
  }

  var day = todayMemorial();
  if (!day) return;

  // 根元素上加 filter（规范里根元素豁免「filter 会生成 fixed 包含块」这条，fixed 的导航 / dock 不会坏）
  try {
    document.documentElement.classList.add("memorial-gray");
  } catch (e) {
    /* 忽略 */
  }

  function showNotice() {
    if (document.getElementById("memorial-note")) return;
    try {
      if (sessionStorage.getItem("memorial-note-closed") === "1") return;
    } catch (e) {
      /* 隐私模式 */
    }
    var box = document.createElement("div");
    box.id = "memorial-note";
    box.className = "memorial-note";
    box.setAttribute("role", "note");

    var title = document.createElement("p");
    title.className = "memorial-note__title";
    title.textContent = "今天是" + day.title;

    var line = document.createElement("p");
    line.className = "memorial-note__line";
    line.textContent = day.line;

    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "memorial-note__close";
    btn.setAttribute("aria-label", "关闭提示");
    btn.textContent = "×";
    btn.addEventListener("click", function () {
      box.remove();
      try {
        sessionStorage.setItem("memorial-note-closed", "1");
      } catch (e) {
        /* 忽略 */
      }
    });

    box.appendChild(title);
    box.appendChild(line);
    box.appendChild(btn);
    (document.body || document.documentElement).appendChild(box);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", showNotice);
  } else {
    showNotice();
  }
})();

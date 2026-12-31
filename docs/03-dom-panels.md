# 03 · 三层 UI 的 DOM 结构与悬浮面板清单

> 核心约束：**面板数量 ≤ 6（桌面）/ ≤ 4（移动）**。面板之间必须留空隙，露出壁纸。

## 1. 全局骨架（所有页面共用）

```html
<body>
  <!-- L3 壁纸层 -->
  <div class="wallpaper-layer" aria-hidden="true">
    <img class="wallpaper-layer__img" data-wallpaper alt="" decoding="async">
    <div class="wallpaper-layer__scrim"></div>
  </div>

  <!-- L2 顶部导航胶囊 -->
  <header class="nav panel panel--pill" data-panel>
    <a class="nav__brand" href="/">拾遗笺</a>
    <nav class="nav__links" aria-label="主导航">
      <a href="/" aria-current="page">文章</a>
      <a href="/archive.html">归档</a>
      <a href="/tags.html">标签</a>
      <a href="/talks.html">说说</a>
      <a href="/friends.html">友链</a>
      <a href="/about.html">关于</a>
    </nav>
    <button class="nav__theme" type="button" data-theme-toggle aria-label="切换深浅色">暗</button>
  </header>

  <!-- L1/L2 主内容 -->
  <main class="main" id="main">
    <!-- 页面各自内容 -->
  </main>

  <!-- L1 页脚（非玻璃面板）：站点信息 + 订阅 / 换壁纸入口 -->
  <footer class="foot">
    <p class="foot__note">拾遗笺 · 一人一鱼的书房</p>
    <p class="foot__links">
      <a class="foot__link" href="/feed.xml">订阅</a>
      <span class="foot__sep" aria-hidden="true">·</span>
      <button class="foot__link" type="button" data-wallpaper-open aria-haspopup="dialog">换壁纸</button>
    </p>
  </footer>

  <!-- L2 底部 dock -->
  <nav class="dock panel panel--pill" aria-label="快捷操作">
    <a class="dock__item" href="#top" aria-label="回到顶部">↑</a>
    <a class="dock__item" href="#comments" aria-label="跳到评论">评</a>
    <button class="dock__item dock__item--text" data-search-open aria-label="搜索文章">搜</button>
    <button class="dock__item dock__item--text" data-wallpaper-open aria-label="切换壁纸">壁纸</button>
  </nav>

  <!-- L2 弹层（默认隐藏，打开时才计入可见面板） -->
  <dialog class="wallpaper-sheet panel panel--strong" id="wallpaper-sheet">
    <!-- 壁纸源切换：本地 / 二次元 / 通用 -->
  </dialog>

  <script type="module" src="/src/main.ts"></script>
</body>
```

## 2. 首页 DOM（index.html）

```html
<main class="main" id="main">
  <!-- 面板 2：首篇（最大的一张玻璃卡） -->
  <article class="hero panel panel--strong" data-panel>
    <p class="meta">2026-12-24 · 7 分钟 · 读书</p>
    <h1 class="hero__title"><a href="/post.html?slug=yu-pian-ji">雨天的书房</a></h1>
    <p class="hero__lead">摘要两行……</p>
    <a class="hero__more" href="/post.html?slug=yu-pian-ji">继续读</a>
  </article>

  <!-- 面板 3：列表容器（一个面板，里面是若干行——行本身不是面板） -->
  <section class="list panel" data-panel aria-label="全部文章">
    <ol class="list__items">
      <li class="list__item">
        <time datetime="2026-12-18">2026-12-18</time>
        <h2><a href="/post.html?slug=zao-chen-de-cha">早晨的茶</a></h2>
        <p class="list__lead">摘要……</p>
        <ul class="tags"><li class="tag">日常</li></ul>
      </li>
      <!-- 更多行：靠 1px 细线分隔，不各套卡片 -->
    </ol>
  </section>

  <!-- 面板 4/5/6：侧栏（三张各自悬浮的独立卡片，照 upxuu.com；卡间留 20px 缝露出壁纸）
       桌面 sticky 在右列；<1024px 堆在列表下面。.side 只是纵向排列的容器，本身不是面板。 -->
  <aside class="side" id="side" aria-label="侧栏">
    <section class="side__card panel" data-panel aria-label="作者名片">
      <div class="side__who">头像 + AdroitHare8579 + 一句话 + GitHub / 邮箱 / 订阅 / 源码</div>
    </section>
    <section class="side__card panel" data-panel>
      <h2 class="side__title">创作日历</h2>
      <div id="side-cal">…日历（有文章的日期带点，点日期看当天文章，可翻月）…</div>
    </section>
    <section class="side__card panel" data-panel>
      <h2 class="side__title">归档目录</h2>
      <div id="side-arch">…按年月折叠的文章列表…</div>
    </section>
  </aside>
</main>
```

首页可见面板数：**导航 + 刊头 + 首篇 + 列表 + 侧栏 3 张卡 + dock = 8（桌面）/ 7（移动，dock 隐藏）**。
> 侧栏拆成 3 张卡是照 upxuu.com 的「悬浮卡片」样式做的，面板数因此超出本文档原先的 ≤6 上限 —— 是有意的取舍：3 张卡都是小面积、总模糊面积和原来一块大面板相当，实测滚动不掉帧。若以后觉得掉帧，优先合并「日历 + 归档」两张。

### 布局（CSS Grid）

```
桌面 ≥1024px：
  ┌──────────── 导航胶囊 720px 居中 ────────────┐
  │    主列 760px        │   侧栏 260px        │  gap 28
  │    hero               │                    │
  │    list               │   side（sticky）    │
  └────────────────────────────────────────────┘
  ┌──────── 底部 dock 居中 ────────┐
移动 <1024px：单列，侧栏堆到文章列表下面（和 upxuu 一样，不再隐藏）。

.grid {
  display: grid;
  grid-template-columns: minmax(0, 760px) 260px;
  gap: var(--gap-layout);
  justify-content: center;
  width: min(760px + 260px + 28px, calc(100% - 32px));
  margin-inline: auto;
}
```

## 3. 文章页 DOM（post.html）

```html
<main class="main main--post" id="main">
  <!-- 面板 2：正文大面板（唯一的大玻璃；正文内衬更实的半透明底） -->
  <article class="post panel panel--strong panel--panel" data-panel>
    <header class="post__head">
      <p class="meta"><time datetime="2026-12-24">2026-12-24</time> · 7 分钟</p>
      <h1 class="post__title">雨天的书房</h1>
      <ul class="tags"><li class="tag">读书</li><li class="tag">书房</li></ul>
    </header>

    <div class="post__body" style="background: var(--surface-in-panel)">
      <!-- 构建期渲染好的 HTML -->
      <p>……</p>
      <blockquote>……</blockquote>
      <pre><code>……</code></pre>
      <figure>
        <img src="…" alt="…">
        <figcaption>图注</figcaption>
      </figure>
    </div>

    <nav class="post__siblings" aria-label="上一篇与下一篇">
      <a class="sibling" href="/post.html?slug=…"><span>上一篇</span>早晨的茶</a>
      <a class="sibling" href="/post.html?slug=…"><span>下一篇</span>一人一鱼的书房</a>
    </nav>
  </article>

  <!-- 面板 3：评论区外层（Artalk 在内部渲染；评论本身不再加玻璃） -->
  <section class="comments panel" data-panel id="comments" aria-label="评论">
    <h2 class="comments__title">评论</h2>
    <div id="artalk-comments"></div>
  </section>
</main>
```

文章页面板数：**导航 + 正文 + 评论区 + dock = 4**（不开弹层）。

### 正文排版要点（中文优先）

```css
.post__body {
  max-width: var(--w-read);
  margin-inline: auto;
  line-height: var(--lh-body);
  font-size: var(--fs-body);
  letter-spacing: 0.01em;      /* 中文正文轻微加距 */
  text-align: start;           /* 不做两端对齐（中文会拉出大空洞） */
}
.post__body p + p { margin-top: 1.1em; }
.post__body blockquote {
  margin: 1.8em 0;
  padding: 0.2em 0 0.2em 1.1em;
  border-left: 2px solid var(--accent);
  color: var(--text-1);
  background: var(--surface-input);
  border-radius: 0 var(--r-input) var(--r-input) 0;
}
.post__body figure { margin: 2em 0; }
.post__body figcaption { font-size: var(--fs-small); color: var(--text-2); margin-top: .6em; }
.post__body pre {
  background: var(--surface-code);
  border: var(--glass-border-weak);
  border-radius: var(--r-code);
  padding: 1em 1.1em;
  overflow-x: auto;
  font-family: var(--font-mono);
  font-size: 14px;
  line-height: 1.6;
}
.post__body :not(pre) > code {
  background: var(--surface-code);
  border-radius: 6px;
  padding: .12em .4em;
  font-size: .92em;
}
```

## 4. 关于页 DOM（about.html）

```html
<main class="main main--about" id="main">
  <!-- 面板 2：一块简洁玻璃面板 -->
  <section class="about panel panel--strong panel--panel" data-panel>
    <h1>关于</h1>
    <p>……</p>
    <p class="about__weak">联系方式 / 站点说明</p>
  </section>
</main>
```

## 5. 悬浮面板清单（单一事实来源）

| # | 面板 | 选择器 | 页面 | 圆角 | 变体 | 桌面 | 移动 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 顶部导航胶囊 | `.nav.panel` | 全部 | pill | 默认 | ✅ | ✅ |
| 2 | 首篇卡片 | `.hero.panel` | 首页 | card | strong | ✅ | ✅ |
| 3 | 文章列表容器 | `.list.panel` | 首页 | card | 默认 | ✅ | ✅ |
| 4 | 侧栏 · 作者名片 | `.side__card.panel` | 首页 | card | 默认 | ✅ | ✅（堆在列表下） |
| 4b | 侧栏 · 创作日历 | `.side__card.panel` | 首页 | card | 默认 | ✅ | ✅ |
| 4c | 侧栏 · 归档目录 | `.side__card.panel` | 首页 | card | 默认 | ✅ | ✅ |
| 5 | 文章正文大面板 | `.post.panel` | 文章页 | panel | strong | ✅ | ✅ |
| 6 | 评论区外层 | `.comments.panel` | 文章页 | card | 默认 | ✅ | ✅ |
| 7 | 关于面板 | `.about.panel` | 关于页 | panel | strong | ✅ | ✅ |
| 8 | 底部 dock | `.dock.panel` | 全部 | pill | 默认 | ✅ | ✅（缩小） |
| 9 | 壁纸弹层 | `.wallpaper-sheet.panel` | 按需 | panel | strong | 打开时 | 打开时 |
| 10 | 侧栏菜单浮层 | `.sidebar__panel.panel.panel--strong` | 全部（点「侧栏」时） | card | strong | 打开时 | 打开时 |

**首页可见面板数：导航 + 刊头 + 首篇 + 列表 + 侧栏 3 张卡 + dock = 8（桌面）/ 7（移动，dock 隐藏）**；文章页 4（桌面 ≥1280 再加左右栏共 4 张侧栏卡），关于页 3。

**文章页左右栏（≥1280px）**：`.main--post` 变成三栏 `260px minmax(0,1fr) 260px`，grid-template-areas 为 `"left post right" / "left comments right"`。左栏 = 作者名片 + 创作日历（`#side-cal`，`initSideWidgets()`）；右栏 = 本页目录（`#post-toc-aside`，`initToc()` 同步填充，面板内那份 `#post-toc` 在桌面上 `display:none`）+ 归档目录（`#side-arch`）。<1280 两侧藏起来、正文回 760 单列。左侧栏、右侧栏都是 `.side` + `.side__card.panel` 同一套（不动颜色、不新造面板）。
（侧栏照 upxuu 拆成 3 张悬浮卡是有意超出原 ≤6 上限，见上面说明。）

**侧栏菜单浮层**（`#sidebar`，`src/lib/shell.ts` 的 `initSidebar()`）：不是全屏抽屉，而是 `position: fixed` 紧贴「侧栏」按钮下方的小玻璃卡（`width: min(300px, calc(100vw - 32px))`、`max-height` 按视口限高、内部 `overflow-y:auto`）；`.sidebar__scrim` 是透明点击层（只负责点外面关闭，不压暗页面）；按钮改成 toggle（再点收起），`aria-expanded` 同步；打开时 `<html>` 挂 `.sidebar-open`。

### 绝不允许加 `.panel` 的东西

- 列表里的每一条文章行（用 `border-top: 1px solid var(--line-weak)` 分隔）
- 侧栏卡片内部的每个块（日历格、归档条目、链接），只有卡片外层是 `.panel`
- 评论列表里的每条评论、每条回复（用 `--surface-input` + 1px 边框 + 无 blur）
- 标签、徽章、按钮（用 `--accent-weak`/`--glass-bg` + 1px 边框 + 无 blur）
- 输入框（用 `--surface-input` + 1px 边框 + 无 blur）
- 正文里的引用、代码块、图片（见上面样式，都不带 backdrop-filter）

## 6. 降级与性能

### 6.1 `@supports not (backdrop-filter: blur(1px))`

```css
@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  :root { --glass-fallback: 1; }
  .panel {
    background: var(--glass-fallback-bg);
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
  }
  .panel--strong { background: var(--glass-fallback-bg-strong); }
  /* 降级时保留边框和阴影，视觉上仍是"玻璃片"，只是磨砂换成实底 */
}
```

### 6.2 `prefers-reduced-transparency: reduce`

```css
@media (prefers-reduced-transparency: reduce) {
  .panel {
    background: var(--glass-fallback-bg-strong);
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
  }
  .panel::before, .panel::after { display: none; }
}
```

### 6.3 移动端（`max-width: 767px`）

```css
@media (max-width: 767px) {
  :root {
    --glass-blur: 14px;
    --glass-saturate: 150%;
    --s-7: 20px;            /* 卡片 gap 收紧 */
  }
  .side { display: none; }    /* 减少面板 */
  .dock { display: none; }    /* 移动端隐藏 dock；换壁纸入口在页脚（订阅 · 换壁纸） */
}
```

> 移动端选择：**隐藏 dock，换壁纸入口留在页脚**（所有页面都有「订阅 · 换壁纸」），面板数 = 3。
>
> 另有手机端性能降级（`glass.css` 末尾）：`@media (max-width: 767px)` 下 `main .panel` 关掉 `backdrop-filter`、改用 `--glass-fallback-bg-strong` 实底、`::before` 的 `mix-blend-mode` 改回 `normal`。低端机（Unisoc T616 这类）上，几千像素高的长文面板每帧重算 blur 太慢，浏览器只能按瓦片补帧（滚动时先空一块、再一块块补上）；固定不动的导航 / dock / 浮层照旧保留磨砂。

### 6.4 动效降级

```css
@media (prefers-reduced-motion: reduce) {
  .wallpaper-layer__img { transition: none; }
  * { animation-duration: .01ms !important; }
}
```

### 6.5 浏览器支持与实现细节

- `backdrop-filter` 需 `-webkit-` 前缀（iOS Safari 15+ 支持 unprefixed，但加上更稳）。
- **不要**在 `::before`/`::after` 上加 `backdrop-filter`，会叠加两次模糊并掉帧。
- 面板数量多于 6 时，性能会从"流畅"变"滑动掉帧"—— 这是硬上限，不是建议。
- `mix-blend-mode: screen` 只用在 `::before` 的小面积高光上，不要整面板。
- 不要 `filter: url()`（会扭曲文字并破坏 `position: fixed` 包含块）。

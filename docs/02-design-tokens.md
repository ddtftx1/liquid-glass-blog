# 02 · Design Token 表

全部以 CSS 变量落在 `src/styles/tokens.css`，`@media` 降级只在 media query 里改同名变量，不写第二套颜色。

## 1. 颜色

### 1.1 文字（暖白系，不是纯白）

| Token | 值 | 用途 |
| --- | --- | --- |
| `--text-1` | `rgba(245, 242, 234, .95)` | 正文、标题 |
| `--text-2` | `rgba(245, 242, 234, .68)` | 日期、摘要、图注、次要说明 |
| `--text-3` | `rgba(245, 242, 234, .46)` | 弱提示、占位符、脚注编号 |
| `--text-disabled` | `rgba(245, 242, 234, .3)` | 禁用态 |
| `--accent` | `#C8A27A` | **全站唯一点缀色**：链接下划线、当前导航项、徽章、焦点环 |
| `--accent-weak` | `rgba(200, 162, 122, .16)` | 点缀色的极淡底（标签、置顶胶囊底） |
| `--accent-ink` | `rgba(28, 22, 16, .9)` | 点缀色底上的文字（保证对比度） |

> 不用蓝紫，不用绿色/红色功能性颜色做装饰；错误态只在表单校验时用 `--danger`。

### 1.2 玻璃面板（L2）

| Token | 值 | 用途 |
| --- | --- | --- |
| `--glass-bg` | `linear-gradient(135deg, rgba(255,255,255,.10), rgba(255,255,255,.04))` | 所有玻璃面板底色 |
| `--glass-bg-strong` | `linear-gradient(135deg, rgba(255,255,255,.14), rgba(255,255,255,.06))` | 正文大面板、弹层 |
| `--glass-border` | `1px solid rgba(255,255,255,.28)` | 面板描边 |
| `--glass-border-weak` | `1px solid rgba(255,255,255,.14)` | 列表分隔、评论内卡片 |
| `--glass-blur` | `22px` | backdrop blur（移动端 14px） |
| `--glass-saturate` | `180%` | backdrop saturate（移动端 150%） |
| `--glass-brightness` | `1.08` | backdrop brightness |
| `--glass-shadow` | `0 18px 50px -12px rgba(0,0,0,.35)` | 外阴影 |
| `--glass-inset-hi` | `inset 0 1px 0 rgba(255,255,255,.55)` | 顶部厚边高光 |
| `--glass-inset-lo` | `inset 0 -1px 0 rgba(0,0,0,.18)` | 底部暗边 |
| `--glass-inset-l` | `inset 1px 0 0 rgba(255,255,255,.22)` | 左侧高光 |
| `--glass-inset-r` | `inset -1px 0 0 rgba(255,255,255,.12)` | 右侧高光 |
| `--glass-edge-warm` | `1px 0 0 rgba(255,190,120,.10)` | 极淡色散边缘（可选，默认开） |
| `--glass-edge-cool` | `-1px 0 0 rgba(120,170,255,.10)` | 极淡色散边缘（可选，默认开） |
| `--glass-fallback-bg` | `rgba(20, 22, 28, .72)` | 不支持 backdrop-filter 时的实底 |
| `--glass-fallback-bg-strong` | `rgba(20, 22, 28, .86)` | 正文区降级实底 |

### 1.3 壁纸层（L3）

| Token | 值 | 用途 |
| --- | --- | --- |
| `--wallpaper-base` | `#0E1014` | 页面最底/图未加载时的纯色 |
| `--wallpaper-filter` | `saturate(.85) brightness(.62)` | 壁纸统一压暗降饱和 |
| `--wallpaper-scrim` | `radial-gradient(120% 90% at 50% 0%, rgba(8,10,14,.10) 0%, rgba(8,10,14,.55) 70%, rgba(8,10,14,.78) 100%)` | 径向遮罩，压边保中心 |
| `--wallpaper-scrim-linear` | `linear-gradient(180deg, rgba(8,10,14,.35) 0%, rgba(8,10,14,.15) 40%, rgba(8,10,14,.6) 100%)` | 线性遮罩，保顶部导航与底部 dock 可读 |
| `--wallpaper-fade` | `600ms` | 淡入时长 |
| `--wallpaper-ease` | `cubic-bezier(.22,.61,.36,1)` | 淡入曲线 |

### 1.4 内容底色（面板内的"实"层）

| Token | 值 | 用途 |
| --- | --- | --- |
| `--surface-in-panel` | `rgba(15, 17, 21, .45)` | 正文阅读区内衬、代码块 |
| `--surface-code` | `rgba(10, 12, 16, .55)` | 代码块底色 |
| `--surface-input` | `rgba(15, 17, 21, .32)` | 输入框（评论框） |
| `--line-weak` | `rgba(255, 255, 255, .10)` | 列表项分隔线 |
| `--line-strong` | `rgba(255, 255, 255, .18)` | 强调分隔 |
| `--danger` | `#E5726B` | 仅错误提示 |

### 1.5 对比度自检（WCAG AA，正文目标 ≥ 4.5:1）

- `--text-1` 落在最坏情况（玻璃 + 压暗壁纸 `#3A3A3A` 估算）≈ 8.9:1 ✅
- `--text-2` 同上 ≈ 5.0:1 ✅（仅用于 ≥16px 或非关键信息）
- `--text-3` 只是提示，不承载信息 ✅
- `--accent` `#C8A27A` 在深底上 ≈ 6.1:1 ✅
- 点缀色**不做正文色**；正文永远走 `--text-1`。

## 2. 字体

| Token | 值 | 说明 |
| --- | --- | --- |
| `--font-serif` | `"Source Han Serif SC", "Noto Serif SC", "Songti SC", Georgia, serif` | 标题（中文优先） |
| `--font-sans` | `"Source Han Sans SC", "Noto Sans SC", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif` | 正文、UI |
| `--font-mono` | `"JetBrains Mono", "SFMono-Regular", Consolas, monospace` | 代码、日期数字（可选） |

### 2.1 字阶（桌面 → 移动用 clamp）

| Token | 桌面 | 移动(≈375px) | 用途 |
| --- | --- | --- | --- |
| `--fs-display` | `clamp(38px, 5.2vw, 56px)` | 38px | 首篇标题、文章页 H1 |
| `--fs-h2` | `28px` | `24px` | 文章 H2 |
| `--fs-h3` | `22px` | `20px` | 文章 H3、列表标题 |
| `--fs-lead` | `18px` | `17px` | 摘要、导语 |
| `--fs-body` | `17px` | `16.5px` | 正文 |
| `--fs-small` | `14px` | `13.5px` | 日期、标签、图注 |
| `--fs-caption` | `12.5px` | `12px` | 声明、页脚 |
| `--fs-nav` | `15px` | `14.5px` | 导航胶囊 |

### 2.2 行高与节奏

| Token | 值 | 说明 |
| --- | --- | --- |
| `--lh-tight` | `1.18` | 大标题 |
| `--lh-snug` | `1.35` | 小标题 |
| `--lh-body` | `1.75` | 正文（硬要求） |
| `--lh-ui` | `1.5` | 导航、按钮 |
| `--tracking-tight` | `-0.01em` | 中文大标题不要负太多 |
| `--tracking-wide` | `0.08em` | 全大写/小标签字距 |
| `--measure` | `44em` | 正文最大行宽（≈ 680–720px @17px） |

### 2.3 中文字体子集化要求

- 正文字体：按**常用 3500 字 + 标点 + 拉丁 + 数字**做子集，woff2 单文件目标 **< 1.2MB**（全量 8–15MB 不可接受）。
- 标题字体：可再裁剪到 1500 字（H1/H2 用到的字少），或直接复用正文字体再加粗。
- **已实现**：`scripts/build-fonts.mjs`（`npm run fonts`，要 `python3` + `fonttools`）用 `pyftsubset` 裁子集 →
  - `public/fonts/noto-serif-sc-subset.woff2`（标题，≈0.79MB）
  - `public/fonts/noto-sans-sc-subset.woff2`（正文，≈0.61MB）
  - 字符集 = GB2312 一级常用字（3755）∪ 站内实际出现的字 ∪ ASCII ∪ 常用标点；字体源默认取系统 Noto CJK（`/system/fonts/Noto*CJK-Regular.ttc`），可用 `FONT_SERIF_SRC` / `FONT_SANS_SRC` 覆盖
  - `@font-face` 在 `src/styles/fonts.css`，由四个页面入口脚本先 import。
- 加载策略：
  ```css
  @font-face { font-family: "Source Han Serif SC"; src: url("/fonts/noto-serif-sc-subset.woff2") format("woff2"); font-display: swap; font-weight: 400; }
  ```
  只声明实际用到的字重（子集只有一个 Regular，标题粗体交给浏览器合成），不要 `100 900` 全范围。

## 3. 圆角

| Token | 值 | 用途 |
| --- | --- | --- |
| `--r-pill` | `999px` | 导航胶囊、dock、按钮、标签、徽章、置顶胶囊 |
| `--r-card` | `22px` | 文章卡片、侧栏面板、评论区外层 |
| `--r-panel` | `26px` | 文章正文大面板（比卡片略大，但**不要嵌套**） |
| `--r-input` | `16px` | 输入框、下拉、弹层内小卡 |
| `--r-code` | `12px` | 行内代码/代码块 |

> 禁「大圆角套大圆角」：面板 22–26，内部元素最多 12–16，**不再套 22**。

## 4. 间距（8px 栅格，半档 4px）

| Token | 值 | 用途 |
| --- | --- | --- |
| `--s-1` | `4px` | 图标与文字 |
| `--s-2` | `8px` | 标签内边距、行内小间隙 |
| `--s-3` | `12px` | 卡片内元素、评论内元素 |
| `--s-4` | `16px` | 导航胶囊内边距、表单 |
| `--s-5` | `20px` | 面板内边距（移动） |
| `--s-6` | `24px` | 面板内边距（桌面，卡片） |
| `--s-7` | `28px` | **卡片之间 gap**（硬要求） |
| `--s-8` | `32px` | 面板内边距（正文大面板） |
| `--s-9` | `40px` | 段落组之间 |
| `--s-10` | `48px` | 大区块（首屏 → 列表） |
| `--s-12` | `64px` | 文章页顶/底留白 |

## 5. 布局尺寸

| Token | 值 | 说明 |
| --- | --- | --- |
| `--w-nav` | `min(720px, calc(100% - 32px))` | 顶部导航胶囊宽 |
| `--w-main` | `min(760px, calc(100% - 32px))` | 主内容列宽 |
| `--w-read` | `min(680px, 100%)` | 正文阅读宽（文章页） |
| `--w-dock` | `auto`（内容撑开，`min(420px, calc(100% - 32px))`） | 底部 dock |
| `--w-sidebar` | `260px` | 侧栏（≥1024px 才出现） |
| `--gap-layout` | `28px` | 主列与侧栏间距 |
| `--top-nav` | `20px` | 导航距顶 |
| `--bottom-dock` | `24px` | dock 距底 |
| `--h-nav` | `52px` | 导航胶囊高度 |
| `--h-dock` | `56px` | dock 高度 |

## 6. 玻璃参数矩阵（按面板类型，不按元素）

| 面板 | bg | blur | border | shadow | ::before | ::after |
| --- | --- | --- | --- | --- | --- | --- |
| 导航胶囊 / dock | `--glass-bg` | 22px | 有 | 有 | 顶部弧形高光 | 底部暗带 |
| 文章卡片（列表项） | `--glass-bg` | 22px | 有 | 有 | 有 | 有 |
| 首篇大卡片 | `--glass-bg-strong` | 22px | 有 | 有 | 有 | 有 |
| 侧栏面板 | `--glass-bg` | 22px | 有 | 有 | 有 | 有 |
| 弹层（壁纸切换） | `--glass-bg-strong` | 22px | 有 | 有 | 有 | 有 |
| 文章正文大面板 | `--glass-bg-strong` | 22px | 有 | 有 | 有 | 有 |
| 评论区外层 | `--glass-bg` | 22px | 有 | 有 | 有 | 有 |
| 评论内卡片 | `--surface-input` | **无** | `--glass-border-weak` | 无 | 无 | 无 |
| 按钮 / 标签 / 徽章 | `--accent-weak` 或 `--glass-bg` | **无** | 有 | 无 | 无 | 无 |

### 6.1 玻璃类实现（合并成两个类，避免每个面板手写）

```css
.panel {
  position: relative;
  background: var(--glass-bg);
  border: var(--glass-border);
  border-radius: var(--r-card);
  box-shadow: var(--glass-shadow), var(--glass-inset-hi), var(--glass-inset-lo),
              var(--glass-inset-l), var(--glass-inset-r),
              var(--glass-edge-warm), var(--glass-edge-cool);
  -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-saturate)) brightness(var(--glass-brightness));
  backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-saturate)) brightness(var(--glass-brightness));
}
.panel--pill { border-radius: var(--r-pill); }
.panel--strong { background: var(--glass-bg-strong); }
.panel--panel { border-radius: var(--r-panel); }

/* 顶部弧形镜面高光 */
.panel::before {
  content: "";
  position: absolute; inset: 0;
  border-radius: inherit;
  pointer-events: none;
  background: radial-gradient(120% 60% at 50% -10%, rgba(255,255,255,.22), rgba(255,255,255,0) 60%);
  mix-blend-mode: screen;
}
/* 底部轻微折射暗带 */
.panel::after {
  content: "";
  position: absolute; inset: 0;
  border-radius: inherit;
  pointer-events: none;
  background: linear-gradient(180deg, rgba(0,0,0,0) 72%, rgba(0,0,0,.14) 100%);
}
.panel > * { position: relative; z-index: 1; }   /* 文字永远在玻璃之上 */
```

## 7. 动效

| Token | 值 | 用途 |
| --- | --- | --- |
| `--ease-out` | `cubic-bezier(.22,.61,.36,1)` | 通用 |
| `--dur-fast` | `140ms` | 悬停、焦点 |
| `--dur-base` | `240ms` | 展开、淡入 |
| `--dur-wallpaper` | `600ms` | 壁纸淡入 |
| `--hover-lift` | `translateY(-2px)` | 卡片悬停（**1 卡片 2px，禁止弹跳**） |
| 点按反馈 | `:active` → `scale(.97)` + `opacity .72`（90ms） | 所有 `a` / `button` / `summary` / `label` / `[role]`；`-webkit-tap-highlight-color: transparent` 关掉手机浏览器默认的蓝色高亮块，文字链接按下变焦糖色 |

## 8. 层级 z-index（固定，不许临时加数）

| Token | 值 | 元素 |
| --- | --- | --- |
| `--z-wallpaper` | `0` | L3 壁纸层 |
| `--z-scrim` | `1` | 壁纸遮罩（同层 `::after` 即可） |
| `--z-content` | `2` | 主列、面板 |
| `--z-nav` | `30` | 顶部导航胶囊 |
| `--z-dock` | `30` | 底部 dock |
| `--z-modal` | `50` | 壁纸弹层 |
| `--z-toast` | `60` | 提示条 |

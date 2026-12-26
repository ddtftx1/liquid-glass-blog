# 08 · 功能合并方案（参照 upxuu.com / moyingyilang.github.io）

> 视觉仍然按 01–07 的 **Liquid Glass / Anti-PPT** 来；这两个站只当**功能**参照，不抄皮。

## 参照来源

| 参照 | 是什么 | 借鉴点 |
| --- | --- | --- |
| [upxuu.com](https://upxuu.com) | Astro 个人博客（初中生） | 说说 / 友链 / 朋友圈 / 归档 / 标签 / 文章历史 / 创作日历 / 建站统计 / 音乐 / 开往 / 页脚累计字数 |
| [moyingyilang.github.io](https://moyingyilang.github.io) | Astro 文档站（Fluent × MIUI） | 深浅主题、命令面板搜索（Ctrl/⌘+K、`/`）、本页目录 + 阅读进度条、图片灯箱、代码块复制、壁纸设置（模糊/压暗/自动换/纯渐变）、/activity 提交折线图 |

## 已落地（第一轮合并）

| 功能 | 来源 | 落地位置 |
| --- | --- | --- |
| 深浅色双主题（首次跟随系统、切换后记住，防闪烁） | moying | `public/theme-boot.js`、`src/lib/theme.ts`、`tokens.css` 的 `html[data-theme="light"]`、导航「明/暗」按钮 |
| 命令面板搜索（Ctrl/⌘+K 或 `/`，↑↓/Enter/Esc） | moying | `src/lib/search.ts`；正文纯文本来自构建期 `posts.json.plain`；dock 的「搜」按钮 |
| 本页目录 TOC（h2/h3 自动生成，≥2 条标题才显示） | moying | `src/lib/post-extras.ts` + `#post-toc` |
| 阅读进度条 | moying | 同文件，`.read-progress` 顶部 2px 焦糖线 |
| 图片点击放大灯箱 | moying | 同文件，`dialog.lightbox` |
| 代码块一键复制 | moying | 同文件，`pre > .code-copy` |
| 文章历史（改了几次、最后更改日期） | upxuu | 构建期 `git log --format=%cs -- <源文件>` → `posts.json.history` |
| 归档页（按年分组） | upxuu | `archive.html` / `src/archive.ts` |
| 标签页（标签云 + 每组文章） | upxuu | `tags.html` / `src/tags.ts` |
| 说说页（短动态） | upxuu | `content/talks.json` → `src/generated/talks.json` → `talks.html` |
| 友链页（搜索 / 换一批 / 申请说明） | upxuu | `content/friends.json` → `friends.html` / `src/friends.ts` |
| 页脚累计字数（`N 篇 · X.Xk 字`） | upxuu | `src/lib/site-stats.ts` |
| 导航扩到：文章 / 归档 / 标签 / 说说 / 友链 / 关于 + 主题按钮 | 两者 | 所有 html 的 `<header class="nav">` |

## 待做（下一轮）

| 功能 | 来源 | 说明 |
| --- | --- | --- |
| 壁纸设置增强：模糊 / 压暗滑杆、缓慢缩放（Ken Burns）、每 5/15/30/60 分钟自动换、纯渐变模式 | moying | 我们已有来源多选 + 方向 + 代理，只差这些「体验项」 |
| 创作日历 / 建站统计（提交热力图、字数增长） | upxuu | 构建期从 `git log` 出数据，静态渲染，无需第三方 |
| /activity 提交折线图（窗口切换、图例、悬停明细） | moying | 走 GitHub API 快照 + 本地刷新；可先做「本站 git 提交」简版 |
| 朋友圈（友链 RSS 新文章聚合） | upxuu | 构建期抓 RSS（超时兜底），最近 15 天 |
| 音乐播放器 | upxuu | 纯静态歌单（audio 元素 + 列表） |
| 网站统计 / 服务状态 | upxuu | 需 Umami / 探针；可选接 |
| 开往 / 彩蛋 | upxuu / moying | 页脚链接 / 小彩蛋 |

## 与 Anti-PPT 的约定

- 新页面复用 `.panel` 玻璃面板与既有字阶，不新造彩色块、图标堆、三栏卡片
- 搜索面板、TOC、进度条都只用 `--accent` 单一彩色；线用 `--line-weak`，不引入渐变/阴影
- 主题按钮用文字（明/暗），不用图标

# Liquid Glass 个人博客

> 风格：iOS 26 Liquid Glass 悬浮液态玻璃 —— 克制、高级、可读。
> 原则：玻璃是**离散悬浮的几张面板**，不是整页磨砂；文字永远在玻璃之上。

## 当前状态

**阶段一：设计 / 部署规格文档（本仓库目前只有文档，没有业务代码）。**
确认规格后再进入阶段二：输出可运行代码（HTML/CSS/TS、Artalk 自定义 CSS、.env.example、README、部署配置）。

## 文档索引

| 文档 | 内容 |
| --- | --- |
| [docs/01-architecture.md](docs/01-architecture.md) | 项目文件树、技术选型与理由、构建流程 |
| [docs/02-design-tokens.md](docs/02-design-tokens.md) | Design Token 全表（颜色/字体/圆角/玻璃参数/间距） |
| [docs/03-dom-panels.md](docs/03-dom-panels.md) | 三层 UI 的 DOM 结构 + 悬浮面板清单 + 降级策略 |
| [docs/04-artalk.md](docs/04-artalk.md) | Artalk 环境变量表、OAuth 回调、管理员配置、审核与限流真相 |
| [docs/05-wallpaper.md](docs/05-wallpaper.md) | 壁纸多源 adapter 设计、接口契约、SFW 规则 |
| [docs/06-deploy.md](docs/06-deploy.md) | 前端 / Artalk / 域名部署步骤与风险点 |
| [docs/07-no-ppt.md](docs/07-no-ppt.md) | 如何避免 PPT 感（黑白清单） |

## 一句话骨架

```
壁纸层 L3  fixed 全屏图 + 压暗降饱和 + 遮罩
玻璃层 L2  导航胶囊 / 首篇卡片 / 列表容器 / 侧栏 / 底部 dock / 壁纸弹层 / 评论区（桌面 ≤ 6 块）
内容层 L1  文字、链接、按钮、正文（阅读宽 680–720px，行高 1.75）
```

## 已经联网核实的事实（写文档时查过源码/官方文档，避免想当然）

1. **Artalk 管理员评论自动通过**：`server/handler/comment_create.go` 中 `if !isAdmin && PendingDefault { IsPending = true }`，且反垃圾检查 `if !args.IsAdmin` 才执行 —— 管理员不受待审与垃圾拦截影响。
2. **Artalk 管理员密码**：`internal/entity/user.go` 的 `CheckPassword()` 支持三种写法 —— 明文、`(bcrypt)$2a$...`、`(md5)...`。生产环境建议用 `(bcrypt)` 前缀。
3. **Artalk 没有内置的「评论频率 / 长度 / 链接数」配置项**（`env.md`、`config.md` 全量条目里只有 `captcha.action_limit` 与 `captcha.action_reset`）。想实现"频率限制、长度限制、链接数量限制"要么用验证码触发的操作上限，要么在反代层（Cloudflare WAF / 自写中间件）加，文档里如实写了。
4. **Wallhaven 只用 SFW（`purity=100`）时不需要 API Key**（NSFW 才要 key）；限速约 45 次/分钟。
5. **Wallhaven / Unsplash / waifu.pics 在本机网络实测**：`wallhaven.cc` 与 `api.waifu.pics` 超时、`cdn.jsdelivr.net` 超时；因此脚本/字体/Artalk 静态资源全部**自托管**，壁纸走服务端代理。
6. **Artalk 版本**：npm `artalk@2.11.0`（当前 latest），Docker 镜像名是 `artalk/artalk-go`。

## 维护

- 作者：ddtftx1
- 首次落地：2026-12-26

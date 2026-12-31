import { escapeHtml } from "./dom";
import { postUrl, posts as staticPosts } from "./posts";
import talksData from "../generated/talks.json";

interface User {
  id: number;
  name: string;
  role: string;
}

interface AdminPost {
  slug: string;
  title: string;
  date: string;
  summary: string;
  tags: string[];
  content: string;
  cover: string;
  author?: string;
  draft: boolean;
  createdAt?: string;
  updatedAt?: string;
}

interface AdminUser {
  id: number;
  name: string;
  email: string;
  role: string;
  provider: string;
  createdAt: string;
  comments: number;
  owner: boolean;
}

interface AdminTalk {
  id: number;
  text: string;
  tags: string[];
  author: string;
  date: string;
  createdAt?: string;
  updatedAt?: string;
}

interface TalkDraft {
  id: number | null;
  text: string;
  tags: string;
  author: string;
  date: string;
}

const staticTalksCount = ((talksData as { talks?: unknown[] }).talks ?? []).length;

interface Draft {
  oldSlug: string;
  slug: string;
  title: string;
  date: string;
  summary: string;
  tags: string;
  cover: string;
  author: string;
  draft: boolean;
  content: string;
}

function todayText(): string {
  const now = new Date();
  const pad = (n: number): string => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function emptyDraft(): Draft {
  return { oldSlug: "", slug: "", title: "", date: todayText(), summary: "", tags: "", cover: "", author: "", draft: false, content: "" };
}

function nowTalkText(): string {
  const now = new Date();
  const pad = (n: number): string => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

function emptyTalkDraft(): TalkDraft {
  return { id: null, text: "", tags: "", author: "", date: nowTalkText() };
}

/** /admin 后台：仅管理员（博主）可见，文章存 D1（/api/posts） */
export function mountAdmin(): void {
  const appNode = document.getElementById("admin-app");
  if (!appNode) return;
  const app: HTMLElement = appNode;

  let user: User | null = null;
  let loading = true;
  let busy = false;
  let notice = "";
  let noticeKind: "error" | "ok" | "" = "";
  let list: AdminPost[] = [];
  let view: "list" | "edit" = "list";
  let draft: Draft | null = null;
  let tab: "posts" | "talks" | "users" = "posts";
  let users: AdminUser[] = [];
  let usersLoaded = false;
  let talks: AdminTalk[] = [];
  let talksLoaded = false;
  let talkDraft: TalkDraft | null = null;

  function setNotice(text: string, kind: "error" | "ok" | "" = "error"): void {
    notice = text;
    noticeKind = kind;
  }

  async function api(path: string, init?: RequestInit): Promise<Record<string, unknown>> {
    const res = await fetch(path, {
      credentials: "same-origin",
      headers: { accept: "application/json", ...(init?.body ? { "content-type": "application/json" } : {}) },
      ...init,
    });
    let data: Record<string, unknown> = {};
    try {
      data = (await res.json()) as Record<string, unknown>;
    } catch {
      /* 非 JSON */
    }
    if (!res.ok || data.ok !== true) {
      const message = typeof data.error === "string" ? data.error : "请求没成功，稍后再试";
      throw new Error(message);
    }
    return data;
  }

  function coverPreviewHtml(url: string): string {
    return url ? `<img src="${escapeHtml(url)}" alt="封面预览" loading="lazy">` : `<span>还没有封面</span>`;
  }

  function syncCoverPreview(url: string): void {
    const box = app.querySelector<HTMLElement>("[data-cover-preview]");
    if (box) box.innerHTML = coverPreviewHtml(url);
  }

  /** 封面统一裁成 1200×630 的 JPEG（中心裁剪，纸色打底），再压到 1MB 内 */
  async function compressCover(file: File): Promise<{ dataUrl: string; mime: string }> {
    const W = 1200;
    const H = 630;
    let bitmap: ImageBitmap;
    try {
      bitmap = await createImageBitmap(file);
    } catch {
      throw new Error("这张图片解不开，换个 JPG / PNG / WebP 试试");
    }
    const ratio = Math.max(W / bitmap.width, H / bitmap.height);
    const sw = Math.max(1, Math.round(W / ratio));
    const sh = Math.max(1, Math.round(H / ratio));
    const sx = Math.round((bitmap.width - sw) / 2);
    const sy = Math.round((bitmap.height - sh) / 2);
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("浏览器不支持画布");
    ctx.fillStyle = "#f6f2e9";
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, W, H);
    if (typeof bitmap.close === "function") bitmap.close();

    let quality = 0.86;
    let blob: Blob | null = null;
    do {
      blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
      if (blob && blob.size <= 1_000_000) break;
      quality -= 0.1;
    } while (quality >= 0.5);
    if (!blob) throw new Error("封面处理失败");
    if (blob.size > 1_400_000) throw new Error("封面压缩后还是太大，换一张小点的图");

    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("读取图片失败"));
      reader.readAsDataURL(blob);
    });
    return { dataUrl, mime: "image/jpeg" };
  }

  function isSvgFile(file: File): boolean {
    if (file.type) return file.type === "image/svg+xml";
    return /\.svg$/i.test(file.name);
  }

  /** SVG 封面原样上传（矢量不糊）：读成 data URL，确认里面真的有 <svg> */
  async function readSvgCover(file: File): Promise<{ dataUrl: string; mime: string }> {
    if (file.size > 1_350_000) throw new Error("SVG 太大了，1.3MB 以内再传");
    const raw = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("读取 SVG 失败"));
      reader.readAsDataURL(file);
    });
    const comma = raw.indexOf(",");
    const b64 = comma >= 0 ? raw.slice(comma + 1) : raw;
    let text = "";
    try {
      text = atob(b64);
    } catch {
      throw new Error("SVG 文件坏了，读不出来");
    }
    if (!/<svg[\s>]/i.test(text)) throw new Error("这个 .svg 里没有 <svg> 内容");
    return { dataUrl: `data:image/svg+xml;base64,${b64}`, mime: "image/svg+xml" };
  }

  async function uploadCover(file: File): Promise<void> {
    if (!draft) return;
    if (!file.type.startsWith("image/") && !isSvgFile(file)) {
      setNotice("挑一个图片文件（JPG / PNG / WebP / GIF / AVIF / SVG）");
      render();
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setNotice("这张图超过 20MB 了，先压一下再选");
      render();
      return;
    }
    busy = true;
    setNotice("正在上传封面…", "");
    render();
    try {
      const { dataUrl, mime } = isSvgFile(file) ? await readSvgCover(file) : await compressCover(file);
      const res = await api("/api/media", {
        method: "POST",
        body: JSON.stringify({ name: file.name, type: mime, data: dataUrl }),
      });
      if (draft) draft.cover = String(res.url || "");
      setNotice("封面已上传，点「保存」后生效。", "ok");
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "封面上传失败");
    } finally {
      busy = false;
      render();
    }
  }

  function postsListHtml(): string {
    const rows = list
      .map((p) => {
        const tags = p.tags.length ? ` · ${p.tags.map((t) => `#${escapeHtml(t)}`).join(" ")}` : "";
        return `<li class="admin__item">
          <time datetime="${escapeHtml(p.date)}">${escapeHtml(p.date)}</time>
          <div class="admin__item-main">
            <a class="admin__item-title" href="${postUrl(p.slug)}" target="_blank" rel="noopener noreferrer">${escapeHtml(p.title)}</a>
            <span class="admin__item-meta">${escapeHtml(p.slug)}${tags}${p.draft ? ' · <span class="admin__draft">草稿</span>' : ""}</span>
          </div>
          <span class="admin__item-actions">
            <button class="admin__btn admin__btn--small" type="button" data-action="edit" data-slug="${escapeHtml(p.slug)}">编辑</button>
            <button class="admin__btn admin__btn--small admin__btn--danger" type="button" data-action="delete" data-slug="${escapeHtml(p.slug)}">删除</button>
          </span>
        </li>`;
      })
      .join("");

    const staticNote = staticPosts.length
      ? `<p class="admin__note">构建期文章（<code>content/posts/*.md</code>，只读，发布走 <code>npm run publish</code>）：${staticPosts
          .map((p) => `<a href="${postUrl(p.slug)}" target="_blank" rel="noopener noreferrer">${escapeHtml(p.title)}</a>`)
          .join("、")}</p>`
      : "";

    return `<div class="admin__bar">
        <p class="admin__count">后台文章 ${list.length} 篇</p>
        <button class="admin__btn admin__btn--accent" type="button" data-action="new">新建文章</button>
      </div>
      ${list.length ? `<ol class="admin__list">${rows}</ol>` : `<p class="admin__empty">后台还没有文章，点「新建文章」写第一篇。</p>`}
      ${staticNote}`;
  }

  function tabsHtml(): string {
    return `<div class="admin__tabs" role="tablist" aria-label="后台分区">
        <button class="admin__tab${tab === "posts" ? " is-on" : ""}" type="button" role="tab" aria-selected="${tab === "posts"}" data-action="tab" data-tab="posts">文章${list.length ? ` · ${list.length}` : ""}</button>
        <button class="admin__tab${tab === "talks" ? " is-on" : ""}" type="button" role="tab" aria-selected="${tab === "talks"}" data-action="tab" data-tab="talks">说说${talksLoaded ? ` · ${talks.length}` : ""}</button>
        <button class="admin__tab${tab === "users" ? " is-on" : ""}" type="button" role="tab" aria-selected="${tab === "users"}" data-action="tab" data-tab="users">账号${usersLoaded ? ` · ${users.length}` : ""}</button>
      </div>`;
  }

  function usersHtml(): string {
    if (!usersLoaded) return `<p class="admin__empty">正在加载账号…</p>`;
    if (!users.length) return `<p class="admin__empty">还没有账号。</p>`;
    const rows = users
      .map((u) => {
        const badge = u.role === "admin" ? (u.owner ? "博主" : "管理员") : "读者";
        const locked = u.owner || (user !== null && user.id === u.id);
        return `<li class="admin__user">
          <div class="admin__user-main">
            <p class="admin__user-name">${escapeHtml(u.name)}<span class="admin__badge">${badge}</span></p>
            <p class="admin__user-meta">#${u.id} · ${escapeHtml(u.email || "未绑定邮箱")} · ${escapeHtml(u.provider)} · ${escapeHtml((u.createdAt || "").slice(0, 10))}</p>
            <p class="admin__user-meta">评论 ${u.comments} 条</p>
          </div>
          <div class="admin__item-actions">
            <button class="admin__btn admin__btn--small" type="button" data-action="user-role" data-id="${u.id}" data-role="${u.role === "admin" ? "reader" : "admin"}"${locked ? " disabled" : ""}>${u.role === "admin" ? "设为读者" : "设为管理员"}</button>
            <button class="admin__btn admin__btn--small admin__btn--danger" type="button" data-action="user-delete" data-id="${u.id}" data-name="${escapeHtml(u.name)}"${locked ? " disabled" : ""}>删除</button>
          </div>
        </li>`;
      })
      .join("");
    return `<div class="admin__bar">
        <p class="admin__count">共 ${users.length} 个账号</p>
      </div>
      <ol class="admin__users">${rows}</ol>
      <p class="admin__note">「博主」是识别管理员用的一号（ADMIN_EMAIL / ADMIN_NAME / ADMIN_GITHUB），不能降级或删除；自己也不能改自己 / 删自己。删除账号会连带清掉它的登录会话，它的评论会被隐藏（不删内容行）。</p>`;
  }

  function talksListHtml(): string {
    const rows = talks
      .map((t) => {
        const who = t.author ? escapeHtml(t.author) : "博主";
        const tagText = t.tags.length ? ` · ${t.tags.map((x) => `#${escapeHtml(x)}`).join(" ")}` : "";
        return `<li class="admin__item">
          <time datetime="${escapeHtml(t.date)}">${escapeHtml(t.date)}</time>
          <div class="admin__item-main">
            <span class="admin__item-meta">${who}${tagText}</span>
            <p class="admin__talk-text">${escapeHtml(t.text)}</p>
          </div>
          <span class="admin__item-actions">
            <button class="admin__btn admin__btn--small" type="button" data-action="talk-edit" data-id="${t.id}">编辑</button>
            <button class="admin__btn admin__btn--small admin__btn--danger" type="button" data-action="talk-delete" data-id="${t.id}">删除</button>
          </span>
        </li>`;
      })
      .join("");

    const staticNote = staticTalksCount
      ? `<p class="admin__note">构建期说说（<code>content/talks.json</code>，只读，发布走 <code>npm run build</code>）：${staticTalksCount} 条，和这里写的会合并显示在「说说」页。</p>`
      : "";

    return `<div class="admin__bar">
        <p class="admin__count">后台说说 ${talks.length} 条</p>
        <button class="admin__btn admin__btn--accent" type="button" data-action="talk-new">写一条说说</button>
      </div>
      ${talks.length ? `<ol class="admin__list">${rows}</ol>` : `<p class="admin__empty">后台还没写过说说，点「写一条说说」。</p>`}
      ${staticNote}`;
  }

  function talkEditorHtml(d: TalkDraft): string {
    const localDate = d.date.includes(" ") ? d.date.replace(" ", "T") : `${d.date}T00:00`;
    return `<form class="admin__form" data-form="talk">
      <label class="admin__field">
        <span>说说内容（支持 Markdown：链接、行内代码、**加粗**）</span>
        <textarea class="admin__input" name="talk-text" rows="8" maxlength="1000" required>${escapeHtml(d.text)}</textarea>
      </label>
      <div class="admin__row">
        <label class="admin__field">
          <span>时间</span>
          <input class="admin__input" name="talk-date" type="datetime-local" value="${escapeHtml(localDate)}" required>
        </label>
        <label class="admin__field">
          <span>标签（逗号分隔）</span>
          <input class="admin__input" name="talk-tags" type="text" placeholder="日常, 摸鱼" value="${escapeHtml(d.tags)}">
        </label>
      </div>
      <label class="admin__field">
        <span>署名（留空 = 博主本人；写「大肥鱼」就是它发的）</span>
        <input class="admin__input" name="talk-author" type="text" maxlength="16" placeholder="大肥鱼" value="${escapeHtml(d.author)}">
      </label>
      <div class="admin__actions">
        <button class="admin__btn admin__btn--accent" type="submit"${busy ? " disabled" : ""}>${d.id ? "保存" : "发布"}</button>
        <button class="admin__btn" type="button" data-action="talk-cancel">返回列表</button>
        ${d.id ? `<button class="admin__btn admin__btn--danger" type="button" data-action="talk-delete" data-id="${d.id}">删除这条</button>` : ""}
      </div>
    </form>`;
  }

  function listHtml(): string {
    const body = tab === "posts" ? postsListHtml() : tab === "talks" ? talksListHtml() : usersHtml();
    return `${tabsHtml()}${body}`;
  }

  function editorHtml(d: Draft): string {
    return `<form class="admin__form" data-form="post">
      <label class="admin__field">
        <span>标题</span>
        <input class="admin__input" name="title" type="text" maxlength="120" value="${escapeHtml(d.title)}" required>
      </label>
      <div class="admin__row">
        <label class="admin__field">
          <span>slug（链接用；留空按标题自动生成）</span>
          <input class="admin__input" name="slug" type="text" pattern="[a-z0-9-]+" maxlength="80" placeholder="例如 dong-tian-de-shu-zhuo" value="${escapeHtml(d.slug)}">
        </label>
        <label class="admin__field">
          <span>日期</span>
          <input class="admin__input" name="date" type="date" value="${escapeHtml(d.date)}" required>
        </label>
      </div>
      <label class="admin__field">
        <span>摘要（留空自动取正文前 80 字）</span>
        <textarea class="admin__input" name="summary" rows="2" maxlength="300">${escapeHtml(d.summary)}</textarea>
      </label>
      <div class="admin__row">
        <label class="admin__field">
          <span>标签（用逗号分隔）</span>
          <input class="admin__input" name="tags" type="text" placeholder="读书, 书房" value="${escapeHtml(d.tags)}">
        </label>
        <label class="admin__field">
          <span>署名（留空 = AdroitHare8579；写「大肥鱼」就是它写的）</span>
          <input class="admin__input" name="author" type="text" maxlength="16" placeholder="大肥鱼" value="${escapeHtml(d.author)}">
        </label>
      </div>
      <div class="admin__field">
        <span>封面图（留空自动生成；也可以直接上传图片）</span>
        <div class="admin__cover">
          <div class="admin__cover-preview" data-cover-preview>${coverPreviewHtml(d.cover)}</div>
          <div class="admin__cover-side">
            <input class="admin__input" name="cover" type="text" placeholder="/covers/xxx.svg 或 https://…" value="${escapeHtml(d.cover)}">
            <div class="admin__cover-actions">
              <label class="admin__btn admin__btn--small admin__upload">上传图片
                <input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif,image/svg+xml,.svg" data-cover-file hidden>
              </label>
              <button class="admin__btn admin__btn--small" type="button" data-action="cover-clear"${d.cover ? "" : " disabled"}>清除封面</button>
            </div>
            <p class="admin__hint">上传的位图会自动居中裁成 1200×630 的 JPEG，SVG 原样存（矢量不糊），都存到站内；换封面重新上传就行，保存后生效。</p>
          </div>
        </div>
      </div>
      <label class="admin__check">
        <input type="checkbox" name="draft"${d.draft ? " checked" : ""}>
        <span>草稿（先不公开，只有博主看得到）</span>
      </label>
      <label class="admin__field">
        <span>正文（Markdown）</span>
        <textarea class="admin__input admin__md" name="content" rows="18" required>${escapeHtml(d.content)}</textarea>
      </label>
      <div class="admin__actions">
        <button class="admin__btn admin__btn--accent" type="submit"${busy ? " disabled" : ""}>保存</button>
        <button class="admin__btn" type="button" data-action="cancel">返回列表</button>
        ${d.oldSlug ? `<button class="admin__btn admin__btn--danger" type="button" data-action="delete" data-slug="${escapeHtml(d.oldSlug)}">删除这篇</button>` : ""}
      </div>
    </form>`;
  }

  function render(): void {
    const noticeHtml = notice
      ? `<p class="admin__notice${noticeKind === "ok" ? " is-ok" : ""}" role="status">${escapeHtml(notice)}</p>`
      : "";

    let body = "";
    if (loading) {
      body = `<p class="admin__empty">正在检查登录状态…</p>`;
    } else if (!user) {
      body = `<div class="admin__gate"><p>后台需要先登录。</p><a class="admin__btn admin__btn--accent admin__btn--link" href="/login?next=%2Fadmin.html">去登录</a></div>`;
    } else if (user.role !== "admin") {
      body = `<div class="admin__gate"><p>当前登录的是 ${escapeHtml(user.name)}，只有博主（AdroitHare8579）能用后台。</p><a class="admin__btn admin__btn--link" href="/login">切换账号</a></div>`;
    } else if (view === "edit" && draft) {
      body = editorHtml(draft);
    } else if (tab === "talks" && talkDraft) {
      body = talkEditorHtml(talkDraft);
    } else {
      body = listHtml();
    }
    app.innerHTML = `${noticeHtml}${body}`;
  }

  async function loadPosts(): Promise<void> {
    try {
      const data = await api("/api/posts?all=1");
      list = Array.isArray(data.posts) ? (data.posts as AdminPost[]) : [];
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "文章列表加载失败");
    }
  }

  async function loadUsers(): Promise<void> {
    try {
      const data = await api("/api/users");
      users = Array.isArray(data.users) ? (data.users as AdminUser[]) : [];
      usersLoaded = true;
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "账号列表加载失败");
      usersLoaded = true;
    }
  }

  async function loadTalks(): Promise<void> {
    try {
      const data = await api("/api/talks");
      talks = Array.isArray(data.talks) ? (data.talks as AdminTalk[]) : [];
      talksLoaded = true;
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "说说列表加载失败");
      talksLoaded = true;
    }
  }

  async function init(): Promise<void> {
    try {
      const data = await api("/api/auth");
      user = (data.user as User | null) || null;
    } catch {
      user = null;
    }
    loading = false;
    if (user && user.role === "admin") await loadPosts();
    render();
  }

  app.addEventListener("submit", (event) => {
    const form = event.target as HTMLFormElement;
    if (busy) return;

    if (form.dataset.form === "talk") {
      event.preventDefault();
      if (!talkDraft) return;
      const talkData = new FormData(form);
      talkDraft.text = String(talkData.get("talk-text") || "").trim();
      talkDraft.tags = String(talkData.get("talk-tags") || "").trim();
      talkDraft.author = String(talkData.get("talk-author") || "").trim();
      talkDraft.date = String(talkData.get("talk-date") || "").trim().replace("T", " ");
      busy = true;
      render();
      void api("/api/talks", {
        method: "POST",
        body: JSON.stringify({
          id: talkDraft.id || undefined,
          text: talkDraft.text,
          tags: talkDraft.tags,
          author: talkDraft.author,
          date: talkDraft.date,
        }),
      })
        .then(() => {
          talkDraft = null;
          setNotice("说说保存好了。", "ok");
          return loadTalks();
        })
        .catch((err: unknown) => {
          setNotice(err instanceof Error ? err.message : "保存失败");
        })
        .finally(() => {
          busy = false;
          render();
        });
      return;
    }

    if (form.dataset.form !== "post" || !draft) return;
    event.preventDefault();
    const data = new FormData(form);
    draft.title = String(data.get("title") || "").trim();
    draft.slug = String(data.get("slug") || "").trim().toLowerCase();
    draft.date = String(data.get("date") || "").trim();
    draft.summary = String(data.get("summary") || "").trim();
    draft.tags = String(data.get("tags") || "").trim();
    draft.cover = String(data.get("cover") || "").trim();
    draft.author = String(data.get("author") || "").trim();
    draft.draft = data.get("draft") === "on";
    draft.content = String(data.get("content") || "");

    busy = true;
    render();
    void api("/api/posts", {
      method: "POST",
      body: JSON.stringify({
        oldSlug: draft.oldSlug || undefined,
        slug: draft.slug || undefined,
        title: draft.title,
        date: draft.date,
        summary: draft.summary,
        tags: draft.tags,
        cover: draft.cover,
        author: draft.author,
        draft: draft.draft,
        content: draft.content,
      }),
    })
      .then((res) => {
        const saved = res.post as AdminPost | null;
        draft = null;
        view = "list";
        setNotice(saved ? `「${saved.title}」保存好了${saved.draft ? "（草稿）" : ""}。` : "保存好了。", "ok");
        return loadPosts();
      })
      .catch((err: unknown) => {
        setNotice(err instanceof Error ? err.message : "保存失败");
      })
      .finally(() => {
        busy = false;
        render();
      });
  });

  app.addEventListener("input", (event) => {
    const el = event.target as HTMLInputElement | HTMLTextAreaElement;
    const name = el.getAttribute("name");
    if (!name) return;
    if (talkDraft && name.startsWith("talk-")) {
      if (name === "talk-text") talkDraft.text = el.value;
      else if (name === "talk-tags") talkDraft.tags = el.value;
      else if (name === "talk-author") talkDraft.author = el.value;
      else if (name === "talk-date") talkDraft.date = el.value.replace("T", " ");
      return;
    }
    if (!draft) return;
    if (name === "title") draft.title = el.value;
    else if (name === "slug") draft.slug = el.value;
    else if (name === "date") draft.date = el.value;
    else if (name === "summary") draft.summary = el.value;
    else if (name === "tags") draft.tags = el.value;
    else if (name === "cover") {
      draft.cover = el.value;
      syncCoverPreview(draft.cover);
    }
    else if (name === "content") draft.content = el.value;
    else if (name === "author") draft.author = el.value;
    else if (name === "draft" && "checked" in el) draft.draft = el.checked;
  });

  app.addEventListener("change", (event) => {
    const el = event.target as HTMLInputElement;
    if (!el.matches("[data-cover-file]")) return;
    const file = el.files && el.files[0];
    if (file) void uploadCover(file);
  });

  app.addEventListener("click", (event) => {
    const btn = (event.target as HTMLElement).closest<HTMLElement>("[data-action]");
    if (!btn) return;
    const action = btn.dataset.action;
    const slug = btn.dataset.slug || "";

    if (action === "tab") {
      const nextTab = btn.dataset.tab === "users" ? "users" : btn.dataset.tab === "talks" ? "talks" : "posts";
      if (tab === nextTab && view === "list" && !talkDraft) return;
      tab = nextTab;
      view = "list";
      draft = null;
      talkDraft = null;
      setNotice("");
      render();
      if (tab === "users" && !usersLoaded) void loadUsers().then(() => render());
      if (tab === "talks" && !talksLoaded) void loadTalks().then(() => render());
      return;
    }

    if (action === "user-role") {
      const id = Number(btn.dataset.id);
      const role = btn.dataset.role === "admin" ? "admin" : "reader";
      if (!id || busy) return;
      busy = true;
      void api("/api/users", { method: "POST", body: JSON.stringify({ id, role }) })
        .then(() => {
          setNotice(role === "admin" ? "已经设为管理员。" : "已经设为读者。", "ok");
          return loadUsers();
        })
        .catch((err: unknown) => {
          setNotice(err instanceof Error ? err.message : "改角色失败");
        })
        .finally(() => {
          busy = false;
          render();
        });
      return;
    }

    if (action === "user-delete") {
      const id = Number(btn.dataset.id);
      const name = btn.dataset.name || "";
      if (!id || busy) return;
      if (!window.confirm(`删掉账号「${name}」？它的登录会话也会一起清掉。`)) return;
      busy = true;
      void api(`/api/users?id=${id}`, { method: "DELETE" })
        .then(() => {
          setNotice(`「${name}」删掉了。`, "ok");
          return loadUsers();
        })
        .catch((err: unknown) => {
          setNotice(err instanceof Error ? err.message : "删除失败");
        })
        .finally(() => {
          busy = false;
          render();
        });
      return;
    }

    if (action === "talk-new") {
      talkDraft = emptyTalkDraft();
      tab = "talks";
      view = "list";
      draft = null;
      setNotice("");
      render();
      app.querySelector<HTMLTextAreaElement>('textarea[name="talk-text"]')?.focus();
      return;
    }

    if (action === "talk-edit") {
      const id = Number(btn.dataset.id);
      const talk = talks.find((t) => t.id === id);
      if (!talk) return;
      talkDraft = { id: talk.id, text: talk.text, tags: talk.tags.join(", "), author: talk.author, date: talk.date };
      setNotice("");
      render();
      return;
    }

    if (action === "talk-cancel") {
      talkDraft = null;
      setNotice("");
      render();
      return;
    }

    if (action === "talk-delete") {
      const id = Number(btn.dataset.id);
      if (!id || busy) return;
      if (!window.confirm("删掉这条说说？")) return;
      busy = true;
      setNotice("");
      void api(`/api/talks?id=${id}`, { method: "DELETE" })
        .then(() => {
          talkDraft = null;
          setNotice("删掉了。", "ok");
          return loadTalks();
        })
        .catch((err: unknown) => {
          setNotice(err instanceof Error ? err.message : "删除失败");
        })
        .finally(() => {
          busy = false;
          render();
        });
      return;
    }

    if (action === "new") {
      draft = emptyDraft();
      view = "edit";
      setNotice("");
      render();
      app.querySelector<HTMLInputElement>('input[name="title"]')?.focus();
      return;
    }

    if (action === "edit") {
      const post = list.find((p) => p.slug === slug);
      if (!post) return;
      draft = {
        oldSlug: post.slug,
        slug: post.slug,
        title: post.title,
        date: post.date,
        summary: post.summary,
        tags: post.tags.join(", "),
        cover: post.cover,
        author: post.author || "",
        draft: post.draft,
        content: post.content,
      };
      view = "edit";
      setNotice("");
      render();
      return;
    }

    if (action === "cover-clear") {
      if (!draft) return;
      draft.cover = "";
      render();
      return;
    }

    if (action === "cancel") {
      draft = null;
      view = "list";
      setNotice("");
      render();
      return;
    }

    if (action === "delete") {
      if (!slug || busy) return;
      if (!window.confirm(`删掉「${slug}」这篇文章？`)) return;
      busy = true;
      void api(`/api/posts?slug=${encodeURIComponent(slug)}`, { method: "DELETE" })
        .then(() => {
          draft = null;
          view = "list";
          setNotice("删掉了。", "ok");
          return loadPosts();
        })
        .catch((err: unknown) => {
          setNotice(err instanceof Error ? err.message : "删除失败");
        })
        .finally(() => {
          busy = false;
          render();
        });
    }
  });

  render();
  void init();
}

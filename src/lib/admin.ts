import { escapeHtml } from "./dom";
import { postUrl, posts as staticPosts } from "./posts";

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
  draft: boolean;
  createdAt?: string;
  updatedAt?: string;
}

interface Draft {
  oldSlug: string;
  slug: string;
  title: string;
  date: string;
  summary: string;
  tags: string;
  cover: string;
  draft: boolean;
  content: string;
}

function todayText(): string {
  const now = new Date();
  const pad = (n: number): string => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function emptyDraft(): Draft {
  return { oldSlug: "", slug: "", title: "", date: todayText(), summary: "", tags: "", cover: "", draft: false, content: "" };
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

  function listHtml(): string {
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
          <span>封面图地址（留空自动生成）</span>
          <input class="admin__input" name="cover" type="text" placeholder="/covers/xxx.svg 或 https://…" value="${escapeHtml(d.cover)}">
        </label>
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
    if (form.dataset.form !== "post" || busy || !draft) return;
    event.preventDefault();
    const data = new FormData(form);
    draft.title = String(data.get("title") || "").trim();
    draft.slug = String(data.get("slug") || "").trim().toLowerCase();
    draft.date = String(data.get("date") || "").trim();
    draft.summary = String(data.get("summary") || "").trim();
    draft.tags = String(data.get("tags") || "").trim();
    draft.cover = String(data.get("cover") || "").trim();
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
    if (!draft) return;
    const el = event.target as HTMLInputElement | HTMLTextAreaElement;
    const name = el.getAttribute("name");
    if (!name) return;
    if (name === "title") draft.title = el.value;
    else if (name === "slug") draft.slug = el.value;
    else if (name === "date") draft.date = el.value;
    else if (name === "summary") draft.summary = el.value;
    else if (name === "tags") draft.tags = el.value;
    else if (name === "cover") draft.cover = el.value;
    else if (name === "content") draft.content = el.value;
    else if (name === "draft" && "checked" in el) draft.draft = el.checked;
  });

  app.addEventListener("click", (event) => {
    const btn = (event.target as HTMLElement).closest<HTMLElement>("[data-action]");
    if (!btn) return;
    const action = btn.dataset.action;
    const slug = btn.dataset.slug || "";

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
        draft: post.draft,
        content: post.content,
      };
      view = "edit";
      setNotice("");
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

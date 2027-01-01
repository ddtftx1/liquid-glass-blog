import { escapeHtml } from "./dom";
import { mountTurnstile, resetTurnstile } from "./turnstile";

interface Comment {
  id: number;
  parentId: number | null;
  author: string;
  role: string;
  avatar?: string;
  owner?: boolean;
  content: string;
  createdAt: string;
}

interface User {
  id: number;
  name: string;
  role: string;
  owner?: boolean;
}

function roleBadge(role: string, owner?: boolean): string {
  if (role !== "admin") return "";
  return `<span class="comment__badge">${owner === false ? "管理员" : "博主"}</span>`;
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function timeText(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function linkify(escaped: string): string {
  return escaped.replace(/https?:\/\/[^\s<]+/g, (url) => {
    const clean = url.replace(/[),.;]+$/, "");
    const tail = url.slice(clean.length);
    return `<a href="${clean}" target="_blank" rel="noopener noreferrer">${clean}</a>${tail}`;
  });
}

function loginHref(): string {
  const next = window.location.pathname + window.location.search;
  return `/login?next=${encodeURIComponent(next)}`;
}

/**
 * 评论 + 留言（Cloudflare Pages Functions + D1）
 * - 没登录：显示「登录 / 注册」按钮 → 跳独立登录页 /login?next=…
 * - 登录后：直接写评论，可回复、可删自己的评论（博主能删全部）
 */
export function mountComments(slug: string, title: string): void {
  const section = document.getElementById("comments");
  const appNode = document.getElementById("comments-app");
  if (!section || !appNode) return;
  const app: HTMLElement = appNode;
  void title;

  let user: User | null = null;
  let comments: Comment[] = [];
  let replyTo: { id: number; author: string } | null = null;
  let draft = "";
  let notice = "";
  let noticeKind: "error" | "ok" | "" = "";
  let loading = true;
  let busy = false;
  /** Turnstile：服务端配了 secret 才开（GET /api/auth 的 providers.turnstile） */
  let tsOn = false;
  let tsSiteKey = "";
  let tsToken = "";
  let tsWidget: string | null = null;
  let tsHost: HTMLElement | null = null;

  function setNotice(text: string, kind: "error" | "ok" | "" = "error"): void {
    notice = text;
    noticeKind = kind;
  }

  function commentHtml(c: Comment): string {
    const canDelete = !!user && (user.role === "admin" || user.name === c.author);
    const badge = roleBadge(c.role, c.owner);
    const actions: string[] = [];
    if (user) {
      actions.push(
        `<button type="button" data-action="reply" data-id="${c.id}" data-author="${escapeHtml(c.author)}">回复</button>`,
      );
    }
    if (canDelete) {
      actions.push(`<button type="button" data-action="delete" data-id="${c.id}">删除</button>`);
    }
    const avatar = c.avatar
      ? `<img class="comment__avatar comment__avatar--img" src="${escapeHtml(c.avatar)}" alt="" width="36" height="36" loading="lazy" decoding="async">`
      : `<span class="comment__avatar" aria-hidden="true">${escapeHtml(c.author.slice(0, 1))}</span>`;
    return `<li class="comment">
      ${avatar}
      <div class="comment__main">
        <p class="comment__meta"><strong>${escapeHtml(c.author)}</strong>${badge}<time datetime="${escapeHtml(c.createdAt)}">${timeText(c.createdAt)}</time></p>
        <p class="comment__text">${linkify(escapeHtml(c.content))}</p>
        ${actions.length ? `<p class="comment__actions">${actions.join("")}</p>` : ""}
        __CHILDREN__
      </div>
    </li>`;
  }

  function renderComments(): string {
    if (!comments.length) {
      return `<p class="comments__empty">还没有评论，来写第一条。</p>`;
    }
    const ids = new Set(comments.map((c) => c.id));
    const children = new Map<number, Comment[]>();
    const roots: Comment[] = [];
    for (const c of comments) {
      if (c.parentId && ids.has(c.parentId)) {
        const list = children.get(c.parentId) ?? [];
        list.push(c);
        children.set(c.parentId, list);
      } else {
        roots.push(c);
      }
    }
    const build = (c: Comment): string => {
      const kids = children.get(c.id) ?? [];
      const kidsHtml = kids.length
        ? `<ol class="comment__children">${kids.map(build).join("")}</ol>`
        : "";
      return commentHtml(c).replace("__CHILDREN__", kidsHtml);
    };
    return `<ol class="comments__list">${roots.map(build).join("")}</ol>`;
  }

  function render(): void {
    const bar = user
      ? `<span class="comments__who">以 <strong>${escapeHtml(user.name)}</strong>${user.role === "admin" ? ` <span class="comment__badge">${user.owner === false ? "管理员" : "博主"}</span>` : ""} 的身份评论</span>
         <button class="comments__link" type="button" data-action="logout">退出</button>`
      : `<span class="comments__who">登录后可以评论</span>`;

    const loginBox = user
      ? ""
      : `<div class="comments__loginbox">
          <p>用邮箱验证码、密码或 GitHub 登录后，就能评论、写留言。</p>
          <a class="comments__btn comments__btn--link" href="${loginHref()}">登录 / 注册</a>
        </div>`;

    const form = user
      ? `<form class="comments__form" data-form="comment">
          ${replyTo ? `<p class="comments__replyto">回复 @${escapeHtml(replyTo.author)} <button type="button" data-action="cancel-reply" aria-label="取消回复">×</button></p>` : ""}
          <textarea class="comments__textarea" name="content" rows="4" maxlength="1000" placeholder="说点什么…（网址会自动变成链接）" required>${escapeHtml(draft)}</textarea>
          ${tsOn ? `<div class="comments__ts" data-comments-turnstile></div>` : ""}
          <div class="comments__form-foot">
            <span class="comments__count" data-count>${draft.length} / 1000 字</span>
            <button class="comments__btn" type="submit">发送</button>
          </div>
        </form>`
      : "";

    const noticeHtml = notice
      ? `<p class="comments__notice${noticeKind === "ok" ? " is-ok" : ""}" role="status">${escapeHtml(notice)}</p>`
      : "";

    app.innerHTML = `
      <div class="comments__head">${bar}</div>
      ${noticeHtml}
      ${loginBox}
      ${form}
      <div class="comments__list-wrap">${loading ? `<p class="comments__empty">评论加载中…</p>` : renderComments()}</div>
    `;
    syncTurnstile();
  }

  /** 每次 innerHTML 会把旧的 widget 清掉，重绘后要挂回去 */
  function syncTurnstile(): void {
    const host = app.querySelector<HTMLElement>("[data-comments-turnstile]");
    if (!host || !tsOn || !tsSiteKey) return;
    if (host === tsHost && tsWidget) return;
    tsHost = host;
    tsToken = "";
    tsWidget = mountTurnstile({
      siteKey: tsSiteKey,
      action: "comment",
      container: host,
      onToken: (t) => {
        tsToken = t;
      },
    });
  }

  function clearTurnstile(): void {
    tsToken = "";
    resetTurnstile(tsWidget);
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
      /* 不是 JSON（比如本地 dev 没函数） */
    }
    if (!res.ok || data.ok !== true) {
      const message = typeof data.error === "string" ? data.error : "请求没成功，稍后再试";
      throw new Error(message);
    }
    return data;
  }

  async function loadComments(): Promise<void> {
    try {
      const data = await api(`/api/comments?slug=${encodeURIComponent(slug)}`);
      comments = (Array.isArray(data.comments) ? data.comments : []) as Comment[];
    } catch (err) {
      setNotice(err instanceof Error && err.message !== "请求没成功，稍后再试" ? err.message : "评论加载失败，刷新再试试。");
    }
    loading = false;
    render();
  }

  async function loadUser(): Promise<void> {
    try {
      const data = await api("/api/auth");
      user = (data.user as User | null) || null;
      const p = data.providers as { turnstile?: unknown; turnstileSiteKey?: unknown } | undefined;
      if (p) {
        tsOn = Boolean(p.turnstile);
        tsSiteKey = typeof p.turnstileSiteKey === "string" ? p.turnstileSiteKey : "";
      }
    } catch {
      user = null;
    }
  }

  app.addEventListener("submit", (event) => {
    const form = event.target as HTMLFormElement;
    if (form.dataset.form !== "comment" || busy) return;
    event.preventDefault();
    draft = String(new FormData(form).get("content") || "");
    busy = true;
    const token = tsToken;
    void api("/api/comments", {
      method: "POST",
      body: JSON.stringify({ slug, content: draft, parentId: replyTo?.id ?? null, turnstileToken: token }),
    })
      .then((res) => {
        if (res.comment) comments.push(res.comment as Comment);
        draft = "";
        replyTo = null;
        setNotice("评论发出去了。", "ok");
      })
      .catch((err: unknown) => {
        setNotice(err instanceof Error ? err.message : "发送失败");
        clearTurnstile();
      })
      .finally(() => {
        busy = false;
        render();
      });
  });

  app.addEventListener("input", (event) => {
    const el = event.target as HTMLElement;
    if (el.matches(".comments__textarea")) {
      draft = (el as HTMLTextAreaElement).value;
      const count = app.querySelector<HTMLElement>("[data-count]");
      if (count) count.textContent = `${Math.min(draft.length, 1000)} / 1000 字`;
    }
  });

  app.addEventListener("click", (event) => {
    const btn = (event.target as HTMLElement).closest<HTMLElement>("[data-action]");
    if (!btn) return;
    const action = btn.dataset.action;

    if (action === "logout") {
      void api("/api/auth", { method: "POST", body: JSON.stringify({ action: "logout" }) }).catch(() => undefined);
      user = null;
      replyTo = null;
      setNotice("");
      render();
      return;
    }

    if (action === "cancel-reply") {
      replyTo = null;
      render();
      return;
    }

    if (action === "reply") {
      const id = Number(btn.dataset.id);
      if (Number.isInteger(id)) {
        replyTo = { id, author: btn.dataset.author || "" };
        render();
        app.querySelector<HTMLTextAreaElement>(".comments__textarea")?.focus();
      }
      return;
    }

    if (action === "delete") {
      const id = Number(btn.dataset.id);
      if (!Number.isInteger(id)) return;
      if (!window.confirm("删掉这条评论？")) return;
      void api(`/api/comments?id=${id}`, { method: "DELETE" })
        .then(() => {
          comments = comments.filter((c) => c.id !== id && c.parentId !== id);
          setNotice("");
          render();
        })
        .catch((err: unknown) => {
          setNotice(err instanceof Error ? err.message : "删除失败");
          render();
        });
    }
  });

  render();
  void Promise.all([loadUser(), loadComments()]).then(() => render());
}

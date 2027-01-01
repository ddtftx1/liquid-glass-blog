import { escapeHtml } from "./dom";
import { mountTurnstile, resetTurnstile } from "./turnstile";

interface User {
  id: number;
  name: string;
  role: string;
  owner?: boolean;
}

interface Account {
  email: string;
  provider: string;
  hasPassword: boolean;
}

interface Providers {
  github: boolean;
  githubOAuth: boolean;
  google: boolean;
  mail: boolean;
  turnstile: boolean;
  turnstileSiteKey: string;
}

interface GhState {
  deviceCode: string;
  userCode: string;
  verificationUri: string;
  interval: number;
  expiresAt: number;
}

/**
 * 独立登录页（/login.html）：登录前 = 第三方 + 邮箱验证码 / 密码；
 * 登录后 = 账号面板（第三方账号提示绑定邮箱、设置密码）。
 */
export function mountLogin(): void {
  const appNode = document.getElementById("login-app");
  if (!appNode) return;
  const app: HTMLElement = appNode;

  const query = new URLSearchParams(window.location.search);
  // next 只许站内路径：单斜杠开头、不是 //，也不能带反斜杠（"/\evil.com" 会被当成 //evil.com）
  const nextRaw = query.get("next") || "/";
  const next =
    nextRaw.startsWith("/") && !nextRaw.startsWith("//") && !/[\\\u0000-\u001f]/.test(nextRaw) ? nextRaw : "/";

  let user: User | null = null;
  let account: Account | null = null;
  let providers: Providers = { github: true, githubOAuth: false, google: false, mail: true, turnstile: false, turnstileSiteKey: "" };
  let loading = true;
  let busy = false;
  let notice = "";
  let noticeKind: "error" | "ok" | "" = "";
  let justThirdParty = query.get("welcome") === "1";

  let tab: "code" | "password" = "code";
  const draft = { email: "", code: "", account: "", password: "" };
  let turnstileToken = "";
  let turnstileWidget: string | null = null;
  let turnstileHost: HTMLElement | null = null;
  let sending = false;
  let cooldownUntil = 0;
  let tick: number | null = null;

  let gh: GhState | null = null;
  let ghStarting = false;
  let ghTimer: number | null = null;

  const bindDraft = { email: "", code: "" };
  let bindSending = false;
  let bindCooldownUntil = 0;

  let pwOld = "";
  let pwNew = "";

  function setNotice(text: string, kind: "error" | "ok" | "" = "error"): void {
    notice = text;
    noticeKind = kind;
  }

  function codeBtnLabel(): string {
    if (sending) return "发送中…";
    const left = Math.ceil((cooldownUntil - Date.now()) / 1000);
    return left > 0 ? `${left} 秒后重发` : "发送验证码";
  }

  function bindBtnLabel(): string {
    if (bindSending) return "发送中…";
    const left = Math.ceil((bindCooldownUntil - Date.now()) / 1000);
    return left > 0 ? `${left} 秒后重发` : "发送验证码";
  }

  function googleHref(): string {
    const back = `/login?next=${encodeURIComponent(next)}&welcome=1`;
    return `/api/auth?action=google&next=${encodeURIComponent(back)}`;
  }

  function ghPanelHtml(): string {
    if (!gh) return "";
    return `<div class="login__gh">
      <p>在 GitHub 打开 <a href="${escapeHtml(gh.verificationUri)}" target="_blank" rel="noopener noreferrer">${escapeHtml(gh.verificationUri.replace(/^https?:\/\//, ""))}</a>，输入下面这串设备码：</p>
      <p class="login__gh-code">${escapeHtml(gh.userCode)}</p>
      <p class="login__gh-hint">输入后不用刷新，这里会自动登录… <button type="button" class="login__link" data-action="gh-cancel">取消</button></p>
    </div>`;
  }

  function authHtml(): string {
    const oauth: string[] = [];
    if (providers.github) {
      const ghHref = `/api/auth?action=github&next=${encodeURIComponent(new URL(next, window.location.origin).href)}`;
      oauth.push(
        providers.githubOAuth
          ? `<a class="login__oauth-btn" href="${ghHref}">以 GitHub 继续</a>`
          : `<button type="button" class="login__oauth-btn" data-action="github-login"${ghStarting ? " disabled" : ""}>${ghStarting ? "正在联系 GitHub…" : "以 GitHub 继续"}</button>`,
      );
    }
    if (providers.google) {
      oauth.push(`<a class="login__oauth-btn" href="${googleHref()}">以 Google 继续</a>`);
    }

    const tabs = `<div class="login__tabs">
        <button type="button" class="login__tab${tab === "code" ? " is-on" : ""}" data-action="tab-code">邮箱验证码</button>
        <button type="button" class="login__tab${tab === "password" ? " is-on" : ""}" data-action="tab-password">密码登录</button>
      </div>`;

    const form =
      tab === "code"
        ? `<form class="login__form" data-form="code">
            ${tabs}
            <input class="login__input" name="email" type="email" placeholder="邮箱" autocomplete="email" maxlength="254" value="${escapeHtml(draft.email)}" required>
            <div class="login__row">
              <input class="login__input" name="code" inputmode="numeric" pattern="[0-9]*" maxlength="6" placeholder="6 位验证码" autocomplete="one-time-code" value="${escapeHtml(draft.code)}" required>
              <button class="login__btn login__btn--ghost" type="button" data-action="send-code"${sending || cooldownUntil > Date.now() ? " disabled" : ""}>${codeBtnLabel()}</button>
            </div>
            ${providers.turnstile ? `<div class="login__ts" data-turnstile></div>` : ""}
            <div class="login__actions">
              <button class="login__btn" type="submit">验证并登录</button>
            </div>
            <p class="login__hint">邮箱注册已经停了，这里只给注册过的邮箱登录。还没有账号？用上面的 GitHub 登录一次，会自动建号。第一次用某个邮箱发信时，Cloudflare 可能先发一封验证邮件，点一下里面的链接再回来点「发送验证码」。</p>
          </form>`
        : `<form class="login__form" data-form="password">
            ${tabs}
            <input class="login__input" name="account" type="text" placeholder="邮箱或昵称" autocomplete="username" value="${escapeHtml(draft.account)}" required>
            <input class="login__input" name="password" type="password" placeholder="密码" autocomplete="current-password" maxlength="64" value="${escapeHtml(draft.password)}" required>
            ${providers.turnstile ? `<div class="login__ts" data-turnstile></div>` : ""}
            <div class="login__actions">
              <button class="login__btn" type="submit">登录</button>
            </div>
            <p class="login__hint">还没有账号？用上面的 GitHub 登录一次，会自动建号。</p>
          </form>`;

    return `<section class="login__block">
        <p class="login__label">第三方账号</p>
        <div class="login__oauth">${oauth.join("")}</div>
        ${ghPanelHtml()}
      </section>
      <p class="login__or"><span>或者用邮箱</span></p>
      <section class="login__block">${form}</section>`;
  }

  function accountHtml(): string {
    const u = user as User;
    const acc = account || { email: "", provider: "email", hasPassword: false };
    const third = acc.provider === "github" || acc.provider === "google";
    const incomplete = !acc.email || !acc.hasPassword;
    const showTip = justThirdParty || (third && incomplete);

    const emailBlock = acc.email
      ? `<p class="login__bound">已绑定：<strong>${escapeHtml(acc.email)}</strong></p>`
      : `<p class="login__hint">还没绑定邮箱。绑一个以后可以用邮箱验证码或密码登录。</p>
        <form class="login__form" data-form="bind">
          <div class="login__row">
            <input class="login__input" name="email" type="email" placeholder="邮箱" autocomplete="email" maxlength="254" value="${escapeHtml(bindDraft.email)}" required>
            <button class="login__btn login__btn--ghost" type="button" data-action="bind-send"${bindSending || bindCooldownUntil > Date.now() ? " disabled" : ""}>${bindBtnLabel()}</button>
          </div>
          <div class="login__row">
            <input class="login__input" name="code" inputmode="numeric" pattern="[0-9]*" maxlength="6" placeholder="6 位验证码" autocomplete="one-time-code" value="${escapeHtml(bindDraft.code)}" required>
            <button class="login__btn" type="submit">绑定邮箱</button>
          </div>
        </form>`;

    const passwordBlock = `<p class="login__hint">${acc.hasPassword ? "已经设过密码了，输入原密码就能改。" : "还没设密码。设一个以后就能用邮箱 + 密码登录。"}</p>
      <form class="login__form" data-form="password-set">
        ${acc.hasPassword ? `<input class="login__input" name="oldPassword" type="password" placeholder="原密码" autocomplete="current-password" maxlength="64" value="${escapeHtml(pwOld)}" required>` : ""}
        <div class="login__row">
          <input class="login__input" name="password" type="password" placeholder="${acc.hasPassword ? "新密码（至少 6 位）" : "密码（至少 6 位）"}" autocomplete="new-password" maxlength="64" value="${escapeHtml(pwNew)}" required>
          <button class="login__btn" type="submit">${acc.hasPassword ? "修改密码" : "设置密码"}</button>
        </div>
      </form>`;

    return `<div class="login__me">
        <p class="login__who">以 <strong>${escapeHtml(u.name)}</strong>${u.role === "admin" ? ` <span class="login__badge">${u.owner === false ? "管理员" : "博主"}</span>` : ""} 的身份登录</p>
        <button type="button" class="login__link" data-action="logout">退出</button>
      </div>
      ${showTip ? `<p class="login__tip">第三方账号已经直接注册并登录了。推荐绑定邮箱、设个密码，这样以后不用第三方也能登录。</p>` : ""}
      <section class="login__block">
        <p class="login__label">邮箱</p>
        ${emailBlock}
      </section>
      <section class="login__block">
        <p class="login__label">密码</p>
        ${passwordBlock}
      </section>
      <div class="login__foot">
        <a class="login__btn login__btn--go" href="${escapeHtml(next)}">继续 →</a>
        ${u.role === "admin" ? `<a class="login__btn" href="/admin.html">后台</a>` : ""}
      </div>`;
  }

  function render(): void {
    const noticeHtml = notice
      ? `<p class="login__notice${noticeKind === "ok" ? " is-ok" : ""}" role="status">${escapeHtml(notice)}</p>`
      : "";
    let body = "";
    if (loading) body = `<p class="login__loading">正在检查登录状态…</p>`;
    else body = user ? accountHtml() : authHtml();
    app.innerHTML = `${noticeHtml}${body}`;
    syncTurnstile();
  }

  /** 重绘后把 Turnstile widget 挂回去（每次 innerHTML 都会把旧的清掉） */
  function syncTurnstile(): void {
    const host = app.querySelector<HTMLElement>("[data-turnstile]");
    if (!host || !providers.turnstile || !providers.turnstileSiteKey) return;
    if (host === turnstileHost && turnstileWidget) return;
    turnstileHost = host;
    turnstileToken = "";
    turnstileWidget = mountTurnstile({
      siteKey: providers.turnstileSiteKey,
      action: "login",
      container: host,
      onToken: (t) => {
        turnstileToken = t;
      },
    });
  }

  function takeTurnstileToken(): string {
    const t = turnstileToken;
    return t;
  }

  function clearTurnstile(): void {
    turnstileToken = "";
    resetTurnstile(turnstileWidget);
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
      /* 不是 JSON */
    }
    if (!res.ok || data.ok !== true) {
      const message = typeof data.error === "string" ? data.error : "请求没成功，稍后再试";
      throw new Error(message);
    }
    return data;
  }

  /** 2025 / 2026 两个域名之间同步登录态：拿一张一次性票去另一个域名换 cookie，再跳回来 */
  async function syncOtherDomain(back: string): Promise<boolean> {
    const hosts = ["mydesktop2026.dpdns.org", "mydesktop2025.dpdns.org"];
    const host = window.location.hostname;
    const mine = hosts.find((d) => host === d || host.endsWith(`.${d}`));
    if (!mine) return false;
    const peer = hosts.find((d) => d !== mine);
    if (!peer) return false;
    try {
      const res = await api("/api/auth", { method: "POST", body: JSON.stringify({ action: "sso-ticket" }) });
      const ticket = typeof res.ticket === "string" ? res.ticket : "";
      if (!ticket) return false;
      const backUrl = new URL(back, window.location.origin).href;
      window.location.href = `https://${peer}/api/auth?action=sso-finish&ticket=${encodeURIComponent(ticket)}&next=${encodeURIComponent(backUrl)}`;
      return true;
    } catch {
      return false;
    }
  }

  /** 所有登录成功的地方都走这里：先同步另一个域名，再回到 next */
  async function afterLogin(back: string): Promise<void> {
    setNotice("登录成功，正在返回…", "ok");
    const jumped = await syncOtherDomain(back);
    if (!jumped) window.location.href = back;
  }

  function startTick(): void {
    if (tick !== null) return;
    tick = window.setInterval(() => {
      if (cooldownUntil <= Date.now() && bindCooldownUntil <= Date.now()) {
        if (tick !== null) window.clearInterval(tick);
        tick = null;
      }
      const a = app.querySelector<HTMLButtonElement>('[data-action="send-code"]');
      if (a) {
        a.textContent = codeBtnLabel();
        a.disabled = sending || cooldownUntil > Date.now();
      }
      const b = app.querySelector<HTMLButtonElement>('[data-action="bind-send"]');
      if (b) {
        b.textContent = bindBtnLabel();
        b.disabled = bindSending || bindCooldownUntil > Date.now();
      }
    }, 1000);
  }

  function stopGhPoll(): void {
    if (ghTimer !== null) {
      window.clearTimeout(ghTimer);
      ghTimer = null;
    }
  }

  function startGhPoll(state: GhState): void {
    stopGhPoll();
    const step = (): void => {
      if (!gh || gh.deviceCode !== state.deviceCode) return;
      if (Date.now() > state.expiresAt) {
        gh = null;
        setNotice("设备码过期了，再点一次 GitHub 登录。");
        render();
        return;
      }
      void api("/api/auth", { method: "POST", body: JSON.stringify({ action: "github-poll", deviceCode: state.deviceCode }) })
        .then((res) => {
          if (res.pending) {
            ghTimer = window.setTimeout(step, Math.max(5, state.interval) * 1000);
            return;
          }
          gh = null;
          setNotice("已通过 GitHub 登录。", "ok");
          justThirdParty = true;
          const back = `${window.location.pathname}${window.location.search ? `${window.location.search}&` : "?"}welcome=1`;
          void syncOtherDomain(back).then((jumped) => {
            if (!jumped) return refreshAuth();
            return undefined;
          });
          return undefined;
        })
        .catch((err: unknown) => {
          gh = null;
          setNotice(err instanceof Error ? err.message : "GitHub 登录失败");
          render();
        });
    };
    ghTimer = window.setTimeout(step, Math.max(5, state.interval) * 1000);
  }

  async function refreshAuth(): Promise<void> {
    try {
      const data = await api("/api/auth");
      user = (data.user as User | null) || null;
      account = (data.account as Account | null) || null;
      const p = data.providers as Partial<Providers> | undefined;
      if (p) {
        providers = {
          github: p.github !== false,
          githubOAuth: Boolean(p.githubOAuth),
          google: Boolean(p.google),
          mail: p.mail !== false,
          turnstile: Boolean(p.turnstile),
          turnstileSiteKey: typeof p.turnstileSiteKey === "string" ? p.turnstileSiteKey : "",
        };
      }
    } catch {
      /* 保持原状态 */
    }
    loading = false;
    render();
  }

  app.addEventListener("submit", (event) => {
    const form = event.target as HTMLFormElement;
    const kind = form.dataset.form;
    if (!kind || busy) return;
    event.preventDefault();

    if (kind === "code") {
      const data = new FormData(form);
      draft.email = String(data.get("email") || "").trim();
      draft.code = String(data.get("code") || "").trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email)) {
        setNotice("邮箱格式不太对");
        render();
        return;
      }
      if (!/^\d{6}$/.test(draft.code)) {
        setNotice("验证码是 6 位数字");
        render();
        return;
      }
      busy = true;
      void api("/api/auth", {
        method: "POST",
        body: JSON.stringify({ action: "verify", email: draft.email, code: draft.code, turnstileToken: takeTurnstileToken() }),
      })
        .then(async () => {
          await afterLogin(next);
        })
        .catch((err: unknown) => {
          setNotice(err instanceof Error ? err.message : "登录失败");
          clearTurnstile();
        })
        .finally(() => {
          busy = false;
          render();
        });
      return;
    }

    if (kind === "password") {
      const data = new FormData(form);
      draft.account = String(data.get("account") || "").trim();
      draft.password = String(data.get("password") || "");
      const base = draft.account.includes("@")
        ? { action: "login", email: draft.account, password: draft.password }
        : { action: "login", name: draft.account, password: draft.password };
      const body = { ...base, turnstileToken: takeTurnstileToken() };
      busy = true;
      void api("/api/auth", { method: "POST", body: JSON.stringify(body) })
        .then(async () => {
          await afterLogin(next);
        })
        .catch((err: unknown) => {
          setNotice(err instanceof Error ? err.message : "登录失败");
          clearTurnstile();
        })
        .finally(() => {
          busy = false;
          render();
        });
      return;
    }

    if (kind === "bind") {
      const data = new FormData(form);
      bindDraft.email = String(data.get("email") || "").trim();
      bindDraft.code = String(data.get("code") || "").trim();
      busy = true;
      void api("/api/auth", { method: "POST", body: JSON.stringify({ action: "bind-email", email: bindDraft.email, code: bindDraft.code }) })
        .then((res) => {
          if (res.user) user = res.user as User;
          if (res.account) account = res.account as Account;
          bindDraft.code = "";
          setNotice(typeof res.message === "string" ? res.message : "邮箱绑定好了。", "ok");
        })
        .catch((err: unknown) => {
          setNotice(err instanceof Error ? err.message : "绑定失败");
        })
        .finally(() => {
          busy = false;
          render();
        });
      return;
    }

    if (kind === "password-set") {
      const data = new FormData(form);
      pwOld = String(data.get("oldPassword") || "");
      pwNew = String(data.get("password") || "");
      busy = true;
      void api("/api/auth", {
        method: "POST",
        body: JSON.stringify({ action: "set-password", password: pwNew, oldPassword: pwOld }),
      })
        .then((res) => {
          if (res.account) account = res.account as Account;
          pwOld = "";
          pwNew = "";
          setNotice(typeof res.message === "string" ? res.message : "密码设好了。", "ok");
        })
        .catch((err: unknown) => {
          setNotice(err instanceof Error ? err.message : "设置密码失败");
        })
        .finally(() => {
          busy = false;
          render();
        });
    }
  });

  app.addEventListener("input", (event) => {
    const el = event.target as HTMLInputElement;
    if (!el || !el.matches("input[name]")) return;
    const form = el.closest("form") as HTMLFormElement | null;
    const kind = form?.dataset.form || "";
    const key = el.name;
    const value = el.value;
    if (kind === "bind") {
      if (key === "email" || key === "code") bindDraft[key] = value;
    } else if (kind === "password-set") {
      if (key === "password") pwNew = value;
      if (key === "oldPassword") pwOld = value;
    } else if (kind === "code" || kind === "password") {
      if (key === "email" || key === "code" || key === "account" || key === "password") {
        draft[key] = value;
      }
    }
  });

  app.addEventListener("click", (event) => {
    const btn = (event.target as HTMLElement).closest<HTMLElement>("[data-action]");
    if (!btn) return;
    const action = btn.dataset.action;

    if (action === "tab-code" || action === "tab-password") {
      tab = action === "tab-code" ? "code" : "password";
      setNotice("");
      render();
      return;
    }

    if (action === "send-code") {
      if (sending) return;
      const email = draft.email.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        setNotice("先填一个正确的邮箱");
        render();
        return;
      }
      sending = true;
      setNotice("");
      render();
      void api("/api/auth", { method: "POST", body: JSON.stringify({ action: "send-code", email, turnstileToken: takeTurnstileToken() }) })
        .then((res) => {
          const msg = typeof res.message === "string" ? res.message : "验证码已发到邮箱。";
          if (res.pendingVerify) {
            setNotice(msg, "ok");
          } else {
            cooldownUntil = Date.now() + 60_000;
            startTick();
            setNotice(res.exists ? `${msg} 这个邮箱已经注册过，验证后直接登录。` : `${msg} 不过这个邮箱还没注册过——用 GitHub 登录一次会自动建号。`, "ok");
          }
        })
        .catch((err: unknown) => {
          setNotice(err instanceof Error ? err.message : "验证码没发出去");
          clearTurnstile();
        })
        .finally(() => {
          sending = false;
          render();
        });
      return;
    }

    if (action === "bind-send") {
      if (bindSending) return;
      const email = bindDraft.email.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        setNotice("先填一个正确的邮箱");
        render();
        return;
      }
      bindSending = true;
      setNotice("");
      render();
      void api("/api/auth", { method: "POST", body: JSON.stringify({ action: "send-code", email }) })
        .then((res) => {
          const msg = typeof res.message === "string" ? res.message : "验证码已发到邮箱。";
          if (res.pendingVerify) {
            setNotice(msg, "ok");
          } else {
            bindCooldownUntil = Date.now() + 60_000;
            startTick();
            setNotice(msg, "ok");
          }
        })
        .catch((err: unknown) => {
          setNotice(err instanceof Error ? err.message : "验证码没发出去");
        })
        .finally(() => {
          bindSending = false;
          render();
        });
      return;
    }

    if (action === "github-login") {
      if (ghStarting) return;
      ghStarting = true;
      setNotice("");
      render();
      void api("/api/auth", { method: "POST", body: JSON.stringify({ action: "github-start" }) })
        .then((res) => {
          gh = {
            deviceCode: String(res.deviceCode || ""),
            userCode: String(res.userCode || ""),
            verificationUri: String(res.verificationUri || "https://github.com/login/device"),
            interval: Number(res.interval || 5),
            expiresAt: Date.now() + Number(res.expiresIn || 900) * 1000,
          };
          startGhPoll(gh);
        })
        .catch((err: unknown) => {
          setNotice(err instanceof Error ? err.message : "GitHub 登录暂时不可用");
        })
        .finally(() => {
          ghStarting = false;
          render();
        });
      return;
    }

    if (action === "gh-cancel") {
      stopGhPoll();
      gh = null;
      render();
      return;
    }

    if (action === "logout") {
      stopGhPoll();
      void api("/api/auth", { method: "POST", body: JSON.stringify({ action: "logout" }) }).catch(() => undefined);
      user = null;
      account = null;
      justThirdParty = false;
      setNotice("已退出登录。", "ok");
      render();
    }
  });

  const loginFlag = query.get("login");
  if (loginFlag === "google_failed") setNotice("Google 登录没成功，再试一次。");
  else if (loginFlag === "google_unset") setNotice("Google 登录还没配置好。");

  render();
  void refreshAuth();
}

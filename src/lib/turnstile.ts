/**
 * Cloudflare Turnstile 前端小助手（评论 / 登录前的人机验证）
 * - 脚本按需加载（只在服务端说开启了验证时才拉）
 * - render 后返回 widget id，提交失败 / 过期时 reset
 * 服务端开关看 `/api/auth` 返回的 providers.turnstile / providers.turnstileSiteKey。
 */

declare global {
  interface Window {
    turnstile?: {
      render(container: HTMLElement | string, opts: Record<string, unknown>): string;
      reset(widgetId?: string): void;
      remove(widgetId?: string): void;
    };
  }
}

const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let loading: Promise<void> | null = null;

export function loadTurnstile(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  if (loading) return loading;
  loading = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.addEventListener("load", () => resolve(), { once: true });
    script.addEventListener("error", () => {
      loading = null;
      reject(new Error("turnstile_load_failed"));
    }, { once: true });
    document.head.appendChild(script);
  });
  return loading;
}

export interface TurnstileMountOptions {
  siteKey: string;
  action: string;
  container: HTMLElement;
  onToken: (token: string) => void;
  onExpire?: () => void;
  onError?: () => void;
}

/** 把一个 Turnstile widget 挂到某个容器里；返回 widget id（拿不到就 null） */
export function mountTurnstile(opts: TurnstileMountOptions): string | null {
  const renderNow = (): string | null => {
    if (!window.turnstile || !opts.container.isConnected) return null;
    try {
      return window.turnstile.render(opts.container, {
        sitekey: opts.siteKey,
        action: opts.action,
        callback: (token: string) => opts.onToken(token),
        "expired-callback": () => {
          opts.onToken("");
          opts.onExpire?.();
        },
        "error-callback": () => {
          opts.onToken("");
          opts.onError?.();
        },
      });
    } catch {
      return null;
    }
  };

  if (window.turnstile) return renderNow();
  let id: string | null = null;
  void loadTurnstile()
    .then(() => {
      id = renderNow();
    })
    .catch(() => opts.onError?.());
  return null;
}

export function resetTurnstile(widgetId: string | null): void {
  if (!widgetId || !window.turnstile) return;
  try {
    window.turnstile.reset(widgetId);
  } catch {
    /* 忽略 */
  }
}

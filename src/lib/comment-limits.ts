/**
 * 评论字数 / 链接数限制（docs/04 §7 的前端那一半）
 *
 * Artalk 服务端没有「评论长度上限 / 链接数」配置项，所以：
 * - 字数上限：给 Artalk 的 textarea 加 maxlength，并在下面挂一行小字计数
 * - 字数下限：发送前拦一下，少于 2 个字不发
 * - 链接数：超过 2 个只在计数行里提醒「会先进审核」（真拦截要靠反代/插件，见文档）
 */

export const COMMENT_LIMITS = {
  maxChars: 1000,
  minChars: 2,
  maxLinks: 2,
} as const;

function countLinks(text: string): number {
  return (text.match(/https?:\/\/|www\./gi) || []).length;
}

export function initCommentLimits(container: HTMLElement): void {
  let textarea: HTMLTextAreaElement | null = null;
  let hint: HTMLParagraphElement | null = null;

  function refresh(): void {
    if (!textarea || !hint) return;
    const text = textarea.value.trim();
    const links = countLinks(text);
    const length = Math.min(textarea.value.length, COMMENT_LIMITS.maxChars);
    const parts = [`${length} / ${COMMENT_LIMITS.maxChars} 字`];
    if (links > COMMENT_LIMITS.maxLinks) parts.push(`含 ${links} 个链接，会先进审核`);
    hint.textContent = parts.join(" · ");
    hint.classList.toggle("is-warn", links > COMMENT_LIMITS.maxLinks);
  }

  function attach(ta: HTMLTextAreaElement): void {
    if (ta === textarea) return;
    textarea = ta;
    ta.maxLength = COMMENT_LIMITS.maxChars;

    hint = document.createElement("p");
    hint.className = "comment-limit";
    hint.setAttribute("role", "status");
    const wrap = ta.closest(".atk-textarea-wrap");
    if (wrap) wrap.insertAdjacentElement("afterend", hint);
    else ta.insertAdjacentElement("afterend", hint);

    ta.addEventListener("input", refresh);
    refresh();
  }

  // Artalk 的编辑器可能同步就渲染好了，也可能异步挂载（还要等 Artalk.js 下载完）：
  // 先立刻查一次已经存在的输入框，再用 MutationObserver 等后出现的
  const observer = new MutationObserver(() => {
    const ta = container.querySelector<HTMLTextAreaElement>(".atk-textarea");
    if (ta) attach(ta);
  });
  observer.observe(container, { childList: true, subtree: true });
  const existing = container.querySelector<HTMLTextAreaElement>(".atk-textarea");
  if (existing) attach(existing);

  // 少于 2 个字不让发：在捕获阶段拦，抢在 Artalk 自己的提交处理之前
  container.addEventListener(
    "click",
    (event) => {
      const target = event.target as Element | null;
      if (!target || typeof target.closest !== "function") return;
      if (!target.closest(".atk-send-btn")) return;
      if (!textarea) return;
      if (textarea.value.trim().length >= COMMENT_LIMITS.minChars) return;

      event.preventDefault();
      event.stopPropagation();
      if (hint) {
        hint.textContent = `至少写 ${COMMENT_LIMITS.minChars} 个字再发。`;
        hint.classList.add("is-warn");
      }
      textarea.focus();
    },
    true,
  );
}

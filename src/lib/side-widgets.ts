/**
 * 首页侧栏小组件（照 upxuu.com 的侧边栏形式）：
 *  - 创作日历：哪一天写过文章就点一个小圆点，点日期看当天的文章；可翻月
 *  - 归档目录：按年月折叠的文章列表（最新一个月默认展开）
 * 数据来自 getAllPosts()（构建期文章 + 后台文章合并后的列表）。
 */
import { escapeHtml } from "./dom";
import { postUrl, type Post } from "./posts";

const pad = (n: number): string => String(n).padStart(2, "0");

function dayKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function mountCalendar(box: HTMLElement, byDay: Map<string, Post[]>, dated: Post[]): void {
  if (!dated.length) {
    box.innerHTML = `<p class="side__empty">还没有文章。</p>`;
    return;
  }

  // 默认停在哪个月：最新一篇所在的月份（和 upxuu 的日历一样）
  const latest = dated[0].date.slice(0, 10);
  const [ly, lm] = latest.split("-").map(Number);
  let year = ly;
  let month = lm - 1; // 0–11
  let selected = "";

  box.innerHTML = `<div class="cal">
    <div class="cal__bar">
      <button type="button" class="cal__nav" data-cal="prev" aria-label="上个月">‹</button>
      <p class="cal__month" data-cal-month></p>
      <button type="button" class="cal__nav" data-cal="next" aria-label="下个月">›</button>
    </div>
    <div class="cal__week" aria-hidden="true"><span>日</span><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span></div>
    <div class="cal__grid" data-cal-grid></div>
    <div class="cal__posts" data-cal-posts hidden></div>
  </div>`;

  const monthEl = box.querySelector<HTMLElement>("[data-cal-month]");
  const gridEl = box.querySelector<HTMLElement>("[data-cal-grid]");
  const postsEl = box.querySelector<HTMLElement>("[data-cal-posts]");
  if (!monthEl || !gridEl || !postsEl) return;

  const renderMonth = (): void => {
    monthEl.textContent = `${year} / ${pad(month + 1)}`;
    const firstDow = new Date(year, month, 1).getDay();
    const days = new Date(year, month + 1, 0).getDate();
    const today = dayKey(new Date());
    const cells: string[] = [];
    for (let i = 0; i < firstDow; i++) cells.push(`<span class="cal__day cal__day--blank"></span>`);
    for (let d = 1; d <= days; d++) {
      const key = `${year}-${pad(month + 1)}-${pad(d)}`;
      const list = byDay.get(key);
      if (list) {
        const on = selected === key;
        cells.push(
          `<button type="button" class="cal__day cal__day--has${key === today ? " cal__day--today" : ""}" data-day="${key}" aria-pressed="${on}" aria-label="${key}，${list.length} 篇文章">${d}</button>`,
        );
      } else {
        cells.push(`<span class="cal__day${key === today ? " cal__day--today" : ""}">${d}</span>`);
      }
    }
    gridEl.innerHTML = cells.join("");
  };

  const renderPosts = (): void => {
    const list = selected ? byDay.get(selected) ?? [] : [];
    postsEl.hidden = !list.length;
    postsEl.innerHTML = list
      .map(
        (p) =>
          `<a class="cal__post" href="${postUrl(p.slug)}"><span class="cal__post-title">${escapeHtml(p.title)}</span><span class="cal__post-sum">${escapeHtml(p.summary)}</span></a>`,
      )
      .join("");
  };

  box.addEventListener("click", (event) => {
    const target = event.target as HTMLElement;
    const nav = target.closest<HTMLElement>("[data-cal]");
    if (nav) {
      if (nav.dataset.cal === "prev") {
        month -= 1;
        if (month < 0) {
          month = 11;
          year -= 1;
        }
      } else {
        month += 1;
        if (month > 11) {
          month = 0;
          year += 1;
        }
      }
      selected = "";
      renderMonth();
      renderPosts();
      return;
    }
    const day = target.closest<HTMLElement>("[data-day]");
    if (day) {
      const key = day.dataset.day || "";
      selected = selected === key ? "" : key;
      renderMonth();
      renderPosts();
    }
  });

  renderMonth();
}

function mountArchive(box: HTMLElement, dated: Post[]): void {
  if (!dated.length) {
    box.innerHTML = `<p class="side__empty">还没有文章。</p>`;
    return;
  }
  const byMonth = new Map<string, Post[]>();
  for (const p of dated) {
    const ym = p.date.slice(0, 7);
    const list = byMonth.get(ym) ?? [];
    list.push(p);
    byMonth.set(ym, list);
  }
  const months = [...byMonth.keys()].sort((a, b) => b.localeCompare(a));
  box.innerHTML = months
    .map((ym, i) => {
      const [yy, mm] = ym.split("-");
      const list = byMonth.get(ym) ?? [];
      const items = list
        .map(
          (p) =>
            `<li><a href="${postUrl(p.slug)}"><time datetime="${escapeHtml(p.date)}">${escapeHtml(p.date.slice(5, 10))}</time>${escapeHtml(p.title)}</a></li>`,
        )
        .join("");
      return `<details class="arch"${i === 0 ? " open" : ""}>
        <summary class="arch__head"><span class="arch__month">${yy} 年 ${Number(mm)} 月</span><span class="arch__n">${list.length} 篇</span></summary>
        <ol class="arch__posts">${items}</ol>
      </details>`;
    })
    .join("");
}

export function initSideWidgets(posts: Post[]): void {
  const calBox = document.getElementById("side-cal");
  const archBox = document.getElementById("side-arch");
  if (!calBox && !archBox) return;

  const dated = posts.filter((p) => /^\d{4}-\d{2}-\d{2}/.test(p.date));
  const byDay = new Map<string, Post[]>();
  for (const p of dated) {
    const day = p.date.slice(0, 10);
    const list = byDay.get(day) ?? [];
    list.push(p);
    byDay.set(day, list);
  }
  if (calBox) mountCalendar(calBox, byDay, dated);
  if (archBox) mountArchive(archBox, dated);
}

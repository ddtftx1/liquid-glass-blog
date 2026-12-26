import "./styles/fonts.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/wallpaper.css";
import "./styles/glass.css";
import "./styles/layout.css";

import { escapeHtml } from "./lib/dom";
import { posts } from "./lib/posts";
import { initCommon } from "./lib/boot";
import { renderLineChart, type ChartPoint } from "./lib/chart";
import activityData from "./generated/activity.json";
import talksData from "./generated/talks.json";

interface Activity {
  days: Record<string, number>;
  total: number;
  first: string | null;
  last: string | null;
  generatedAt: string;
}

const activity = activityData as Activity;
const talks = (talksData as { talks?: unknown[] }).talks ?? [];
const totalWords = posts.reduce((sum, p) => sum + (p.words || 0), 0);
const activeDays = Object.keys(activity.days).length;

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function localDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function shortDate(d: Date): string {
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function parseDay(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function addDays(d: Date, days: number): Date {
  const next = new Date(d);
  next.setDate(next.getDate() + days);
  return next;
}

function startOfWeek(d: Date): Date {
  const next = new Date(d);
  next.setDate(next.getDate() - ((next.getDay() + 6) % 7));
  next.setHours(0, 0, 0, 0);
  return next;
}

/* ── 建站统计 ── */
function renderStats(): void {
  const grid = document.getElementById("stats-grid");
  const note = document.getElementById("stats-note");
  if (!grid) return;

  const entries = Object.entries(activity.days).sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0]));
  const best = entries[0];
  const first = activity.first;
  const daysSince = first
    ? Math.max(1, Math.floor((Date.now() - parseDay(first).getTime()) / 86_400_000) + 1)
    : 0;

  const metrics: { label: string; value: string; hint: string }[] = [
    { label: "提交总数", value: String(activity.total), hint: "git 全仓库" },
    { label: "有更新的天数", value: String(activeDays), hint: first ? `从 ${first} 起` : "还没有记录" },
    { label: "正文总字数", value: `${(totalWords / 1000).toFixed(1)}k`, hint: `${posts.length} 篇文章` },
    { label: "说说", value: String(talks.length), hint: "短动态" },
    {
      label: "最勤奋的一天",
      value: best ? String(best[1]) : "—",
      hint: best ? best[0] : "还没有提交",
    },
    { label: "已航行", value: daysSince ? `${daysSince} 天` : "—", hint: "从第一次提交算起" },
  ];

  grid.innerHTML = metrics
    .map(
      (m) => `<div class="stats-grid__item">
        <dt>${escapeHtml(m.label)}</dt>
        <dd>${escapeHtml(m.value)}</dd>
        <span class="stats-grid__hint">${escapeHtml(m.hint)}</span>
      </div>`,
    )
    .join("");

  if (note) {
    const at = new Date(activity.generatedAt);
    note.textContent = `数据在构建时从 git 历史与文章生成 · 最后生成于 ${at.toLocaleString("zh-CN", { hour12: false })}`;
  }
}

/* ── 创作日历：今年的提交热力图 ── */
function renderHeatmap(): void {
  const box = document.getElementById("heatmap");
  const yearEl = document.getElementById("cal-year");
  if (!box) return;

  const yearKey = (activity.last || localDate(new Date())).slice(0, 4);
  const year = Number(yearKey);
  const start = new Date(year, 0, 1);
  const end = new Date(year, 11, 31);
  const dayCount = Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1;
  const leading = (start.getDay() + 6) % 7; // 周一为一周的开头
  const cells = Math.ceil((leading + dayCount) / 7) * 7;

  if (yearEl) yearEl.textContent = `${year} 年 · 每格一天`;

  let html = "";
  for (let i = 0; i < cells; i++) {
    const offset = i - leading;
    if (offset < 0 || offset >= dayCount) {
      html += `<i class="heatmap__cell heatmap__cell--blank" aria-hidden="true"></i>`;
      continue;
    }
    const day = new Date(year, 0, 1 + offset);
    const key = localDate(day);
    const count = activity.days[key] ?? 0;
    const level = count === 0 ? 0 : count === 1 ? 1 : count <= 3 ? 2 : count <= 6 ? 3 : 4;
    html += `<i class="heatmap__cell" data-level="${level}" title="${key} · ${count} 次提交" aria-label="${key}，${count} 次提交"></i>`;
  }
  box.innerHTML = html;
  box.setAttribute("role", "img");
  box.setAttribute("aria-label", `${year} 年提交热力图`);
}

/* ── 字数增长：按月累计字数 ── */
function renderWordsChart(): void {
  const box = document.getElementById("words-chart");
  if (!box) return;

  const byMonth = new Map<string, number>();
  for (const post of posts) {
    const month = post.date.slice(0, 7);
    byMonth.set(month, (byMonth.get(month) ?? 0) + (post.words || 0));
  }
  const months = [...byMonth.keys()].sort();
  const points: ChartPoint[] = [];
  let sum = 0;
  for (const month of months) {
    sum += byMonth.get(month) ?? 0;
    points.push({ label: month, detail: `${month.replace("-", " 年 ")} 月`, value: sum });
  }
  renderLineChart(box, { points, unit: "字", area: true, height: 200 });
}

/* ── 提交折线图：窗口切换 + 滚动均值 ── */
type RangeKey = "30" | "90" | "365" | "all";

interface Bucket {
  label: string;
  detail: string;
  value: number;
}

const RANGE_LABEL: Record<RangeKey, string> = {
  "30": "近 30 天",
  "90": "近 90 天",
  "365": "近一年",
  all: "全部",
};

function daysInRange(range: RangeKey): { start: Date; end: Date } {
  const endDate = parseDay(localDate(new Date()));
  if (range === "all") {
    const first = activity.first ? parseDay(activity.first) : addDays(endDate, -29);
    return { start: first, end: endDate };
  }
  const span = Number(range);
  return { start: addDays(endDate, -(span - 1)), end: endDate };
}

function buildBuckets(range: RangeKey): { buckets: Bucket[]; unit: string; avgWindow: number; avgLabel: string } {
  const { start, end } = daysInRange(range);
  const totalDays = Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1;
  const useMonth = range === "all" && totalDays > 400;
  const useWeek = range === "365" || (range === "all" && !useMonth && totalDays > 90);

  const buckets: Bucket[] = [];
  if (useMonth) {
    let cursor = new Date(start.getFullYear(), start.getMonth(), 1);
    while (cursor <= end) {
      const key = `${cursor.getFullYear()}-${pad(cursor.getMonth() + 1)}`;
      let value = 0;
      for (const [day, count] of Object.entries(activity.days)) {
        if (day.startsWith(key)) value += count;
      }
      buckets.push({
        label: key,
        detail: `${cursor.getFullYear()} 年 ${cursor.getMonth() + 1} 月`,
        value,
      });
      cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
    }
    return { buckets, unit: "次提交", avgWindow: 3, avgLabel: "3 个月均值" };
  }

  if (useWeek) {
    let cursor = startOfWeek(start);
    while (cursor <= end) {
      const key = localDate(cursor);
      let value = 0;
      for (let i = 0; i < 7; i++) {
        const day = localDate(addDays(cursor, i));
        value += activity.days[day] ?? 0;
      }
      buckets.push({
        label: shortDate(cursor),
        detail: `${shortDate(cursor)} 起一周`,
        value,
      });
      cursor = addDays(cursor, 7);
    }
    return { buckets, unit: "次提交", avgWindow: 4, avgLabel: "4 周均值" };
  }

  for (let i = 0; i < totalDays; i++) {
    const day = addDays(start, i);
    const key = localDate(day);
    buckets.push({
      label: shortDate(day),
      detail: key,
      value: activity.days[key] ?? 0,
    });
  }
  return { buckets, unit: "次提交", avgWindow: 7, avgLabel: "7 日均值" };
}

let currentRange: RangeKey = "30";

function renderCommitChart(): void {
  const box = document.getElementById("commit-chart");
  const caption = document.getElementById("commit-caption");
  const legendAvg = document.getElementById("legend-avg-label");
  if (!box) return;

  const { buckets, unit, avgWindow, avgLabel } = buildBuckets(currentRange);
  const total = buckets.reduce((sum, b) => sum + b.value, 0);
  const peak = buckets.reduce((best, b) => (b.value > best.value ? b : best), buckets[0] ?? { value: 0, detail: "" });

  if (caption) {
    const windowText = RANGE_LABEL[currentRange];
    const peakText = peak && peak.value > 0 ? ` · 峰值 ${peak.value} 次（${peak.detail}）` : "";
    caption.textContent = `${windowText} · 共 ${total} 次提交${peakText} · 悬停查看明细`;
  }
  if (legendAvg) legendAvg.textContent = avgLabel;

  renderLineChart(box, {
    points: buckets.map((b) => ({ label: b.label, detail: b.detail, value: b.value })),
    unit,
    averageWindow: avgWindow,
    averageLabel: avgLabel,
    height: 220,
  });
}

function initCommitToolbar(): void {
  const buttons = [...document.querySelectorAll<HTMLButtonElement>("[data-range]")];
  for (const btn of buttons) {
    btn.addEventListener("click", () => {
      const range = btn.dataset.range as RangeKey;
      if (!range || range === currentRange) return;
      currentRange = range;
      for (const b of buttons) b.setAttribute("aria-pressed", b === btn ? "true" : "false");
      renderCommitChart();
    });
  }
  renderCommitChart();
}

/* ── 服务状态 ── */
async function renderServiceStatus(): Promise<void> {
  const list = document.getElementById("svc-list");
  if (!list) return;

  const checks: { name: string; url: string; method: "HEAD" | "GET"; kind: "page" | "json" | "feed" }[] = [
    { name: "站点首页", url: "/", method: "HEAD", kind: "page" },
    { name: "壁纸接口", url: "/api/wallpaper?meta=1", method: "GET", kind: "json" },
    { name: "RSS 订阅", url: "/feed.xml", method: "GET", kind: "feed" },
  ];

  list.innerHTML = checks
    .map(
      (c) => `<li class="svc__item" data-svc="${escapeHtml(c.url)}">
        <span class="svc__name">${escapeHtml(c.name)}</span>
        <span class="svc__state">检查中…</span>
      </li>`,
    )
    .join("");

  await Promise.all(
    checks.map(async (c) => {
      const item = list.querySelector<HTMLElement>(`[data-svc="${CSS.escape(c.url)}"]`);
      const state = item?.querySelector<HTMLElement>(".svc__state");
      if (!item || !state) return;
      const started = performance.now();
      try {
        const res = await fetch(c.url, { method: c.method, cache: "no-store" });
        const ms = Math.round(performance.now() - started);
        let ok = res.ok;
        if (ok && c.kind === "json") {
          try {
            const data = (await res.json()) as { ok?: boolean; sources?: unknown };
            ok = data?.ok === true && Array.isArray(data.sources);
          } catch {
            ok = false;
          }
        } else if (ok && c.kind === "feed") {
          ok = /xml|rss|atom/i.test(res.headers.get("content-type") ?? "");
        }
        item.classList.toggle("is-ok", ok);
        item.classList.toggle("is-bad", !ok);
        state.textContent = ok ? `正常 · ${ms} ms` : `异常 · ${res.status}`;
      } catch {
        item.classList.add("is-bad");
        state.textContent = "不可达";
      }
    }),
  );
}

renderStats();
renderHeatmap();
renderWordsChart();
initCommitToolbar();
void renderServiceStatus();
initCommon("stats");

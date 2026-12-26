/**
 * 极简 SVG 折线图：窗口切换 / 悬停明细 / 可选滚动均值。
 * 不引第三方库；每次按容器实际宽度重画，字号不会跟着缩放。
 */

export interface ChartPoint {
  /** 横轴显示的名字（要短，如 12-26 / 2026-12） */
  label: string;
  /** 悬停时显示的完整名字；不写就用 label */
  detail?: string;
  value: number;
}

export interface LineChartOptions {
  points: ChartPoint[];
  /** 数值单位，如「次提交」「字」 */
  unit: string;
  /** 滚动平均的窗口（点数）；不传 / <2 就不画 */
  averageWindow?: number;
  averageLabel?: string;
  height?: number;
  /** 曲线下面填一层淡色（字数累计这种只增的曲线用） */
  area?: boolean;
}

const observed = new WeakMap<HTMLElement, ResizeObserver>();
const optionsMap = new WeakMap<HTMLElement, LineChartOptions>();

function niceMax(value: number): number {
  if (value <= 4) return 4;
  const pow = 10 ** Math.floor(Math.log10(value));
  const n = value / pow;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return step * pow;
}

function fmt(value: number): string {
  if (value >= 10000) return `${(value / 10000).toFixed(1)}万`;
  if (value >= 1000) return `${(value / 1000).toFixed(1)}k`;
  return String(Math.round(value * 10) / 10);
}

function movingAverage(values: number[], window: number): number[] {
  return values.map((_, i) => {
    const from = Math.max(0, i - window + 1);
    const slice = values.slice(from, i + 1);
    return slice.reduce((a, b) => a + b, 0) / slice.length;
  });
}

function draw(container: HTMLElement, opts: LineChartOptions): void {
  const points = opts.points;
  if (!points.length) {
    container.innerHTML = `<p class="chart__empty">这个区间还没有数据。</p>`;
    delete container.dataset.chartWidth;
    return;
  }

  const width = Math.max(280, Math.floor(container.clientWidth || 600));
  container.dataset.chartWidth = String(width);

  const height = opts.height ?? 220;
  const m = { top: 14, right: 12, bottom: 24, left: 40 };
  const plotW = width - m.left - m.right;
  const plotH = height - m.top - m.bottom;
  const n = points.length;

  const values = points.map((p) => p.value);
  const average =
    opts.averageWindow && opts.averageWindow > 1 ? movingAverage(values, opts.averageWindow) : null;
  const max = niceMax(Math.max(1, ...values, ...(average ?? [])));
  const step = n > 1 ? plotW / (n - 1) : 0;
  const x = (i: number): number => (n > 1 ? m.left + i * step : m.left + plotW / 2);
  const y = (v: number): number => m.top + plotH - (v / max) * plotH;

  const grid = [0, max / 2, max]
    .map(
      (v) =>
        `<line class="chart__grid" x1="${m.left}" x2="${m.left + plotW}" y1="${y(v)}" y2="${y(v)}"/>` +
        `<text class="chart__tick" x="${m.left - 6}" y="${y(v) + 4}" text-anchor="end">${fmt(v)}</text>`,
    )
    .join("");

  const tickCount = Math.min(n, width < 460 ? 4 : 6);
  const tickIndexes = new Set<number>();
  for (let i = 0; i < tickCount; i++) {
    tickIndexes.add(Math.round((i * (n - 1)) / Math.max(1, tickCount - 1)));
  }
  const xLabels = [...tickIndexes]
    .map((i) => `<text class="chart__tick" x="${x(i)}" y="${height - 6}" text-anchor="middle">${points[i].label}</text>`)
    .join("");

  const linePath = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  const areaPath = opts.area
    ? `${linePath} L${x(n - 1).toFixed(1)},${y(0)} L${x(0).toFixed(1)},${y(0)} Z`
    : "";
  const avgPath = average
    ? average.map((v, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ")
    : "";

  container.innerHTML = `
    <svg class="chart__svg" width="${width}" height="${height}" role="img" aria-label="折线图">
      ${grid}
      ${xLabels}
      ${opts.area ? `<path class="chart__area" d="${areaPath}"/>` : ""}
      <path class="chart__line" d="${linePath}"/>
      ${n === 1 ? `<circle class="chart__line" cx="${x(0)}" cy="${y(values[0])}" r="4"/>` : ""}
      ${avgPath ? `<path class="chart__avg" d="${avgPath}"/>` : ""}
      <line class="chart__guide" y1="${m.top}" y2="${m.top + plotH}" hidden/>
      <circle class="chart__dot" r="4" hidden/>
      <rect class="chart__hit" x="${m.left}" y="${m.top}" width="${plotW}" height="${plotH}"/>
    </svg>
    <div class="chart__tip" hidden></div>
  `;

  const svgEl = container.querySelector("svg");
  const guide = container.querySelector<SVGLineElement>(".chart__guide");
  const dot = container.querySelector<SVGCircleElement>(".chart__dot");
  const tip = container.querySelector<HTMLElement>(".chart__tip");
  if (!svgEl || !guide || !dot || !tip) return;

  let active = -1;

  function hide(): void {
    active = -1;
    guide?.setAttribute("hidden", "");
    dot?.setAttribute("hidden", "");
    if (tip) tip.hidden = true;
  }

  function show(index: number, event: PointerEvent): void {
    if (!svgEl) return;
    const i = Math.min(n - 1, Math.max(0, index));
    if (i !== active) {
      active = i;
      const px = x(i);
      const py = y(values[i]);
      guide?.removeAttribute("hidden");
      guide?.setAttribute("x1", String(px));
      guide?.setAttribute("x2", String(px));
      dot?.removeAttribute("hidden");
      dot?.setAttribute("cx", String(px));
      dot?.setAttribute("cy", String(py));

      if (tip) {
        tip.replaceChildren();
        const head = document.createElement("strong");
        head.textContent = points[i].label;
        const body = document.createElement("span");
        body.textContent = `${fmt(values[i])} ${opts.unit}`;
        tip.append(head, body);
        if (average) {
          const avg = document.createElement("span");
          avg.className = "chart__tip-weak";
          avg.textContent = `${opts.averageLabel ?? "均值"} ${fmt(average[i])} ${opts.unit}`;
          tip.appendChild(avg);
        }
        tip.hidden = false;
      }
    }

    if (tip) {
      const rect = svgEl.getBoundingClientRect();
      const scale = rect.width / width;
      const tipW = tip.offsetWidth;
      const px = x(i) * scale;
      let left = px - tipW / 2;
      left = Math.max(2, Math.min(container.clientWidth - tipW - 2, left));
      tip.style.left = `${left}px`;
      const py = y(values[i]) * scale;
      tip.style.top = `${Math.max(2, py - tip.offsetHeight - 10)}px`;
    }
    void event;
  }

  svgEl.addEventListener("pointermove", (event) => {
    const rect = svgEl.getBoundingClientRect();
    const relX = ((event.clientX - rect.left) / rect.width) * width;
    const index = n === 1 ? 0 : Math.round((relX - m.left) / step);
    show(index, event);
  });
  svgEl.addEventListener("pointerleave", hide);
  svgEl.addEventListener("pointercancel", hide);
}

export function renderLineChart(container: HTMLElement, opts: LineChartOptions): void {
  optionsMap.set(container, opts);
  draw(container, opts);

  let observer = observed.get(container);
  if (!observer) {
    observer = new ResizeObserver(() => {
      const last = optionsMap.get(container);
      if (!last) return;
      const width = Math.max(280, Math.floor(container.clientWidth || 600));
      if (container.dataset.chartWidth === String(width)) return;
      draw(container, last);
    });
    observed.set(container, observer);
    observer.observe(container);
  }
}

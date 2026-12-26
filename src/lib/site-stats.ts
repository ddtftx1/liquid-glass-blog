import { posts } from "./posts";

/** 页脚的小统计：共几篇、一共多少字（模仿 upxuu 页脚的「累计字数」） */
export function initFooterStats(): void {
  const note = document.querySelector<HTMLElement>(".foot__note");
  if (!note) return;
  const words = posts.reduce((sum, p) => sum + (p.words || 0), 0);
  const stat = document.createElement("span");
  stat.className = "foot__stat";
  stat.textContent = ` · ${posts.length} 篇 · ${(words / 1000).toFixed(1)}k 字`;
  note.appendChild(stat);
}

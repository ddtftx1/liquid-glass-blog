/** 可选的 Umami 统计：在 .env 里配 VITE_UMAMI_WEBSITE_ID（和可选的 VITE_UMAMI_SRC）才生效 */
export function initAnalytics(): void {
  const id = import.meta.env.VITE_UMAMI_WEBSITE_ID;
  if (!id) return;
  if (document.querySelector("script[data-website-id]")) return;
  const script = document.createElement("script");
  script.defer = true;
  script.src = import.meta.env.VITE_UMAMI_SRC || "https://cloud.umami.is/script.js";
  script.dataset.websiteId = id;
  document.head.appendChild(script);
}

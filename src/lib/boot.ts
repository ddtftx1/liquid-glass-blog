import { initShell, type PageKey } from "./shell";
import { initTheme } from "./theme";
import { initSearch } from "./search";
import { initFooterStats } from "./site-stats";
import { initWallpaperUi } from "./wallpaper-ui";
import { applyWallpaper } from "./wallpaper/index";

/** 所有页面共用的启动流程：主题、导航壳、搜索、壁纸、页脚统计 */
export function initCommon(page: PageKey): void {
  initTheme();
  initShell(page);
  initSearch();
  initWallpaperUi();
  void applyWallpaper();
  initFooterStats();
}

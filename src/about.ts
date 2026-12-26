import "./styles/fonts.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/wallpaper.css";
import "./styles/glass.css";
import "./styles/layout.css";

import { initShell } from "./lib/shell";
import { initWallpaperUi } from "./lib/wallpaper-ui";
import { applyWallpaper } from "./lib/wallpaper/index";

initShell("about");
initWallpaperUi();
void applyWallpaper();

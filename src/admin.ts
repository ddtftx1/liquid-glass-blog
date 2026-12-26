import "./styles/fonts.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/wallpaper.css";
import "./styles/glass.css";
import "./styles/layout.css";
import "./styles/admin.css";

import { initCommon } from "./lib/boot";
import { mountAdmin } from "./lib/admin";

mountAdmin();
initCommon("admin");

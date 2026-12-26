import "./styles/fonts.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/wallpaper.css";
import "./styles/glass.css";
import "./styles/layout.css";
import "./styles/login.css";

import { initCommon } from "./lib/boot";
import { mountLogin } from "./lib/login";

mountLogin();
initCommon("login");

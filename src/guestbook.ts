import "./styles/fonts.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/wallpaper.css";
import "./styles/glass.css";
import "./styles/layout.css";
import "./styles/post.css";

import { initCommon } from "./lib/boot";
import { mountComments } from "./lib/comments";

mountComments("guestbook", "留言板");
initCommon("guestbook");

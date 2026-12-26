#!/usr/bin/env bash
# 一条龙发布：构建内容 + 打包 + 推到 GitHub + 部署 Cloudflare Pages
# 用法：npm run publish
set -euo pipefail
cd "$(dirname "$0")/.."

# Termux 上需要这几个环境（Cloudflare token 在 ~/.bashrc，wrangler 需要 workerd 的平台补丁）
if [ -f "$HOME/.bashrc" ]; then
  # shellcheck disable=SC1090
  . "$HOME/.bashrc" || true
fi
if [ -f "$HOME/tmp/linuxplatform.cjs" ]; then
  export NODE_OPTIONS="--require $HOME/tmp/linuxplatform.cjs"
fi

npm run build

# 尽量把改动也推到 GitHub（失败不拦部署）
git add -A
git commit -m "post: 发布 $(date +%F)" >/dev/null 2>&1 || true
git push >/dev/null 2>&1 || echo "[publish] git push 没成功，先继续部署"

npx wrangler pages deploy dist --project-name 1 --branch main

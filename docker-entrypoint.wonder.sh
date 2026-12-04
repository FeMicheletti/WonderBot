#!/bin/sh

set -e

cd /app

echo "[Wonder] Starting production environment..."

echo "[Wonder] Node: $(node -v)"
echo "[Wonder] YT-DLP: $(yt-dlp --version)"
echo "[Wonder] Deno: $(deno --version | head -1)"

echo "[Wonder] Registering Discord commands..."

if ! npm run deploy:prod; then
    echo "[Wonder] Command deploy failed, starting bot anyway"
fi

echo "[Wonder] Starting bot..."

exec node dist/index.js
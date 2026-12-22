#!/bin/sh
set -e
cd "$(dirname "$0")/.."
host="${CANVAS_HOST:?Set CANVAS_HOST to user@server}"
VITE_X2_GATEWAY=same-origin pnpm build
rsync -az --delete dist/ "$host:/var/www/canvas/"
echo "Deployed to $host"

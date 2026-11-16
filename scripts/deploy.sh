#!/bin/sh
set -e
cd "$(dirname "$0")/.."
host="${CANVAS_HOST:-root@2.29.197.116}"
VITE_X2_GATEWAY=same-origin pnpm build
rsync -az --delete dist/ "$host:/var/www/canvas/"
echo "Deployed to $host"

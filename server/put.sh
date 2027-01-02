#!/bin/sh
# Builds the game and puts it on the server:  server/put.sh user@server [/var/www/uchoq]
# Files of older builds stay there, for those who are playing one right now.
set -eu
cd "$(dirname "$0")/.."
to=${1:?server/put.sh user@server [folder]}; at=${2:-/var/www/uchoq}
npm ci && npm test && npm run build:server
# First what the page asks for, then the page.
rsync -rtz --chmod=D755,F644 site/assets/ "$to:$at/assets/"
rsync -rtz --chmod=D755,F644 site/index.html site/index.html.gz "$to:$at/"

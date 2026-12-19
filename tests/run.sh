#!/bin/bash
# Runs one test file against a throw-away copy of the site:  tests/run.sh dl.mjs
T="$(cd "$(dirname "$0")" && pwd)"; W="$T/.work"
pkill -f "php -S 127.0.0.1:3300" 2>/dev/null
rm -rf "$W" && mkdir -p "$W/php" && cp -R "$T/../studio_gallery" "$W/php/"
(cd "$W/php/studio_gallery" && PHP_CLI_SERVER_WORKERS=3 php -S 127.0.0.1:3300 "$T/router.php" > "$W/php.log" 2>&1 &)
sleep 1.2
node "$T/${1:-dl.mjs}" "$W/php/studio_gallery_data" "$W/php/studio_gallery" "$W" 2>&1 | grep -v "^PASS"
[ -z "$KEEP" ] && pkill -f "php -S 127.0.0.1:3300" 2>/dev/null
true

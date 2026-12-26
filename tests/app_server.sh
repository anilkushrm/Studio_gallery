#!/bin/bash
# Test website for the Android app on http://127.0.0.1:3500 with a stand-in for SmugMug (4200). Stop: tests/app_server.sh stop
T="$(cd "$(dirname "$0")" && pwd)"; W="$T/.work-app"
[ -f "$W/pids" ] && kill $(cat "$W/pids") 2>/dev/null; [ "$1" = stop ] && exit
rm -rf "$W"; mkdir -p "$W/php"; cp -R "$T/../studio_gallery" "$W/php/"
nohup node "$T/app_mock.mjs" "$W/files" "$T/../studio_gallery/assets/img" > "$W/mock.log" 2>&1 & echo $! > "$W/pids"
printf '#!/bin/bash\ncat >> "%s/mail.txt"\n' "$W" > "$W/sendmail"; chmod +x "$W/sendmail"
cd "$W/php/studio_gallery"; PHP_CLI_SERVER_WORKERS=8 nohup php -d upload_max_filesize=20M -d post_max_size=24M -d "sendmail_path=\"$W/sendmail\" -t" -S 127.0.0.1:3500 "$T/router.php" > "$W/php.log" 2>&1 & echo $! >> "$W/pids"
sleep 1.5; curl -s "http://127.0.0.1:3500/api.php?r=me" > /dev/null; php "$T/app_seed.php" "$W/php/studio_gallery_data" "$T/../studio_gallery/assets/img"

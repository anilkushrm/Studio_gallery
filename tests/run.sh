#!/bin/bash
# Runs one test file against a throw-away copy of the site:  tests/run.sh dl.mjs
T="$(cd "$(dirname "$0")" && pwd)"; P="${PORT:-3300}"; W="$T/.work"; [ "$P" = 3300 ] || W="$T/.work$P"
pkill -f "php -S 127.0.0.1:$P" 2>/dev/null
rm -rf "$W" && mkdir -p "$W/php" && cp -R "$T/../studio_gallery" "$W/php/"
# No real email ever leaves a test: mail() writes to a file, and SMTP tests trust only this throw-away certificate
openssl req -x509 -newkey rsa:2048 -nodes -keyout "$W/key.pem" -out "$W/cert.pem" -days 2 -subj /CN=localhost -addext "subjectAltName=DNS:localhost" 2>/dev/null
cat /etc/ssl/cert.pem "$W/cert.pem" > "$W/ca.pem" 2>/dev/null
printf '#!/bin/bash\n{ echo "ARGS $*"; cat; echo "=====END"; } >> "%s/mail.txt"\n' "$W" > "$W/sendmail"; chmod +x "$W/sendmail"; mkdir -p "$W/ini"
printf 'sendmail_path="\\"%s/sendmail\\" -t -i"\nopenssl.cafile="%s/ca.pem"\n' "$W" "$W" > "$W/ini/test.ini"
(cd "$W/php/studio_gallery" && PHP_INI_SCAN_DIR=":$W/ini" PHP_CLI_SERVER_WORKERS=3 php -S 127.0.0.1:$P "$T/router.php" > "$W/php.log" 2>&1 &)
sleep 1.2
R="$T/.run$P.mjs"; sed "s/3300/$P/g" "$T/${1:-dl.mjs}" > "$R"
node "$R" "$W/php/studio_gallery_data" "$W/php/studio_gallery" "$W" 2>&1 | grep -v "^PASS"
[ -z "$KEEP" ] && pkill -f "php -S 127.0.0.1:$P" 2>/dev/null
rm -f "$R"
true

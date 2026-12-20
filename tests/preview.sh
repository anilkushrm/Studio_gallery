#!/bin/bash
# Local preview with the live site's public prices and contact details:  http://127.0.0.1:3400
T="$(cd "$(dirname "$0")" && pwd)"; W="$T/.preview"
pkill -f "php -S 127.0.0.1:3400" 2>/dev/null; mkdir -p "$W";
rm -rf "$W/php"; mkdir -p "$W/php"; cp -R "$T/../studio_gallery" "$W/php/"
curl -s "https://studiogallery.aiphotoflow.in/api.php?r=me" > "$W/me.json"; curl -s "https://studiogallery.aiphotoflow.in/api.php?r=plans" > "$W/plans.json"
(cd "$W/php/studio_gallery" && nohup php -d sendmail_path=/usr/bin/true -S 127.0.0.1:3400 "$T/router.php" > "$W/php.log" 2>&1 &)
sleep 1; curl -s "http://127.0.0.1:3400/index.php" > /dev/null
python3 - "$W" <<'PY'
import json,sqlite3,sys
w=sys.argv[1]; s=json.load(open(w+'/me.json'))['site']; db=sqlite3.connect(w+'/php/studio_gallery_data/app.sqlite')
for k in ('support_whatsapp','support_email','support_phone'): db.execute('INSERT OR REPLACE INTO settings(k,v) VALUES(?,?)',(k,s[k]))
db.execute("INSERT OR REPLACE INTO settings(k,v) VALUES('site_name',?),('trial_days',?)",(s['name'],str(s['trial_days'])))
for p in json.load(open(w+'/plans.json'))['plans']: db.execute('UPDATE plans SET name=?,price_paise=?,mrp_paise=?,offer_label=? WHERE days=?',(p['name'],p['price_paise'],p['mrp_paise'],p['offer_label'],p['days']))
db.commit()
PY

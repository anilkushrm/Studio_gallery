#!/bin/bash
# Static copy of the public pages (from the running tests/preview.sh) in tests/.preview/web, for an online preview.
R="$(cd "$(dirname "$0")/.." && pwd)"; W="$R/tests/.preview/web"; B=http://127.0.0.1:3400
rm -rf "$W"; mkdir -p "$W/assets"; cp -R "$R"/studio_gallery/assets/{fonts,img,site.css,site.js,icon.svg,icon-192.png} "$W/assets/"; rm "$W/assets/img/qr.svg"
for p in index pricing about contact terms privacy refund shipping; do curl -s $B/$([ $p = index ] || echo $p) > "$W/$p.html"; done
python3 - "$W" <<'PY'
import sys,glob,re
L='https://studiogallery.aiphotoflow.in'
for p in glob.glob(sys.argv[1]+'/*.html'):
    s=open(p).read(); assert '</html>' in s
    s=re.sub(r"<script>if \(/\^#.*?</script>\n?",'',s); s=re.sub(r'<link rel="canonical"[^>]*>\n','',s); s=re.sub(r'\?v=\d+','',s).replace('http://127.0.0.1:3400',L)
    s=re.sub(r'href="app(#[^"]*)"',r'target="_blank" rel="noopener" href="'+L+r'/app\1"',s)
    s=re.sub(r'href="(pricing|about|contact|terms|privacy|refund|shipping)(?=["#])',r'href="\1.html',s).replace('href="./','href="index.html')
    if p.endswith('index.html'): s=s.replace('<meta name="theme-color"','<meta name="claude:search" content="Studio Gallery website preview: home, pricing, about, contact and policy pages">\n<meta name="theme-color"',1)
    open(p,'w').write(s)
PY

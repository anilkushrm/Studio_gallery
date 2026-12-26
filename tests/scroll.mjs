// Screenshots down a whole page, joined into sheets:  CDP=9401 node tests/scroll.mjs <outDir> <url> <w> <h> <name> [cols]
import fs from 'node:fs'; import { spawn, execFileSync } from 'node:child_process';
const [S, url, w, h, name, cols = 3] = process.argv.slice(2), P = process.env.CDP || 9400;
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--hide-scrollbars', `--remote-debugging-port=${P}`, `--user-data-dir=${S}/prof${P}`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let list; for (let i = 0; i < 60; i++) { try { list = await (await fetch(`http://127.0.0.1:${P}/json/list`)).json(); if (list.length) break; } catch {} await sleep(150); }
const ws = new WebSocket(list.find((x) => x.type === 'page').webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map(), errs = [];
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); } if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description); };
const send = (method, params = {}) => new Promise((r) => { pend.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (x) => (await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true })).result.value;
await send('Page.enable'); await send('Runtime.enable'); await send('Emulation.setDeviceMetricsOverride', { width: +w, height: +h, deviceScaleFactor: 1, mobile: +w < 700 });
await send('Page.navigate', { url }); await sleep(2600);
const wide = await ev("document.documentElement.style.scrollBehavior='auto';document.querySelectorAll('img').forEach(i=>i.loading='eager');[...document.querySelectorAll('main *,footer *')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.right>innerWidth+2&&!e.closest('.shelf,.tw')&&getComputedStyle(e).position!=='absolute'}).slice(0,6).map(e=>e.tagName+'.'+e.className).join(' ')+' | page '+document.documentElement.scrollWidth");
const H = await ev('document.documentElement.scrollHeight'), files = []; await sleep(500);
for (let y = 0; y < H - 5; y += h - 40) { await ev(`scrollTo(0,${y})`); await sleep(160); const f = `${S}/s-${name}-${files.length}.png`; fs.writeFileSync(f, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); files.push(f); }
console.log(name, 'height', H, 'shots', files.length, 'too wide:', wide, 'errors:', errs.join(' | ') || 'none'); chrome.kill();
execFileSync('python3', ['-c', `
import sys
from PIL import Image
c=int(sys.argv[1]); out=sys.argv[2]; fs=sys.argv[3:]; k=1 if ${w}<700 else .62
im=[Image.open(f).convert('RGB') for f in fs]; w,h=[int(v*k) for v in im[0].size]
per=c*(4 if ${w}>700 else 2)
for s in range(0,len(im),per):
  g=im[s:s+per]; o=Image.new('RGB',(c*(w+8),((len(g)-1)//c+1)*(h+8)),'#888')
  for i,x in enumerate(g): o.paste(x.resize((w,h)),((i%c)*(w+8),(i//c)*(h+8)))
  o.save(out+'-%d.png'%(s//per))`, cols, `${S}/sheet-${name}`, ...files]); files.forEach((f) => fs.unlinkSync(f)); process.exit(0);

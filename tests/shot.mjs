// Screenshot helper for manual checks:  node tests/shot.mjs <outDir> <url> <width> <height> <name> [js to run first]
import fs from 'node:fs'; import { spawn } from 'node:child_process';
const [S, url, w, h, name, js] = process.argv.slice(2);
const P = process.env.CDP || 9335;   // CDP=9400 …: several at once, each with its own profile
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${P}`, `--user-data-dir=${S}/prof${process.env.CDP ? P : ''}`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let list; for (let i = 0; i < 40; i++) { try { list = await (await fetch(`http://127.0.0.1:${P}/json/list`)).json(); if (list.length) break; } catch {} await sleep(250); }
const ws = new WebSocket(list.find((x) => x.type === 'page').webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map(); const errs = [];
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); } if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: +w, height: +h, deviceScaleFactor: 1, mobile: +w < 700 });
await send('Page.navigate', { url }); await sleep(2500);
if (js) { await send('Runtime.evaluate', { expression: js, awaitPromise: true }); await sleep(900); }
fs.writeFileSync(`${S}/shot-${name}.png`, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
console.log('page errors:', errs.length ? errs.join(' | ') : 'none');
chrome.kill(); process.exit(0);

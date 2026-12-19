import { execFileSync } from 'node:child_process'; import fs from 'node:fs'; import crypto from 'node:crypto';
import { bytes, SIZES, start } from './mock.mjs';
const mock = start();
const B = 'http://127.0.0.1:3300', DATA = process.argv[2], SITE = process.argv[3];
let pass = 0, failN = 0;
const ck = (name, ok, extra = '') => { ok ? pass++ : failN++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + extra}`); };
const db = (sql) => execFileSync('sqlite3', [DATA + '/app.sqlite', sql]).toString().trim();
class C { constructor() { this.cookie = ''; this.csrf = ''; }
  async raw(p, init = {}) { init.headers = { ...(init.headers || {}), Cookie: this.cookie }; init.redirect = 'manual'; const r = await fetch(B + '/' + p, init);
    for (const c of r.headers.getSetCookie()) { const kv = c.split(';')[0]; const k = kv.split('=')[0]; this.cookie = this.cookie.split('; ').filter((x) => x && !x.startsWith(k + '=')).concat(kv).join('; '); } return r; }
  async me() { const j = await (await this.raw('api.php?r=me')).json(); this.csrf = j.csrf; return j; }
  async get(r, q = {}) { return (await this.raw(`api.php?r=${r}&` + new URLSearchParams(q))).json(); }
  async post(r, d = {}) { return (await this.raw('api.php?r=' + r, { method: 'POST', headers: { 'X-CSRF': this.csrf, 'Content-Type': 'application/json' }, body: JSON.stringify(d) })).json(); }
}
const admin = new C(), anon = new C(), u = new C(), other = new C(); await admin.me(); await anon.me();
const code = fs.readFileSync(SITE + '/SETUP_CODE.php', 'utf8').match(/code: (\w+)/)?.[1];
await admin.post('setup_admin', { code, name: 'Admin', email: 'admin@studio.com', password: 'adminpass1' }); await admin.me();
await admin.post('admin_settings_save', { trial_days: '5', smug_api_key: 'k', smug_api_secret: 's' });
db("INSERT OR REPLACE INTO settings(k,v) VALUES('smug_api_base','http://127.0.0.1:4200'),('smug_token','t'),('smug_token_secret','ts'),('smug_nick','mock')");
await u.me(); await u.post('register', { name: 'Owner', email: 'o@x.com', phone: '9000000001', password: 'pass1234' }); await u.me();
await other.me(); await other.post('register', { name: 'Other', email: 'x@x.com', phone: '9000000002', password: 'pass1234' }); await other.me();
const uid = db("SELECT id FROM users WHERE email='o@x.com'"); const now = Math.floor(Date.now() / 1000);
db(`INSERT INTO galleries (user_id, title, album_key, album_uri, share_token, created_at) VALUES (${uid}, 'Wedding', 'ak', '/api/v2/album/ak', 'tokA', ${now})`);
const gid = db("SELECT id FROM galleries WHERE share_token='tokA'");
const add = (key, name, isV, folder) => { db(`INSERT INTO media (gallery_id, image_uri, file_name, size, is_video, state, folder, created_at) VALUES (${gid}, '/api/v2/image/${key}', '${name}', ${SIZES[key] || 10}, ${isV}, 'ready', '${folder}', ${now})`); return Number(db(`SELECT id FROM media WHERE image_uri='/api/v2/image/${key}'`)); };
const p1 = add('p1', 'DSC_001.jpg', 0, ''), p2 = add('p2', 'शादी फोटो.jpg', 0, 'Haldi'), p3 = add('p3', 'DSC_001.jpg', 0, ''), v1 = add('v1', 'Highlight.mov', 1, 'Videos'), v2 = add('v2', 'clip.mp4', 1, 'Videos'), v9 = add('v9', 'notready.mp4', 1, '');
const md5 = (b) => crypto.createHash('md5').update(b).digest('hex');
const get = async (c, path) => { const r = await c.raw(path); return { r, b: Buffer.from(await r.arrayBuffer()) }; };

// ---- single downloads
let x = await get(u, `api.php?r=download&id=${p1}`);
ck('photo: untouched original', x.r.status === 200 && md5(x.b) === md5(bytes('p1', SIZES.p1)) && /attachment/.test(x.r.headers.get('content-disposition')), x.r.status + ' ' + x.b.length);
ck('photo: size header sent', x.r.headers.get('content-length') == SIZES.p1);
x = await get(u, `api.php?r=download&id=${v1}`);
ck('VIDEO: real video file, not the JPG frame', x.r.status === 200 && x.b.length === SIZES.v1 && md5(x.b) === md5(bytes('v1', SIZES.v1)) && x.r.headers.get('content-type') === 'video/mp4', x.r.status + ' ' + x.b.length + ' ' + x.r.headers.get('content-type'));
ck('video .mov comes down named .mp4', /filename="Highlight\.mp4"/.test(x.r.headers.get('content-disposition')), x.r.headers.get('content-disposition'));
x = await get(u, `api.php?r=download&id=${v9}`);
ck('video still processing: clear message, never a thumbnail', x.r.status === 503 && /still being processed/.test(x.b.toString()), x.r.status + ' ' + x.b.toString().slice(0, 60));
x = await get(u, `api.php?r=download&id=${p3}`);
ck('photo original missing: falls back to largest size', x.r.status === 200 && md5(x.b) === md5(bytes('Lp3', SIZES.p3)));
x = await get(u, `api.php?r=download&id=${p2}`);
ck('Hindi file name kept', decodeURIComponent(x.r.headers.get('content-disposition')).includes('शादी फोटो.jpg'), x.r.headers.get('content-disposition'));
// ---- client link
x = await get(anon, `api.php?r=download&id=${v1}&t=tokA`); ck('client downloads video with link', x.r.status === 200 && x.b.length === SIZES.v1);
x = await get(anon, `api.php?r=download&id=${v1}&t=wrong`); ck('wrong link token refused', x.r.status === 404);
x = await get(other, `api.php?r=download&id=${v1}`); ck('another user refused', x.r.status === 404);
let j = await anon.get('share', { t: 'tokA' }); ck('client list has sizes', j.media.find((m) => m.id === v1).size === SIZES.v1);
// ---- ZIP
const unzip = (buf, name) => { const f = `${process.argv[4]}/${name}.zip`, d = f.replace('.zip', ''); fs.writeFileSync(f, buf); fs.rmSync(d, { recursive: true, force: true });
  const test = execFileSync('unzip', ['-tq', f]).toString(); execFileSync('ditto', ['-x', '-k', f, d]); const out = {};
  const walk = (dir, pre) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) e.isDirectory() ? walk(dir + '/' + e.name, pre + e.name + '/') : (out[(pre + e.name).normalize('NFC')] = fs.readFileSync(dir + '/' + e.name)); }; walk(d, ''); return { test, out }; };
x = await get(u, `api.php?r=zip&ids=${[p1, p2, p3, v1, v2].join(',')}&name=${encodeURIComponent('Wedding')}`);
ck('zip download', x.r.status === 200 && x.r.headers.get('content-type') === 'application/zip' && /Wedding\.zip/.test(x.r.headers.get('content-disposition')), x.r.status);
let z = unzip(x.b, 'all');
ck('zip passes integrity test', /No errors/.test(z.test), z.test);
ck('zip has every file with folders', ['DSC_001.jpg', 'DSC_001 (1).jpg', 'Haldi/शादी फोटो.jpg', 'Videos/Highlight.mp4', 'Videos/clip.mp4'].every((n) => z.out[n]), Object.keys(z.out).join(' | '));
ck('zip: photo bytes are the original', md5(z.out['DSC_001.jpg']) === md5(bytes('p1', SIZES.p1)) && md5(z.out['Haldi/शादी फोटो.jpg']) === md5(bytes('p2', SIZES.p2)));
ck('zip: video bytes are the real video', md5(z.out['Videos/Highlight.mp4']) === md5(bytes('v1', SIZES.v1)) && md5(z.out['Videos/clip.mp4']) === md5(bytes('v2', SIZES.v2)));
x = await get(u, `api.php?r=zip&ids=${[v1, v2].join(',')}&flat=1&name=Videos`); z = unzip(x.b, 'flat');
ck('one-folder zip has no extra sub-folder', z.out['Highlight.mp4'] && z.out['clip.mp4'], Object.keys(z.out).join(' | '));
x = await get(u, `api.php?r=zip&ids=${[p1, v9].join(',')}&name=x`); z = unzip(x.b, 'fail');
ck('zip lists a file that could not be added', z.out['DSC_001.jpg'] && /notready\.mp4/.test((z.out['_FILES NOT DOWNLOADED.txt'] || '').toString()), Object.keys(z.out).join(' | '));
x = await get(anon, `api.php?r=zip&ids=${[p1, v1].join(',')}&t=tokA&name=c`); z = unzip(x.b, 'client');
ck('client zip with link', Object.keys(z.out).length === 2);
x = await get(anon, `api.php?r=zip&ids=${p1}&name=c`); ck('zip without link refused', x.r.status === 404);
x = await get(other, `api.php?r=zip&ids=${p1}`); ck('zip by another user refused', x.r.status === 404);
db(`UPDATE galleries SET allow_download=0 WHERE id=${gid}`);
x = await get(anon, `api.php?r=zip&ids=${p1}&t=tokA`); ck('zip refused when client download is off', x.r.status === 404);
x = await get(anon, `api.php?r=download&id=${p1}&t=tokA`); ck('single download refused when off', x.r.status === 404);
x = await get(u, `api.php?r=zip&ids=${p1},${p2}`); ck('owner can still zip', x.r.status === 200);
db(`UPDATE galleries SET allow_download=1, show_videos=0 WHERE id=${gid}`);
x = await get(anon, `api.php?r=zip&ids=${[p1, v1].join(',')}&t=tokA`); z = unzip(x.b, 'novid');
ck('videos left out of client zip when hidden', Object.keys(z.out).length === 1 && z.out['DSC_001.jpg'], Object.keys(z.out).join('|'));
// ---- plan over: client downloads stop, owner keeps access, nothing deleted
db(`UPDATE galleries SET show_videos=1 WHERE id=${gid}`); db(`UPDATE users SET plan_expires_at=${now - 100} WHERE id=${uid}`);
x = await get(anon, `api.php?r=download&id=${p1}&t=tokA`); ck('plan over: client download stops', x.r.status === 404);
x = await get(anon, `api.php?r=zip&ids=${p1}&t=tokA`); ck('plan over: client zip stops', x.r.status === 404);
j = await anon.get('share', { t: 'tokA' }); ck('plan over: client link paused', j.code === 'PAUSED');
x = await get(u, `api.php?r=download&id=${v1}`); ck('plan over: owner can still download own video', x.r.status === 200 && x.b.length === SIZES.v1);
console.log(`\n${pass} passed, ${failN} failed`);
mock.close();

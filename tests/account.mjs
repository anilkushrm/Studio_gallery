// Account deletion by the studio, and what the Android app asks the website for.
import { execFileSync } from 'node:child_process'; import http from 'node:http';
const B = 'http://127.0.0.1:3300', DATA = process.argv[2], M = 3300 + 1000;
let pass = 0, failN = 0; const ck = (n, ok, x = '') => { ok ? pass++ : failN++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${ok ? '' : '  ' + x}`); };
const db = (q) => execFileSync('sqlite3', [DATA + '/app.sqlite', q]).toString().trim();
class C { cookie = ''; csrf = '';
  async raw(p, i = {}) { i.headers = { ...(i.headers || {}), Cookie: this.cookie }; const r = await fetch(B + '/' + p, i); for (const c of r.headers.getSetCookie()) this.cookie = c.split(';')[0]; return r; }
  async me() { const j = await (await this.raw('api.php?r=me')).json(); this.csrf = j.csrf; return j.user; }
  async get(r, q = {}) { return (await this.raw(`api.php?r=${r}&` + new URLSearchParams(q))).json(); }
  async post(r, d = {}) { return (await this.raw('api.php?r=' + r, { method: 'POST', headers: { 'X-CSRF': this.csrf, 'Content-Type': 'application/json' }, body: JSON.stringify(d) })).json(); } }
const gone = [], pic = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'); let broken = false;
const mock = http.createServer((q, s) => {
  if (q.url.startsWith('/f/')) { s.writeHead(200, { 'Content-Type': 'image/png', 'X-F': q.url }); return s.end(pic); }
  if (q.method === 'DELETE') { if (broken) { s.writeHead(500); return s.end('{}'); } gone.push(q.url.split('?')[0]); }
  const f = (n) => `http://127.0.0.1:${M}/f/${n}`; s.writeHead(200, { 'Content-Type': 'application/json' });
  s.end(JSON.stringify({ Response: { Image: { ImageKey: 'i', ThumbnailUrl: f('thumb') }, ImageSizes: { MediumImageUrl: f('mid'), LargeImageUrl: f('large'), X2LargeImageUrl: f('big') } } }));
}).listen(M, '127.0.0.1');
const mk = async (e) => { const c = new C(); await c.me(); await c.post('register', { name: 'Studio ' + e[0], email: e, phone: '9000000001', password: 'pass1234' }); await c.me(); return c; };
const a = await mk('a@x.com'), a2 = new C(), b = await mk('b@x.com'), v = new C(); const now = Math.floor(Date.now() / 1000), id = (e) => db(`SELECT id FROM users WHERE email='${e}'`);
await a2.me(); await a2.post('login', { email: 'a@x.com', password: 'pass1234' }); ck('second phone logged in', (await a2.me())?.email === 'a@x.com');
db(`UPDATE users SET plan_expires_at=${now + 9e6}`); const ia = id('a@x.com'), ib = id('b@x.com');
db(`INSERT OR REPLACE INTO settings(k,v) VALUES('smug_api_key','k'),('smug_api_secret','s'),('smug_api_base','http://127.0.0.1:${M}'),('smug_token','t'),('smug_token_secret','ts'),('smug_nick','m')`);
for (const [u, k, t] of [[ia, 'KA', 'tokenAAAAAAA'], [ib, 'KB', 'tokenBBBBBBB']]) { db(`INSERT INTO galleries (user_id,title,album_key,album_uri,share_token,created_at) VALUES (${u},'G','${k}','/api/v2/album/${k}','${t}',${now})`); db(`INSERT INTO media (gallery_id,image_uri,file_name,state,created_at) SELECT id,'/api/v2/image/i-0','f.jpg','ready',${now} FROM galleries WHERE album_key='${k}'`); }
const enq = (n) => v.post('share_enquiry', { t: 'tokenAAAAAAA', name: n, phone: '9812345678', event: 'Wedding', event_date: '2027-02-14' }); await v.me();

// What the app reads for its notifications
ck('no enquiry yet', (await a.get('dashboard')).latest_enquiry === null); await enq('Ravi'); await enq('Meera');
let j = await a.get('dashboard'); ck('newest enquiry for the app', j.latest_enquiry?.name === 'Meera' && j.latest_enquiry.phone === undefined, JSON.stringify(j.latest_enquiry));
ck('other studio does not see it', (await b.get('dashboard')).latest_enquiry === null); await a.get('enquiries'); ck('gone after reading', (await a.get('dashboard')).latest_enquiry === null);
const ma = db(`SELECT m.id FROM media m JOIN galleries g ON g.id=m.gallery_id WHERE g.album_key='KA'`);
let r = await a.raw(`api.php?r=thumb&id=${ma}&z=m`); ck('bigger cover picture', r.status === 200 && /image/.test(r.headers.get('content-type')), r.status);
r = await b.raw(`api.php?r=thumb&id=${ma}&z=m`); ck('not for another studio', !/image/.test(r.headers.get('content-type') || ''));

// Deleting the account
const del = (c, password, confirm = 'DELETE') => c.post('account_delete', { password, confirm });
ck('visitor cannot delete', !(await del(v, 'pass1234')).ok); ck('needs the word DELETE', !(await del(a, 'pass1234', 'yes')).ok); ck('wrong password refused', !(await del(a, 'nope')).ok); ck('still there', (await a.me())?.email === 'a@x.com');
broken = true; j = await del(a, 'pass1234'); ck('kept when the photos cannot be deleted', !j.ok && id('a@x.com') === ia && db(`SELECT COUNT(*) FROM galleries WHERE user_id=${ia}`) === '1', JSON.stringify(j)); broken = false;
j = await del(a, 'pass1234'); ck('account deleted', j.ok, JSON.stringify(j)); ck('album deleted at SmugMug', gone.some((x) => x.includes('KA')) && !gone.some((x) => x.includes('KB')), gone.join());
ck('logged out here', !(await a.me())); ck('logged out on the other phone', !(await a2.me())); ck('no galleries, files, enquiries', db(`SELECT (SELECT COUNT(*) FROM galleries WHERE user_id=${ia})+(SELECT COUNT(*) FROM enquiries WHERE user_id=${ia})+(SELECT COUNT(*) FROM media WHERE id=${ma})`) === '0');
ck('name, email, phone gone', db(`SELECT name||phone||pass_hash FROM users WHERE id=${ia}`) === 'Deleted user' && id('a@x.com') === ''); ck('client link closed', !(await v.get('share', { t: 'tokenAAAAAAA' })).ok); ck('cannot log in again', !(await a.post('login', { email: 'a@x.com', password: 'pass1234' })).ok);
ck('other studio untouched', (await b.me())?.email === 'b@x.com' && (await b.get('dashboard')).galleries.length === 1);
const again = await mk('a@x.com'); ck('same email can start new', (await again.me())?.email === 'a@x.com' && (await again.get('dashboard')).galleries.length === 0);
db(`UPDATE users SET role='admin' WHERE id=${ib}`); ck('admin account cannot be deleted', !(await del(b, 'pass1234')).ok && id('b@x.com') === ib);
r = await v.raw('delete-account'); const t = await r.text(); ck('public page explains it', r.status === 200 && /delete/i.test(t) && /mailto:|support/i.test(t));
mock.close(); mock.closeAllConnections(); console.log(`\n${pass} passed, ${failN} failed`);

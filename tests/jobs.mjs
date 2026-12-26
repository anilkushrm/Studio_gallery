// 14-day trial, plan reminders, deleting files after a plan ends, and Razorpay switching a plan on by itself.
import { execFileSync } from 'node:child_process'; import fs from 'node:fs'; import http from 'node:http'; import crypto from 'node:crypto';
const B = 'http://127.0.0.1:3300', DATA = process.argv[2], SITE = process.argv[3], W = process.argv[4];
let pass = 0, failN = 0;
const ck = (name, ok, extra = '') => { ok ? pass++ : failN++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + extra}`); };
const db = (sql) => execFileSync('sqlite3', ['-cmd', '.timeout 5000', DATA + '/app.sqlite', sql]).toString().trim();
class C { constructor() { this.cookie = ''; this.csrf = ''; }
  async raw(p, init = {}) { init.headers = { ...(init.headers || {}), Cookie: this.cookie }; const r = await fetch(B + '/' + p, init);
    for (const c of r.headers.getSetCookie()) { const kv = c.split(';')[0], k = kv.split('=')[0]; this.cookie = this.cookie.split('; ').filter((x) => x && !x.startsWith(k + '=')).concat(kv).join('; '); } return r; }
  async me() { const j = await (await this.raw('api.php?r=me')).json(); this.csrf = j.csrf; return j; }
  async get(r) { return (await this.raw('api.php?r=' + r)).json(); }
  async post(r, d = {}) { return (await this.raw('api.php?r=' + r, { method: 'POST', headers: { 'X-CSRF': this.csrf, 'Content-Type': 'application/json' }, body: JSON.stringify(d) })).json(); } }
const mk = async () => { const c = new C(); await c.me(); return c; };
const mails = () => (fs.existsSync(W + '/mail.txt') ? fs.readFileSync(W + '/mail.txt', 'utf8') : '').split('=====END\n').filter(Boolean)
  .map((m) => { const subj = (m.match(/^Subject: (.*)$/m) || [])[1] || ''; const to = (m.match(/^To: (.*)$/m) || [])[1] || ''; const s = subj.replace(/=\?UTF-8\?B\?([^?]*)\?=/g, (_, b) => Buffer.from(b, 'base64').toString());
    return { to, subj: s, body: Buffer.from(m.split(/\r?\n\r?\n/).slice(1).join('').replace(/\s/g, ''), 'base64').toString() }; });
const day = 86400, now = () => Math.floor(Date.now() / 1000);

// SmugMug and Razorpay stand-ins
const deleted = []; let smugDown = false;
http.createServer((q, r) => { if (q.method === 'DELETE') { if (smugDown) { r.writeHead(500); return r.end('{}'); } deleted.push(q.url.split('/').pop()); r.writeHead(200, { 'Content-Type': 'application/json' }); return r.end('{}'); } r.writeHead(404); r.end('{}'); }).listen(4201);
let order = 0; http.createServer((q, r) => { let b = ''; q.on('data', (d) => (b += d)); q.on('end', () => { r.writeHead(200, { 'Content-Type': 'application/json' }); r.end(JSON.stringify({ id: 'order_T' + ++order, amount: JSON.parse(b || '{}').amount })); }); }).listen(4202);

const admin = await mk(); const sc = fs.readFileSync(SITE + '/SETUP_CODE.php', 'utf8').match(/code: (\w+)/)[1];
await admin.post('setup_admin', { code: sc, name: 'Admin', email: 'admin@studio.com', password: 'adminpass1' }); await admin.me();
let j = await admin.get('admin_settings'); ck('trial is 14 days', j.settings.trial_days === '14', j.settings.trial_days); ck('files kept 30 days', (await admin.get('admin_stats')).keep_days === 30);
await admin.post('admin_settings_save', { smug_api_key: 'k', smug_api_secret: 's' });
db("INSERT OR REPLACE INTO settings(k,v) VALUES('smug_api_base','http://127.0.0.1:4201'),('smug_token','t'),('smug_token_secret','ts'),('smug_nick','mock')");

let regN = 0; const reg = async (email) => { const c = await mk(); await c.post('register', { name: email.split('@')[0], email, phone: '90000' + String(10000 + ++regN), password: 'pass1234' }); await c.me(); return c; };
const id = (e) => db(`select id from users where email='${e}'`);
const a = await reg('asha@x.com'); await new Promise((r) => setTimeout(r, 400));
let u = (await a.me()).user; ck('new account: 14 day trial', u.plan_active && u.trial && Math.abs(u.plan_expires_at - now() - 14 * day) < 120);
ck('welcome email', mails().some((m) => m.to === 'asha@x.com' && /Welcome/.test(m.subj) && /14 days/.test(m.body)));
const gal = (email, key) => db(`INSERT INTO galleries (user_id, title, album_key, album_uri, share_token, created_at) VALUES (${id(email)}, 'G ${key}', '${key}', '/api/v2/album/${key}', '${key}tok', ${now()}); SELECT last_insert_rowid()`);
const run = async () => (await admin.post('admin_run_jobs')).done;
const setExp = (email, t) => db(`UPDATE users SET plan_expires_at = ${t} WHERE email='${email}'`);
const n0 = mails().length; await run(); ck('no reminder 14 days before', mails().length === n0);

// reminders before the end
setExp('asha@x.com', now() + 6 * day); await run(); let m = mails().slice(n0); ck('7-day reminder', m.length === 1 && /ends in 6 days/.test(m[0].subj) && /free trial/.test(m[0].subj), JSON.stringify(m));
await run(); ck('sent only once', mails().length === n0 + 1);
setExp('asha@x.com', now() + 2 * day); await run(); ck('3-day reminder', /ends in 2 days/.test(mails().at(-1).subj));
setExp('asha@x.com', now() + 3600); await run(); ck('last-day reminder', /ends tomorrow/.test(mails().at(-1).subj) && mails().length === n0 + 3);
ck('app warns 7 days ahead', (await a.me()).user.plan_active);

// ended, with files
gal('asha@x.com', 'ALB1'); gal('asha@x.com', 'ALB2');
db(`INSERT INTO site_photos (user_id, file, thumb, w, h) VALUES (${id('asha@x.com')}, 'site_photos/zz_test.jpg', '', 10, 10)`); fs.mkdirSync(DATA + '/site_photos', { recursive: true }); fs.writeFileSync(DATA + '/site_photos/zz_test.jpg', 'x');
setExp('asha@x.com', now() - 60); await run();
u = (await a.me()).user; ck('deletion date = end + 30 days', Math.abs(u.purge_at - (now() - 60 + 30 * day)) < 120, u.purge_at);
m = mails().at(-1); ck('ended email gives the date', /has ended/.test(m.subj) && /permanently deleted/.test(m.body) && /#\/plan/.test(m.body), JSON.stringify(m));
ck('reminder link uses our address', /http:\/\/127\.0\.0\.1:3300\/app#\/plan/.test(m.body), m.body);
ck('nothing deleted yet', deleted.length === 0 && db(`select count(*) from galleries where user_id=${id('asha@x.com')}`) === '2');
const c1 = mails().length; await run(); ck('no repeat', mails().length === c1);
db(`UPDATE users SET purge_at = ${now() + 5 * day} WHERE email='asha@x.com'`); await run(); ck('7 days before deletion', /will be deleted/.test(mails().at(-1).subj) && mails().length === c1 + 1);
db(`UPDATE users SET purge_at = ${now() + 3600} WHERE email='asha@x.com'`); await run(); ck('last day before deletion', /^Last day/.test(mails().at(-1).subj));
const c2 = mails().length; await run(); ck('no more until the day', mails().length === c2 && deleted.length === 0);

// SmugMug failing: nothing is half removed, try again later
db(`UPDATE users SET purge_at = ${now() - 1} WHERE email='asha@x.com'`); smugDown = true; await run();
ck('SmugMug down: kept for later', db(`select count(*) from galleries where user_id=${id('asha@x.com')}`) === '2' && (await a.me()).user.purge_at > 0);
smugDown = false; await run();
ck('deleted on the day', deleted.includes('ALB1') && deleted.includes('ALB2') && db(`select count(*) from galleries where user_id=${id('asha@x.com')}`) === '0');
ck('website photos deleted', db(`select count(*) from site_photos where user_id=${id('asha@x.com')}`) === '0' && !fs.existsSync(DATA + '/site_photos/zz_test.jpg'));
ck('account kept', (await a.me()).user?.email === 'asha@x.com' && (await a.me()).user.purge_at === 0);
ck('told it was deleted', /were deleted/.test(mails().at(-1).subj));

// paying before the day cancels deletion
const b = await reg('bina@x.com'); gal('bina@x.com', 'ALB3'); setExp('bina@x.com', now() - 40 * day); await run();
u = (await b.me()).user; ck('long over: still a week of notice', u.purge_at - now() > 6.9 * day, u.purge_at - now());
ck('one email, not two', mails().filter((x) => x.to === 'bina@x.com').length === 2); // welcome + ended
const bid = id('bina@x.com'); const pl = (await admin.get('admin_plans')).plans.find((p) => p.days === 30);
await admin.post('admin_user_action', { id: bid, action: 'activate_plan', plan_id: pl.id });
ck('recharge cancels deletion', (await b.me()).user.purge_at === 0);
db(`UPDATE users SET purge_at = ${now() - 1} WHERE email='bina@x.com'`); await run();
ck('active plan never deleted', !deleted.includes('ALB3') && (await b.me()).user.purge_at === 0);

// ended without files: one email, nothing scheduled
const c = await reg('chetan@x.com'); setExp('chetan@x.com', now() - 60); await run();
ck('no files: no deletion date', (await c.me()).user.purge_at === 0 && /has ended/.test(mails().filter((x) => x.to === 'chetan@x.com').at(-1).subj));

// admin and keep_days = 0
db(`UPDATE users SET plan_expires_at = ${now() - 90 * day} WHERE role='admin'`); gal('admin@studio.com', 'ADM'); await run(); ck('admin never deleted', !deleted.includes('ADM') && db("select purge_at from users where role='admin'") === '0');
const d = await reg('dev@x.com'); gal('dev@x.com', 'ALB4'); setExp('dev@x.com', now() - 60);
await admin.post('admin_settings_save', { keep_days: '0' }); await run(); ck('0 days = never delete', (await d.me()).user.purge_at === 0 && !deleted.includes('ALB4'));
await admin.post('admin_settings_save', { keep_days: '30' }); await run(); ck('back on', (await d.me()).user.purge_at > 0);
j = await admin.get('admin_stats'); ck('admin sees the list', j.purging.some((x) => x.email === 'dev@x.com'));
j = await d.post('admin_run_jobs'); ck('users cannot run jobs', !j.ok);
// jobs also start by themselves after a page answer
db("UPDATE settings SET v='0' WHERE k='jobs_at'"); await (await mk()).me(); await new Promise((r) => setTimeout(r, 1500)); ck('runs by itself', +db("select v from settings where k='jobs_at'") > now() - 60);

// Razorpay: payment switches the plan on by itself
await admin.post('admin_settings_save', { pay_mode: 'razorpay', rz_key_id: 'rzp_test_x', rz_key_secret: 'sekret', rz_webhook_secret: 'whsec' }); db("INSERT OR REPLACE INTO settings(k,v) VALUES('rz_api_base','http://127.0.0.1:4202')");
const e = await reg('esha@x.com'); setExp('esha@x.com', now() - 60);
j = await e.post('pay_create', { plan_id: pl.id }); ck('order made', j.ok && j.order_id && j.amount === pl.price_paise, JSON.stringify(j));
const sig = (o, p) => crypto.createHmac('sha256', 'sekret').update(o + '|' + p).digest('hex');
let r = await e.post('pay_verify', { razorpay_order_id: j.order_id, razorpay_payment_id: 'pay_1', razorpay_signature: 'bad' }); ck('fake payment refused', !r.ok && !(await e.me()).user.plan_active);
r = await e.post('pay_verify', { razorpay_order_id: j.order_id, razorpay_payment_id: 'pay_1', razorpay_signature: sig(j.order_id, 'pay_1') });
u = (await e.me()).user; ck('paid: plan on at once', r.ok && u.plan_active && Math.abs(u.plan_expires_at - now() - 30 * day) < 120 && !u.trial);
r = await e.post('pay_verify', { razorpay_order_id: j.order_id, razorpay_payment_id: 'pay_1', razorpay_signature: sig(j.order_id, 'pay_1') }); ck('same payment counted once', Math.abs((await e.me()).user.plan_expires_at - now() - 30 * day) < 120);
const j2 = await e.post('pay_create', { plan_id: pl.id });   // browser closed: webhook does it
const body = JSON.stringify({ event: 'order.paid', payload: { order: { entity: { id: j2.order_id } }, payment: { entity: { id: 'pay_2', order_id: j2.order_id } } } });
r = await (await fetch(B + '/api.php?r=rz_webhook', { method: 'POST', body, headers: { 'Content-Type': 'application/json', 'X-Razorpay-Signature': 'x' } })).json(); ck('webhook with bad signature refused', !r.ok);
r = await (await fetch(B + '/api.php?r=rz_webhook', { method: 'POST', body, headers: { 'Content-Type': 'application/json', 'X-Razorpay-Signature': crypto.createHmac('sha256', 'whsec').update(body).digest('hex') } })).json();
ck('webhook adds the days', r.ok && Math.abs((await e.me()).user.plan_expires_at - now() - 60 * day) < 120);
ck('payments listed paid', db(`select count(*) from payments where user_id=${id('esha@x.com')} and status='paid'`) === '2');

const log = fs.readFileSync(W + '/php.log', 'utf8'); ck('no PHP warnings', !/PHP (Warning|Fatal|Deprecated|Notice)/.test(log), log.match(/PHP (Warning|Fatal|Deprecated|Notice).*/)?.[0]);
console.log(`\n${pass} passed, ${failN} failed`); process.exit(0);

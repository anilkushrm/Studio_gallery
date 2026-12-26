// Google Authenticator for the admin, brute force limits, forged links, activity list, plan end date, offer %.
import { execFileSync } from 'node:child_process'; import fs from 'node:fs'; import crypto from 'node:crypto';
const B = 'http://127.0.0.1:3300', DATA = process.argv[2], SITE = process.argv[3], W = process.argv[4];
let pass = 0, failN = 0;
const ck = (name, ok, extra = '') => { ok ? pass++ : failN++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + JSON.stringify(extra)}`); };
const db = (sql) => execFileSync('sqlite3', ['-cmd', '.timeout 5000', DATA + '/app.sqlite', sql]).toString().trim();
class C { constructor() { this.cookie = ''; this.csrf = ''; }
  async raw(p, init = {}) { init.headers = { ...(init.headers || {}), Cookie: this.cookie }; init.redirect = 'manual'; const r = await fetch(B + '/' + p, init);
    for (const c of r.headers.getSetCookie()) { const kv = c.split(';')[0], k = kv.split('=')[0]; this.cookie = this.cookie.split('; ').filter((x) => x && !x.startsWith(k + '=')).concat(kv).join('; '); } return r; }
  async me() { const j = await (await this.raw('api.php?r=me')).json(); this.csrf = j.csrf; return j; }
  async get(r, q = {}) { return (await this.raw(`api.php?r=${r}&` + new URLSearchParams(q))).json(); }
  async post(r, d = {}) { return (await this.raw('api.php?r=' + r, { method: 'POST', headers: { 'X-CSRF': this.csrf, 'Content-Type': 'application/json' }, body: JSON.stringify(d) })).json(); } }
const mk = async () => { const c = new C(); await c.me(); return c; };
const b32 = (s) => { let bits = ''; for (const c of s) bits += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0'); return Buffer.from(bits.match(/.{8}/g).map((x) => parseInt(x, 2))); };
const code = (secret, off = 0, t = Date.now() / 1000) => { const m = Buffer.alloc(8); m.writeBigUInt64BE(BigInt(Math.floor(t / 30) + off)); const h = crypto.createHmac('sha1', secret).update(m).digest(), o = h[19] & 15; return String((h.readUInt32BE(o) & 0x7fffffff) % 1000000).padStart(6, '0'); };
ck('RFC 6238 test value (this file)', code(Buffer.from('12345678901234567890'), 0, 59) === '287082');
ck('RFC 6238 test value (website)', execFileSync('php', ['-r', `define('SG',1); require '${SITE}/lib/security.php'; echo totp_at(b32_encode('12345678901234567890'), 1), b32_encode('foobar');`]).toString() === '287082MZXW6YTBOI');

const admin = await mk(), PW = 'adminpass1', EM = 'admin@studio.com';
const setup = fs.readFileSync(SITE + '/SETUP_CODE.php', 'utf8').match(/code: (\w+)/)[1];
await admin.post('setup_admin', { code: setup, name: 'Admin', email: EM, password: PW }); await admin.me();
const other = await mk(); let j = await other.post('login', { email: EM, password: PW }); ck('before: password alone is enough', j.ok && j.user); await other.me();
ck('overview warns', (await admin.get('admin_stats')).totp_on === false);

// turn on
ck('start needs admin', !(await (await mk()).post('totp_start')).ok);
const s = await admin.post('totp_start'); ck('secret and address', /^[A-Z2-7]{32}$/.test(s.secret) && s.uri.startsWith('otpauth://totp/') && s.uri.includes('admin%40studio.com'), s);
const key = b32(s.secret);
ck('wrong password refused', !(await admin.post('totp_enable', { code: code(key), password: 'nope' })).ok); ck('wrong code refused', !(await admin.post('totp_enable', { code: '000000', password: PW })).ok);
j = await admin.post('totp_enable', { code: code(key, -1), password: PW }); ck('turned on, 8 backup codes', j.ok && j.totp_on && j.codes.length === 8, j); const backups = j.codes;
ck('codes are stored scrambled', !db('select backup_codes from users where id=1').includes(backups[0].replace('-', '')));
ck('this device stays in', (await admin.get('admin_stats')).ok); ck('other devices are out', !(await other.get('admin_stats')).ok);
ck('secret is never sent again', !JSON.stringify(await admin.get('admin_security')).includes(s.secret) && !(await admin.post('totp_start')).ok);

// login
const l = await mk(); j = await l.post('login', { email: EM, password: PW }); ck('password now asks for the code', j.ok && j.need_code && !j.user, j); await l.me();
ck('not logged in without the code', !(await l.get('admin_stats')).ok && !(await l.me()).user); await l.me();
ck('wrong code', !(await l.post('login_code', { code: '123456' })).ok);
const good = code(key); j = await l.post('login_code', { code: good.slice(0, 3) + ' ' + good.slice(3) }); ck('right code logs in', j.ok && j.user.role === 'admin', j); await l.me(); ck('admin works', (await l.get('admin_stats')).totp_on === true);
const l2 = await mk(); await l2.post('login', { email: EM, password: PW }); await l2.me(); ck('same code cannot be used twice', !(await l2.post('login_code', { code: good })).ok);
j = await l2.post('login_code', { code: backups[0].toLowerCase() }); ck('backup code works', j.ok, j);
const l3 = await mk(); await l3.post('login', { email: EM, password: PW }); await l3.me(); ck('backup code only once', !(await l3.post('login_code', { code: backups[0] })).ok);
ck('code step without password', (await (await mk()).post('login_code', { code: code(key, 1) })).code === 'RESTART');
for (let i = 0; i < 3; i++) await l3.post('login_code', { code: '00000' + i }); j = await l3.post('login_code', { code: '000009' }); ck('5 wrong codes: start again', j.code === 'RESTART', j);
db('delete from login_fails');

// email reset does not go around the authenticator
db("delete from reset_log"); fs.rmSync(W + '/mail.txt', { force: true }); const f = await mk(); await f.post('forgot_send', { email: EM }); await new Promise((r) => setTimeout(r, 400));
const mail = fs.readFileSync(W + '/mail.txt', 'utf8'); const sub = [...mail.matchAll(/Subject: =\?UTF-8\?B\?([^?]+)/g)].map((m) => Buffer.from(m[1], 'base64').toString()).find((x) => /^\d{6} is your/.test(x));
j = await f.post('forgot_reset', { email: EM, code: sub.slice(0, 6), password: 'adminpass2' }); ck('new password by email still asks for the code', j.ok && j.need_code, j); await f.me(); ck('and is not logged in', !(await f.get('admin_stats')).ok);
await f.me(); j = await f.post('login_code', { code: backups[1] }); ck('then the code lets in', j.ok, j); await f.me();

// limits
db('delete from login_fails'); for (let i = 0; i < 10; i++) await l3.post('login', { email: EM, password: 'x' + i }); j = await l3.post('login', { email: EM, password: 'adminpass2' }); ck('10 wrong passwords stop this connection', !j.ok && /15 minutes/.test(j.error));
db('delete from login_fails'); db(`with recursive c(x) as (select 1 union all select x+1 from c where x<30) insert into login_fails (ip,at,who) select '9.9.9.'||x, strftime('%s','now'), '${EM}' from c`);
ck('30 wrong passwords from many places stop the account', /15 minutes/.test((await l3.post('login', { email: EM, password: 'adminpass2' })).error)); db('delete from login_fails');

// forged links and headers
await f.post('admin_settings_save', { trial_days: '14' }); const u = await mk(); j = await u.post('register', { name: 'Ravi', email: 'r@x.com', phone: '+91 9000011111', password: 'pass1234' }); ck('trial for a new studio', j.user?.plan_active, j);
const uid = j.user.id; const before = db(`select plan_expires_at from users where id=${uid}`);
for (const q of [`admin_user_action&id=${uid}&action=extend&days=300`, `admin_user_action&id=${uid}&action=block`, `admin_plan_save&id=1&name=x&price=1&days=9&active=1`, 'admin_settings_save', 'logout', 'totp_disable', 'smug_disconnect', 'admin_run_jobs']) { const r = await f.raw('api.php?r=' + q); ck('a link cannot do: ' + q.split('&')[0], r.status === 404); }
ck('nothing changed', db(`select plan_expires_at from users where id=${uid}`) === before && db(`select status from users where id=${uid}`) === 'active' && (await f.get('admin_stats')).ok);
let r = await f.raw('api.php?r=admin_user_action', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: uid, action: 'block' }) }); ck('POST without the page key refused', r.status === 403);
ck('no framing', r.headers.get('x-frame-options') === 'SAMEORIGIN');
j = await u.post('register', { name: 'Ravi', email: 'r2@x.com', phone: '09000011111', password: 'pass1234' }); ck('second trial with the same mobile refused', j.ok && !j.user.plan_active, j);
await u.me(); await u.post('login', { email: 'r@x.com', password: 'pass1234' }); await u.me();
for (const x of ['admin_stats', 'admin_users', 'admin_plans', 'admin_payments', 'admin_settings', 'admin_sites', 'admin_security', 'admin_payment_proof', 'admin_qr', 'smug_connect']) { const q = await (await u.raw('api.php?r=' + x)).text(); ck('studio cannot open ' + x, q.includes('Admin only')); }
for (const x of ['admin_user_action', 'admin_plan_save', 'admin_settings_save', 'admin_payment_review', 'admin_site_action', 'admin_qr_upload', 'totp_start', 'totp_disable', 'backup_codes', 'rz_test', 'admin_run_jobs']) ck('studio cannot use ' + x, (await u.post(x, { id: uid, action: 'extend', days: 99 })).code === 'ADMIN');
ck('short password refused', !(await (await mk()).post('register', { name: 'S', email: 's@x.com', phone: '9000022222', password: 'abc1234' })).ok);

// plans
const act = (d) => f.post('admin_user_action', { id: uid, ...d }), exp = () => +db(`select plan_expires_at from users where id=${uid}`), now = () => Date.now() / 1000, day = 86400;
const P = (await f.get('admin_plans')).plans, mo = P.find((p) => p.days === 30), yr = P.find((p) => p.days === 365);
let e0 = exp(); await act({ action: 'activate_plan', plan_id: mo.id, amount: '799' }); ck('monthly is added after the trial', exp() === e0 + 30 * day);
e0 = exp(); j = await act({ action: 'activate_plan', plan_id: yr.id, start: 'today' }); ck('yearly from today', Math.abs(exp() - now() - 365 * day) < 5 && (await u.me()).user.plan_name === yr.name, j); await u.me();
const dstr = (t) => new Date(t * 1000).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
j = await act({ action: 'set_end', date: dstr(now() + 10 * day) }); ck('end date earlier', j.ok && dstr(exp()) === dstr(now() + 10 * day), j); ck('past date refused', !(await act({ action: 'set_end', date: '2020-01-01' })).ok); ck('bad date refused', !(await act({ action: 'set_end', date: '2027-02-31' })).ok);
await act({ action: 'end_plan' }); ck('deactivated', !(await u.me()).user.plan_active); await act({ action: 'set_end', date: dstr(now() + 3 * day) }); ck('active again', (await u.me()).user.plan_active);
j = await f.post('admin_plan_save', { ...mo, price: 999, mrp: 1999, offer_label: 'Diwali', active: 1 }); const pub = async () => (await (await mk()).get('plans')).plans.find((p) => p.id === mo.id); let p = await pub(); ck('price and offer changed', p.price_paise === 99900 && p.mrp_paise === 199900, p);
const page = await (await fetch(B + '/pricing.php')).text(); ck('website shows it at once', page.includes('₹999') && page.includes('₹1,999') && page.includes('50% off') && page.includes('Diwali'));
await f.post('admin_plan_save', { ...mo, price: 999, mrp: 999, offer_label: '', active: 1 }); ck('no offer', (await pub()).mrp_paise === 0); await f.post('admin_plan_save', { ...mo, price: 999, mrp: 0, active: 0 }); ck('hidden plan', !(await pub()));

// list, webhook secret, turn off, lost phone
await f.post('admin_settings_save', { rz_webhook_secret: 'hooksecret' }); j = await f.get('admin_settings'); ck('webhook secret is not shown', j.settings.rz_webhook_secret_set && !JSON.stringify(j).includes('hooksecret'));
j = await f.get('admin_security'); const log = JSON.stringify(j.log); ck('activity list', ['Logged in', 'Wrong authenticator code', 'Wrong admin password', 'Plan activated', 'Plan deactivated', 'Price or plan saved', 'Settings changed', 'Admin password reset by email'].every((x) => log.includes(x)) && !log.includes('hooksecret'), j.log.map((x) => x.what)); ck('backup codes left', j.backup_left === 6, j.backup_left);
db("update users set totp_last=0 where id=1"); ck('off needs password', !(await f.post('totp_disable', { password: 'x', code: code(key) })).ok); j = await f.post('backup_codes', { password: 'adminpass2', code: code(key) }); ck('new backup codes', j.ok && j.codes.length === 8 && !j.codes.includes(backups[2]), j);
j = await f.post('totp_disable', { password: 'adminpass2', code: j.codes[0] }); ck('turned off', j.ok && !j.totp_on, j); ck('password alone again', (await (await mk()).post('login', { email: EM, password: 'adminpass2' })).user);
const k2 = (await f.post('totp_start')).secret; await f.post('totp_enable', { code: code(b32(k2)), password: 'adminpass2' }); ck('on again', (await (await mk()).post('login', { email: EM, password: 'adminpass2' })).need_code);
fs.writeFileSync(SITE + '/RESET_ADMIN.txt', ''); const z = await mk(); const c2 = fs.readFileSync(SITE + '/SETUP_CODE.php', 'utf8').match(/code: (\w+)/)[1];
ck('studio email cannot become admin', !(await z.post('setup_admin', { code: c2, name: 'A', email: 'r@x.com', password: 'adminpass3' })).ok); j = await z.post('setup_admin', { code: c2, name: 'Admin', email: EM, password: 'adminpass3' }); ck('lost phone: reset file turns it off', j.ok && db('select totp_on from users where id=1') === '0', j);
// idle
const sess = fs.readdirSync(DATA + '/sessions').map((x) => DATA + '/sessions/' + x); await z.me(); for (const x of sess) { const t = fs.readFileSync(x, 'utf8'); if (t.includes('seen|i:')) fs.writeFileSync(x, t.replace(/seen\|i:\d+/, 'seen|i:1000')); } ck('admin is logged out after a day without use', !(await z.get('admin_stats')).ok);
await new Promise((r) => setTimeout(r, 300)); ck('login email sent', Buffer.from(fs.readFileSync(W + '/mail.txt', 'utf8')).toString().includes(Buffer.from('New login to your Studio').toString('base64').slice(0, 28)));
console.log(`\n${pass} passed, ${failN} failed`);

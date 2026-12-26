// Forgot password with a code by email: mail() without setup, Gmail-style SMTP (465 and STARTTLS), limits, sessions.
import { execFileSync } from 'node:child_process'; import fs from 'node:fs'; import tls from 'node:tls'; import net from 'node:net';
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
const body = (raw) => Buffer.from(raw.split(/\r?\n\r?\n/).slice(1).join('').replace(/=====END[\s\S]*/, '').replace(/\s/g, ''), 'base64').toString();
const lastMail = () => { const a = fs.existsSync(W + '/mail.txt') ? fs.readFileSync(W + '/mail.txt', 'utf8').split('=====END\n').filter(Boolean).filter((m) => /Your code to set/.test(body(m))) : []; return { n: a.length, raw: a.at(-1) || '' }; };
const codeOf = (t) => t.match(/\n(\d{6})\n/)?.[1];
const later = () => db('UPDATE reset_log SET at = at - 61');

const admin = await mk(); const sc = fs.readFileSync(SITE + '/SETUP_CODE.php', 'utf8').match(/code: (\w+)/)[1];
await admin.post('setup_admin', { code: sc, name: 'Admin', email: 'admin@studio.com', password: 'adminpass1' }); await admin.me();
const user = await mk(); await user.post('register', { name: 'Rohit', email: 'rohit@x.com', phone: '9000000004', password: 'oldpass1' }); await user.me();
const blocked = await mk(); await blocked.post('register', { name: 'Blk', email: 'blk@x.com', phone: '9000000005', password: 'oldpass1' }); db("UPDATE users SET status='blocked' WHERE email='blk@x.com'");

// --- no setup: mail()
const a = await mk(); let j = await a.me(); ck('works with no setup', j.site.mail_ready === true);
j = await a.post('forgot_send', { email: ' Rohit@X.com ' }); ck('code sent', j.ok, JSON.stringify(j));
let m = lastMail(), code = codeOf(body(m.raw)); ck('mail has the code', /^\d{6}$/.test(code || ''), m.raw); ck('mail goes to the user', /^To: rohit@x.com$/m.test(m.raw)); ck('sender is the site', /noreply@127.0.0.1/.test(m.raw));
ck('code not in the reply or database', !JSON.stringify(j).includes(code) && !db('select * from password_resets').includes(code));
j = await a.post('forgot_send', { email: 'rohit@x.com' }); ck('second code must wait', !j.ok && /wait/.test(j.error));
j = await a.post('forgot_send', { email: 'nobody@x.com' }); ck('unknown email is told', !j.ok && /No account/.test(j.error));
j = await a.post('forgot_send', { email: 'blk@x.com' }); ck('blocked account refused', !j.ok); ck('only one mail went out', lastMail().n === 1);
j = await a.post('forgot_send', { email: 'x@x.com\r\nBcc: y@y.com' }); ck('header injection refused', !j.ok);
j = await (await a.raw('api.php?r=forgot_send&email=rohit@x.com')).json(); ck('GET refused', !j.ok);
j = await (await fetch(B + '/api.php?r=forgot_send', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"email":"rohit@x.com"}' })).json(); ck('needs CSRF', !j.ok);
j = await a.post('forgot_reset', { email: 'rohit@x.com', code, password: '123' }); ck('short password refused', !j.ok);
const bad = code === '111111' ? '222222' : '111111';
j = await a.post('forgot_reset', { email: 'rohit@x.com', code: bad, password: 'newpass1' }); ck('wrong code refused', !j.ok && /Wrong code/.test(j.error));
j = await a.post('forgot_reset', { email: 'admin@studio.com', code, password: 'newpass123' }); ck('code is only for its own account', !j.ok);
j = await a.post('forgot_reset', { email: 'rohit@x.com', code: code.slice(0, 3) + ' ' + code.slice(3), password: 'newpass1' }); ck('right code works', j.ok, JSON.stringify(j));
ck('logged in after reset', (await a.me()).user?.email === 'rohit@x.com'); ck('other devices logged out', !(await user.me()).user);
j = await a.post('forgot_reset', { email: 'rohit@x.com', code, password: 'again111' }); ck('code works once', !j.ok);
const l = await mk(); ck('old password refused', !(await l.post('login', { email: 'rohit@x.com', password: 'oldpass1' })).ok); ck('new password works', (await l.post('login', { email: 'rohit@x.com', password: 'newpass1' })).ok); await l.me();
j = await l.post('change_password', { current: 'newpass1', new: 'newpass2' }); ck('change password keeps this login', j.ok && (await l.me()).user); ck('and ends the other one', !(await a.me()).user);
const sw = await mk(); await sw.post('login', { email: 'rohit@x.com', password: 'newpass2' }); await sw.me(); await sw.post('login', { email: 'admin@studio.com', password: 'adminpass1' }); ck('switching account in one browser', (await sw.me()).user?.role === 'admin');

// --- tries and time
later(); await l.post('forgot_send', { email: 'rohit@x.com' }); code = codeOf(body(lastMail().raw)); const b2 = code === '111111' ? '222222' : '111111';
const rs = await Promise.all(Array.from({ length: 8 }, async () => (await mk()).post('forgot_reset', { email: 'rohit@x.com', code: b2, password: 'newpass9' }))); ck('five tries, even in parallel', rs.filter((x) => /Wrong code/.test(x.error)).length === 5, JSON.stringify(rs.map((x) => x.error)));
j = await l.post('forgot_reset', { email: 'rohit@x.com', code, password: 'newpass9' }); ck('right code refused after five wrong', !j.ok);
later(); await l.post('forgot_send', { email: 'rohit@x.com' }); code = codeOf(body(lastMail().raw)); db('UPDATE password_resets SET expires_at = strftime(\'%s\',\'now\') - 1');
j = await l.post('forgot_reset', { email: 'rohit@x.com', code, password: 'newpass9' }); ck('old code refused', !j.ok && j.code === 'CODE_OVER');
for (let i = 0; i < 2; i++) { later(); await l.post('forgot_send', { email: 'rohit@x.com' }); } later(); j = await l.post('forgot_send', { email: 'rohit@x.com' }); ck('five codes an hour', !j.ok && /one hour/.test(j.error), JSON.stringify(j));

// --- admin
db('DELETE FROM reset_log'); const ad = await mk(); j = await ad.post('forgot_send', { email: 'admin@studio.com' }); code = codeOf(body(lastMail().raw)); ck('admin gets a code', j.ok && code);
j = await ad.post('forgot_reset', { email: 'admin@studio.com', code, password: 'short77' }); ck('admin needs 8 characters', !j.ok);
j = await ad.post('forgot_reset', { email: 'admin@studio.com', code, password: 'adminpass2' }); ck('admin reset', j.ok && (await ad.me()).user.role === 'admin', JSON.stringify(j));
j = await ad.post('admin_user_action', { id: 1, action: 'reset_password', password: 'adminpass3' }); ck('admin changing own password stays in', j.ok && (await ad.me()).user);

// --- SMTP
const got = []; let refuse = false;
const talk = (s, secure) => { let st = 'cmd', data = ''; const w = (x) => s.write(x + '\r\n'); if (!s.upgraded) w('220 test'); let buf = '';
  s.on('error', () => {}); s.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\r\n')) >= 0) { const L = buf.slice(0, i); buf = buf.slice(i + 2);
    if (st === 'data') { if (L === '.') { got.push({ data, user: s.u, pass: s.p, secure, to: s.to }); st = 'cmd'; data = ''; w('250 ok'); } else data += L + '\r\n'; continue; }
    if (st === 'user') { s.u = Buffer.from(L, 'base64') + ''; st = 'pass'; w('334 UGFz'); continue; }
    if (st === 'pass') { s.p = Buffer.from(L, 'base64') + ''; st = 'cmd'; w(refuse ? '535 5.7.8 bad login' : '235 ok'); continue; }
    if (/^EHLO/.test(L)) { w('250-test'); w('250 AUTH LOGIN'); } else if (/^AUTH/.test(L)) { if (!secure) { got.push('PLAINTEXT LOGIN'); } st = 'user'; w('334 VXNlcg=='); }
    else if (/^STARTTLS/.test(L)) { w('220 go'); s.removeAllListeners('data'); const t = new tls.TLSSocket(s, { isServer: true, key, cert }); t.upgraded = true; talk(t, true); return; }
    else if (/^RCPT/.test(L)) { s.to = L; w('250 ok'); } else if (/^DATA/.test(L)) { st = 'data'; w('354 go'); } else if (/^QUIT/.test(L)) { w('221 bye'); s.end(); } else w('250 ok'); } }); };
const key = fs.readFileSync(W + '/key.pem'), cert = fs.readFileSync(W + '/cert.pem');
const s465 = tls.createServer({ key, cert }, (s) => talk(s, true)); await new Promise((r) => s465.listen(465, r)); const s587 = net.createServer((s) => talk(s, false)); await new Promise((r) => s587.listen(3587, r));
const before = lastMail().n;
for (const port of ['465', '3587']) {
  db('DELETE FROM reset_log'); got.length = 0; j = await ad.post('admin_settings_save', { mail_type: 'other', mail_host: 'localhost', mail_port: port, mail_user: 'studio@x.com', mail_pass: 'app pass' });
  j = await ad.post('admin_mail_test'); ck(`test email on ${port}`, j.ok && got[0]?.secure && got[0].user === 'studio@x.com' && got[0].pass === 'app pass', JSON.stringify([j, got]));
  j = await l.post('forgot_send', { email: 'rohit@x.com' }); ck(`code on ${port}`, j.ok && codeOf(body(got[1]?.data || '')) && /rohit@x.com/.test(got[1].to), JSON.stringify(j));
}
ck('login never sent unencrypted', !got.includes('PLAINTEXT LOGIN')); ck('mail() not used with SMTP', lastMail().n === before);
code = codeOf(body(got[1].data)); j = await l.post('forgot_reset', { email: 'rohit@x.com', code, password: 'newpass5' }); ck('reset with SMTP code', j.ok);
j = await ad.get('admin_settings'); ck('email password never shown', j.settings.mail_pass_set === true && !JSON.stringify(j).includes('app pass'));
refuse = true; j = await ad.post('admin_mail_test'); ck('wrong email password explained', !j.ok && /App password/.test(j.error)); db('DELETE FROM reset_log');
j = await l.post('forgot_send', { email: 'rohit@x.com' }); ck('user sees a simple message', !j.ok && !/535|smtp/i.test(j.error), j.error);
await ad.post('admin_settings_save', { mail_host: 'localhost', mail_port: '3999' }); j = await ad.post('admin_mail_test'); ck('closed server explained', !j.ok && /connect/.test(j.error));
await ad.post('admin_settings_save', { mail_type: 'gmail', mail_user: '' }); ck('incomplete setup = not ready', (await l.me()).site.mail_ready === false);
j = await l.post('admin_mail_test'); ck('test email is admin only', !j.ok);
const log = fs.readFileSync(W + '/php.log', 'utf8'); ck('no PHP warnings', !/PHP (Warning|Fatal|Deprecated|Notice)/.test(log), log.match(/PHP (Warning|Fatal|Deprecated|Notice).*/)?.[0]);
console.log(`\n${pass} passed, ${failN} failed`); process.exit(0);

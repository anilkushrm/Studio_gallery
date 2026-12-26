// Public pages: load, links work, business details and prices appear, nothing unsafe is printed.
import fs from 'node:fs'; import { execFileSync, spawn } from 'node:child_process';
const B = 'http://127.0.0.1:3300', DATA = process.argv[2];
let pass = 0, failN = 0; const ck = (n, ok, x = '') => { ok ? pass++ : failN++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${ok ? '' : '  ' + x}`); };
const get = async (p) => { const r = await fetch(B + '/' + p); return { s: r.status, t: await r.text(), h: r.headers }; };
const pages = ['', 'pricing', 'about', 'contact', 'terms', 'privacy', 'refund', 'shipping', 'delete-account'];
for (const p of pages) { const r = await get(p); ck(p + ' loads', r.s === 200 && r.t.includes('</html>') && !/Warning|Fatal|Notice/.test(r.t), r.s + r.t.slice(-200)); ck(p + ' sets no cookie', !r.h.get('set-cookie')); }
const links = new Set(); for (const p of pages) for (const m of (await get(p)).t.matchAll(/(?:href|src)="([^"#:]+?)(?:[?#][^"]*)?"/g)) links.add(m[1]);
for (const l of links) ck('link ' + l, (await get(l)).s === 200);
ck('no .html or .php in page links', ![...links].some((l) => /\.(html|php)$/.test(l)), [...links].join(' '));
{ const { t } = await get('contact'); ck('support contact is filled in', ['+91 95077 36068', 'wa.me/919507736068', 'support@aiphotoflow.in', '10 AM to 7 PM'].every((x) => t.includes(x))); }
const db = (q) => execFileSync('sqlite3', [DATA + '/app.sqlite', q]);
db("INSERT OR REPLACE INTO settings(k,v) VALUES('biz_name','Test <b>Studio</b>'),('biz_address','Line 1\nCity 800001'),('support_phone','9000000000'),('support_email','a@b.co'),('support_whatsapp','09111111111'),('refund_days','3'),('show_phone','0')");
db('UPDATE plans SET price_paise=12345600, mrp_paise=24999900 WHERE days=365');
let r = await get('contact'); ck('contact shows details, escaped', r.t.includes('City 800001') && r.t.includes('Test &lt;b&gt;Studio') && !r.t.includes('<b>Studio</b>') && r.t.includes('wa.me/919111111111'));
for (const p of pages) ck(p + ' does not show the phone number', !(await get(p)).t.includes('9000000000'));
db("INSERT OR REPLACE INTO settings(k,v) VALUES('show_phone','1')"); ck('phone shows when admin switches it on', (await get('contact')).t.includes('9000000000'));
r = await get('refund'); ck('refund days from admin', r.t.includes('within 3 days'));
r = await get('pricing'); ck('price from admin, Indian format', r.t.includes('₹1,23,456') && r.t.includes('₹2,49,999') && r.t.includes('51% off'), (r.t.match(/₹[\d,]+/g) || []).join(' '));
r = await get('lib/site.php'); ck('lib file direct access', !r.t.includes('<html'));
// header buttons follow the real login state
const me = await fetch(B + '/api.php?r=me'); const ck1 = me.headers.getSetCookie()[0].split(';')[0]; const csrf = (await me.json()).csrf;
const home = async (c) => (await fetch(B + '/index.php', { headers: { Cookie: c } })).text();
ck('visitor with a session sees Log in', (await home(ck1)).includes('>Log in<'));
const rg = await fetch(B + '/api.php?r=register', { method: 'POST', headers: { Cookie: ck1, 'X-CSRF': csrf, 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Page Test', email: 'p@x.com', phone: '9000000009', password: 'pass1234' }) });
const ck2 = (rg.headers.getSetCookie().pop() || ck1).split(';')[0];
ck('logged-in user sees My galleries', (await rg.json()).ok && (await home(ck2)).includes('>My galleries<'));
// SEO
const titles = new Set(), descs = new Set();
for (const p of pages) { const { t } = await get(p); const c = t.match(/rel="canonical" href="([^"]+)"/)?.[1]; ck(p + ' canonical', c === B + '/' + p, c); ck(p + ' one h1', (t.match(/<h1/g) || []).length === 1);
  const ti = t.match(/<title>([^<]+)/)[1], de = t.match(/name="description" content="([^"]+)"/)[1]; ck(p + ' title and description', ti.length <= 70 && de.length >= 50 && de.length <= 165, ti.length + '/' + de.length); titles.add(ti); descs.add(de); ck(p + ' can be indexed', !t.includes('noindex')); }
ck('titles and descriptions unique', titles.size === 9 && descs.size === 9);
r = await get('robots.txt'); ck('robots allows', r.s === 200 && /Allow: \/\n/.test(r.t) && !/Disallow: \/\s*\n/.test(r.t));
r = await get('sitemap.xml'); const locs = [...r.t.matchAll(/<loc>([^<]+)/g)].map((m) => m[1]); ck('sitemap has 9 pages', locs.length === 9); for (const l of locs) ck('sitemap ' + l, (await fetch(l)).status === 200);
const ld = JSON.parse((await get('')).t.match(/ld\+json">(.*?)<\/script>/s)[1]); ck('structured data prices', ld['@graph'][2].offers.some((o) => o.price === '123456.00'));
ck('share image', (await get('assets/img/share.jpg')).s === 200); r = await get('404.php'); ck('404 page', r.s === 404 && r.t.includes('noindex'));
for (const p of ['share', 'admin', 'app']) ck(p + ' stays out of search', (await get(p)).t.includes('noindex'));

// The same site on a server without .htaccess (it was left out of an upload): every link must still open a page
const W = process.argv[4] + '/plain', P = 'http://127.0.0.1:3301'; fs.mkdirSync(W); fs.cpSync(new URL('../studio_gallery', import.meta.url).pathname.replace(/%20/g, ' '), W + '/site', { recursive: true });
ck('lib/htaccess.txt is the same as .htaccess', fs.readFileSync(W + '/site/.htaccess', 'utf8') === fs.readFileSync(W + '/site/lib/htaccess.txt', 'utf8'));
const want = fs.readFileSync(W + '/site/.htaccess', 'utf8'); fs.writeFileSync(W + '/site/.htaccess', '# host line\n');
const srv = spawn('php', ['-S', '127.0.0.1:3301'], { cwd: W + '/site', stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 1000));
const real = (p) => fs.existsSync(W + '/site/' + p); const found = new Set();
for (const p of ['index', 'pricing', 'about', 'contact', 'terms', 'privacy', 'refund', 'shipping', 'delete-account']) { const t = await (await fetch(`${P}/${p}.php`)).text(); for (const m of t.matchAll(/href="([^"#:?]+)(?=["#?])/g)) found.add(m[1]); ck('plain canonical ' + p, t.includes(`rel="canonical" href="${P}/${p === 'index' ? '' : p + '.php'}"`)); }
for (const l of found) ck('plain link ' + l, l === './' || real(l)); ck('plain old hash links', (await (await fetch(P + '/index.php')).text()).includes("location.replace('app.html'"));
for (const m of (await (await fetch(P + '/sitemap.php')).text()).matchAll(/<loc>[^<]*\/([^<]*)</g)) ck('plain sitemap ' + m[1], !m[1] || real(m[1]));
const now = fs.readFileSync(W + '/site/.htaccess', 'utf8'); ck('.htaccess put in place, host line kept', now.startsWith(want) && now.endsWith('# host line\n')); await fetch(P + '/index.php'); ck('and only once', fs.readFileSync(W + '/site/.htaccess', 'utf8') === now);
fs.unlinkSync(W + '/site/.htaccess'); await fetch(P + '/api.php?r=me'); ck('.htaccess created when missing', fs.readFileSync(W + '/site/.htaccess', 'utf8') === want); srv.kill();

console.log(`\n${pass} passed, ${failN} failed`);

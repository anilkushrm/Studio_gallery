// Studio branding, cover photo, enquiries: rules and access.
import { execFileSync } from 'node:child_process'; import fs from 'node:fs';
const B = 'http://127.0.0.1:3300', DATA = process.argv[2], SITE = process.argv[3];
let pass = 0, failN = 0; const ck = (n, ok, x = '') => { ok ? pass++ : failN++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${ok ? '' : '  ' + x}`); };
const db = (q) => execFileSync('sqlite3', [DATA + '/app.sqlite', q]).toString().trim();
class C { cookie = ''; csrf = '';
  async raw(p, i = {}) { i.headers = { ...(i.headers || {}), Cookie: this.cookie }; const r = await fetch(B + '/' + p, i); for (const c of r.headers.getSetCookie()) this.cookie = c.split(';')[0]; return r; }
  async me() { const j = await (await this.raw('api.php?r=me')).json(); this.csrf = j.csrf; return j.user; }
  async get(r, q = {}) { return (await this.raw(`api.php?r=${r}&` + new URLSearchParams(q))).json(); }
  async post(r, d = {}) { const fd = d instanceof FormData; return (await this.raw('api.php?r=' + r, { method: 'POST', headers: { 'X-CSRF': this.csrf, ...(fd ? {} : { 'Content-Type': 'application/json' }) }, body: fd ? d : JSON.stringify(d) })).json(); } }
const a = new C(), b = new C(), v = new C(); for (const [c, e] of [[a, 'a@x.com'], [b, 'b@x.com']]) { await c.me(); await c.post('register', { name: 'Studio ' + e[0], email: e, phone: '9000000001', password: 'pass1234' }); await c.me(); }
const now = Math.floor(Date.now() / 1000), id = (e) => db(`SELECT id FROM users WHERE email='${e}'`);
db(`UPDATE users SET plan_expires_at=${now + 9e6}`);
for (const [e, t] of [['a@x.com', 'tokenAAAAAAA'], ['b@x.com', 'tokenBBBBBBB']]) db(`INSERT INTO galleries (user_id,title,album_key,album_uri,share_token,created_at) VALUES (${id(e)},'G','k','u','${t}',${now})`);
const ga = db("SELECT id FROM galleries WHERE share_token='tokenAAAAAAA'"), gb = db("SELECT id FROM galleries WHERE share_token='tokenBBBBBBB'");
for (const [g, vid] of [[ga, 0], [ga, 0], [ga, 1], [gb, 0]]) db(`INSERT INTO media (gallery_id,image_uri,file_name,is_video,state,created_at) VALUES (${g},'/x','f',${vid},'ready',${now})`);
const ma = db(`SELECT group_concat(id) FROM media WHERE gallery_id=${ga}`).split(',').map(Number), mb = +db(`SELECT id FROM media WHERE gallery_id=${gb}`);
let s = await v.get('share', { t: 'tokenAAAAAAA' }); ck('name falls back to account name', s.gallery.owner === 'Studio a' && !s.studio.logo && s.studio.enquiry);
ck('profile: email shown, number hidden at first', s.studio.email === 'a@x.com' && s.studio.phone === '' && s.studio.person === '');
const form = (o, file) => { o = { name: 'Studio a', phone: '9000000001', ...o }; const f = new FormData(); for (const k in o) f.append(k, o[k]); if (file) f.append('logo', new Blob([file]), 'l.png'); return f; };
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
let j = await a.post('studio_save', form({ studio_name: 'Sharma <b>', studio_phone: '09876543210', studio_insta: 'https://www.instagram.com/sharma.studio/?x=1', enquiry_on: 1, show_phone: 1 }, png)); ck('save studio', j.ok, JSON.stringify(j));
s = await v.get('share', { t: 'tokenAAAAAAA' }); ck('client sees branding', s.gallery.owner === 'Sharma <b>' && s.studio.logo && s.studio.insta === 'sharma.studio' && s.studio.phone === '09876543210');
let r = await v.raw('api.php?r=studio_logo&t=tokenAAAAAAA'); ck('client can load logo', r.status === 200 && r.headers.get('content-type') === 'image/png');
r = await v.raw('api.php?r=studio_logo'); ck('no logo without login or link', r.status !== 200 || !/image/.test(r.headers.get('content-type')));
r = await v.raw('api.php?r=studio_logo&t=bad'); ck('no logo with bad link', !/image/.test(r.headers.get('content-type')));
j = await a.post('studio_save', form({ studio_name: 'x', enquiry_on: 1 }, '<?php echo 1;')); ck('non-image logo refused', !j.ok);
j = await a.post('studio_save', form({ studio_insta: 'bad name"><' })); ck('bad instagram refused', !j.ok);
j = await a.post('studio_save', form({ studio_phone: '123' })); ck('short phone refused', !j.ok);
j = await a.post('gallery_cover', { id: ga, mid: ma[1] }); ck('set cover', j.ok); s = await v.get('share', { t: 'tokenAAAAAAA' }); ck('client gets cover', s.gallery.cover_media === ma[1]);
j = await a.get('dashboard'); ck('dashboard uses cover', j.galleries[0].cover_id === ma[1]);
ck('video cannot be cover', !(await a.post('gallery_cover', { id: ga, mid: ma[2] })).ok); ck('photo of another studio refused', !(await a.post('gallery_cover', { id: ga, mid: mb })).ok); ck('other studio cannot set cover', !(await b.post('gallery_cover', { id: ga, mid: ma[0] })).ok);
db(`DELETE FROM media WHERE id=${ma[1]}`); j = await a.get('dashboard'); ck('cover deleted: first photo used', j.galleries[0].cover_id === ma[0]);
const pf = form({ studio_name: 'P', enquiry_on: 1 }); pf.append('poster', new Blob([png]), 'p.png'); j = await a.post('studio_save', pf); s = await v.get('share', { t: 'tokenAAAAAAA' }); ck('poster on client link', j.ok && s.studio.poster !== '', JSON.stringify(j));
r = await v.raw('api.php?r=studio_poster&t=tokenAAAAAAA'); ck('client loads poster', r.status === 200 && r.headers.get('content-type') === 'image/png'); ck('no poster without link', !/image/.test((await v.raw('api.php?r=studio_poster')).headers.get('content-type'))); ck('other studio has none', (await v.get('share', { t: 'tokenBBBBBBB' })).studio.poster === '');
await a.post('studio_save', form({ enquiry_on: 1 })); ck('poster kept on normal save', (await a.me()).studio.poster !== ''); const bad = form({}); bad.append('poster', new Blob(['<?php']), 'p.png'); ck('non-image poster refused', !(await a.post('studio_save', bad)).ok);
await a.post('studio_save', form({ enquiry_on: 1, remove_poster: 1 })); ck('poster removed', (await a.me()).studio.poster === '' && !fs.readdirSync(DATA + '/studio_logos').some((f) => f.startsWith('p')));
for (const n of ['A', 'A / B', 'A / B / B', 'AB']) { await a.post('folder_create', { gallery: ga, name: n }); db(`INSERT INTO media (gallery_id,image_uri,file_name,is_video,state,folder,created_at) VALUES (${ga},'/x','${n}',0,'ready','${n}',${now})`); }
const tree = () => db(`SELECT group_concat(file_name||'='||folder,';') FROM (SELECT * FROM media WHERE gallery_id=${ga} AND folder!='' ORDER BY file_name)`) + '|' + db(`SELECT group_concat(name,';') FROM (SELECT name FROM folders WHERE gallery_id=${ga} ORDER BY name)`);
await a.post('folder_rename', { gallery: ga, name: 'A', to: 'शादी' }); ck('rename takes inner folders along', tree() === 'A=शादी;A / B=शादी / B;A / B / B=शादी / B / B;AB=AB|AB;शादी;शादी / B;शादी / B / B', tree());
await a.post('folder_rename', { gallery: ga, name: 'शादी', to: 'शादी / B' }); ck('rename into itself keeps files apart', tree().startsWith('A=शादी / B;A / B=शादी / B / B;A / B / B=शादी / B / B / B;AB=AB|'), tree());
ck('too long rename refused', !(await a.post('folder_rename', { gallery: ga, name: 'शादी / B', to: 'x'.repeat(79) })).ok);
const enq = (o = {}) => v.post('share_enquiry', { t: 'tokenAAAAAAA', name: 'Ravi', phone: '9812345678', event: 'Wedding', event_date: '2027-02-14', message: 'Hi', ...o });
ck('enquiry sent', (await enq()).ok); ck('needs name', !(await enq({ name: '' })).ok); ck('needs phone', !(await enq({ phone: '12' })).ok); ck('bad link refused', !(await enq({ t: 'nope' })).ok);
ck('studio sees count', (await a.me()).new_enquiries === 1); ck('other studio sees none', (await b.get('enquiries')).enquiries.length === 0); ck('visitor cannot list', !(await v.get('enquiries')).ok);
j = await a.get('enquiries'); ck('list', j.enquiries.length === 1 && j.enquiries[0].phone === '9812345678' && j.enquiries[0].sender === undefined); ck('count cleared', (await a.me()).new_enquiries === 0);
for (let i = 0; i < 4; i++) await enq(); ck('6th in an hour blocked', !(await enq()).ok);
await b.post('enquiry_delete', { id: j.enquiries[0].id }); ck('other studio cannot delete', db('SELECT COUNT(*) FROM enquiries') === '5'); await a.post('enquiry_delete', { id: j.enquiries[0].id }); ck('delete own', db('SELECT COUNT(*) FROM enquiries') === '4');
await a.post('studio_save', form({ studio_name: 'S', remove_logo: 1 })); s = await v.get('share', { t: 'tokenAAAAAAA' }); ck('logo removed, enquiry off', !s.studio.logo && !s.studio.enquiry && fs.readdirSync(DATA + '/studio_logos').length === 0); ck('enquiry refused when off', !(await enq()).ok);
j = await a.post('studio_save', form({ name: 'Asha Rao', phone: '+919812300000', studio_name: 'Rao Films', show_phone: 1, show_email: 1, enquiry_on: 1 })); s = await v.get('share', { t: 'tokenAAAAAAA' });
ck('client sees new name, studio, number, email', j.ok && s.gallery.owner === 'Rao Films' && s.studio.person === 'Asha Rao' && s.studio.phone === '+919812300000' && s.studio.email === 'a@x.com', JSON.stringify(s.studio));
const me = await a.me(); ck('profile saved', me.name === 'Asha Rao' && me.phone === '+919812300000' && me.studio.name === 'Rao Films'); ck('other studio unchanged', (await b.me()).name === 'Studio b');
ck('empty name refused', !(await a.post('studio_save', form({ name: '' }))).ok); ck('bad mobile refused', !(await a.post('studio_save', form({ phone: '12' }))).ok); ck('mobile cannot be emptied', !(await a.post('studio_save', form({ phone: '' }))).ok);
await a.post('studio_save', form({ studio_name: 'Rao Films' })); s = await v.get('share', { t: 'tokenAAAAAAA' }); ck('email and number hidden when off', s.studio.email === '' && s.studio.phone === '' && !JSON.stringify(s).includes('a@x.com'));
ck('visitor cannot save profile', !(await v.post('studio_save', form({}))).ok);
const n = new C(); await n.me(); await n.post('register', { name: 'New', studio_name: 'New Studio', email: 'n@x.com', phone: '9000000002', password: 'pass1234' }); ck('studio name at sign up', (await n.me()).studio.name === 'New Studio');
db('UPDATE users SET plan_expires_at=1'); ck('paused gallery takes no enquiry', (await enq()).code === 'PAUSED');
console.log(`\n${pass} passed, ${failN} failed`);

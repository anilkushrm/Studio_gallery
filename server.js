import express from 'express';
import multer from 'multer';
import bcrypt from 'bcryptjs';
import cookieSession from 'cookie-session';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { db } from './lib/db.js';
import * as sm from './lib/smugmug.js';
import * as v from './lib/views.js';

const PORT = Number(process.env.PORT) || 3000;
const BASE_URL = (process.env.BASE_URL || `http://localhost:${PORT}`).replace(/\/$/, '');
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || '').toLowerCase().trim();
const MAX_MB = Number(process.env.MAX_UPLOAD_MB) || 2048;
const CALLBACK_URL = `${BASE_URL}/admin/smugmug/callback`;

if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 16) {
  console.error('SESSION_SECRET missing or too short in .env (use 32+ random characters).');
  process.exit(1);
}

const TMP = path.join(import.meta.dirname, 'data', 'tmp');
fs.mkdirSync(TMP, { recursive: true });
const upload = multer({ dest: TMP, limits: { fileSize: MAX_MB * 1024 * 1024, files: 1 } });

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.urlencoded({ extended: false, limit: '100kb' }));
app.use(express.json({ limit: '100kb' }));
app.use(
  cookieSession({
    name: 'sg_sess',
    keys: [process.env.SESSION_SECRET],
    httpOnly: true,
    sameSite: 'lax',
    secure: BASE_URL.startsWith('https://'),
    maxAge: 30 * 24 * 3600 * 1000,
  })
);
app.use('/public', express.static(path.join(import.meta.dirname, 'public'), { maxAge: '1h' }));

// ---------- helpers ----------
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const newToken = () => crypto.randomBytes(12).toString('base64url');
const fixName = (s) => {
  // multer gives latin1-decoded names; convert back to UTF-8 when that is what happened
  const u = Buffer.from(s, 'latin1').toString('utf8');
  return u.includes('�') ? s : u;
};
const safeEq = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

app.use((req, res, next) => {
  const uid = req.session?.uid;
  req.user = uid ? db.prepare('SELECT * FROM users WHERE id = ?').get(uid) ?? null : null;
  if (req.user) req.user.isAdmin = Boolean(ADMIN_EMAIL) && req.user.email === ADMIN_EMAIL;
  next();
});

const auth = (req, res, next) => (req.user ? next() : res.redirect('/login'));
const adminOnly = (req, res, next) =>
  req.user?.isAdmin ? next() : res.status(403).send(v.message('Not allowed', 'Only the site admin can do this.', req.user));

// Flash messages via query string (?e=... / ?ok=...)
const msgs = (req) => ({ error: req.query.e ? String(req.query.e).slice(0, 300) : '', notice: req.query.ok ? String(req.query.ok).slice(0, 300) : '' });
const back = (res, url, key, text) => res.redirect(`${url}${url.includes('?') ? '&' : '?'}${key}=${encodeURIComponent(text)}`);

function ownGallery(req) {
  return db.prepare('SELECT * FROM galleries WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id) ?? null;
}

// Media is visible to its owner, or to anyone holding the gallery's share token (?t=)
function mediaFor(req) {
  const m = db
    .prepare('SELECT media.*, galleries.user_id AS owner_id, galleries.share_token FROM media JOIN galleries ON galleries.id = media.gallery_id WHERE media.id = ?')
    .get(req.params.id);
  if (!m) return null;
  if (req.user && req.user.id === m.owner_id) return { m, owner: true };
  if (req.query.t && safeEq(req.query.t, m.share_token)) return { m, owner: false };
  return null;
}

// ---------- auth pages ----------
app.get('/', (req, res) => res.redirect(req.user ? '/dashboard' : '/login'));
app.get('/login', (req, res) => (req.user ? res.redirect('/dashboard') : res.send(v.authPage('login'))));
app.get('/register', (req, res) => (req.user ? res.redirect('/dashboard') : res.send(v.authPage('register'))));

app.post('/register', wrap(async (req, res) => {
  const name = String(req.body.name || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const values = { name, email };
  if (!name || !/^\S+@\S+\.\S+$/.test(email)) return res.status(400).send(v.authPage('register', { error: 'Please enter your name and a valid email.', values }));
  if (password.length < 6) return res.status(400).send(v.authPage('register', { error: 'Password must be at least 6 characters.', values }));
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) return res.status(400).send(v.authPage('register', { error: 'An account with this email already exists. Please log in.', values }));
  const hash = await bcrypt.hash(password, 10);
  const r = db.prepare('INSERT INTO users(email, name, pass_hash) VALUES(?, ?, ?)').run(email, name, hash);
  req.session.uid = Number(r.lastInsertRowid);
  res.redirect('/dashboard');
}));

app.post('/login', wrap(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  const ok = user && (await bcrypt.compare(String(req.body.password || ''), user.pass_hash));
  if (!ok) return res.status(401).send(v.authPage('login', { error: 'Wrong email or password.', values: { email } }));
  req.session.uid = user.id;
  res.redirect('/dashboard');
}));

app.post('/logout', (req, res) => { req.session = null; res.redirect('/login'); });

// ---------- dashboard ----------
const GALLERY_STATS = `
  SELECT g.*,
    (SELECT COUNT(*) FROM media m WHERE m.gallery_id = g.id) AS media_count,
    (SELECT COUNT(*) FROM media m WHERE m.gallery_id = g.id AND m.is_video = 0) AS photo_count,
    (SELECT COUNT(*) FROM media m WHERE m.gallery_id = g.id AND m.is_video = 1) AS video_count,
    (SELECT COUNT(*) FROM selections s WHERE s.gallery_id = g.id) AS sel_count,
    (SELECT id FROM media m WHERE m.gallery_id = g.id AND m.is_video = 0 ORDER BY id LIMIT 1) AS cover_id
  FROM galleries g WHERE g.user_id = ? ORDER BY g.id DESC`;

app.get('/dashboard', auth, (req, res) => {
  const galleries = db.prepare(GALLERY_STATS).all(req.user.id);
  const totals = {
    galleries: galleries.length,
    photos: galleries.reduce((a, g) => a + g.photo_count, 0),
    videos: galleries.reduce((a, g) => a + g.video_count, 0),
    waiting: galleries.filter((g) => g.media_count > 0 && !g.submitted_at).length,
  };
  res.send(v.dashboard({ user: req.user, galleries, totals, connected: sm.isConnected(), ...msgs(req) }));
});

app.get('/selections', auth, (req, res) => {
  const rows = db.prepare(GALLERY_STATS).all(req.user.id);
  res.send(v.selections({ user: req.user, rows, connected: sm.isConnected() }));
});

app.get('/settings', auth, (req, res) => {
  res.send(v.settings({ user: req.user, connected: sm.isConnected(), account: sm.accountName(), hasKey: sm.hasApiKey(), callbackUrl: CALLBACK_URL, ...msgs(req) }));
});

// ---------- galleries ----------
app.post('/galleries', auth, wrap(async (req, res) => {
  const title = String(req.body.title || '').trim().slice(0, 60);
  if (!title) return back(res, '/dashboard', 'e', 'Please give the gallery a name.');
  if (!sm.isConnected()) return back(res, '/dashboard', 'e', 'SmugMug is not connected yet.');
  try {
    let folder = req.user.folder_node_uri;
    if (!folder) {
      folder = await sm.createUserFolder(req.user);
      db.prepare('UPDATE users SET folder_node_uri = ? WHERE id = ?').run(folder, req.user.id);
    }
    const { nodeUri, albumUri } = await sm.createAlbum(folder, title);
    const r = db.prepare('INSERT INTO galleries(user_id, title, node_uri, album_uri, share_token) VALUES(?, ?, ?, ?, ?)').run(req.user.id, title, nodeUri, albumUri, newToken());
    res.redirect(`/galleries/${r.lastInsertRowid}`);
  } catch (err) {
    console.error(err);
    back(res, '/dashboard', 'e', `Could not create the SmugMug album: ${err.message}`);
  }
}));

app.get('/galleries/:id', auth, (req, res) => {
  const g = ownGallery(req);
  if (!g) return res.status(404).send(v.message('Not found', 'This gallery does not exist.', req.user));
  const filter = ['photos', 'videos', 'selected'].includes(req.query.f) ? req.query.f : 'all';
  const where = { all: '', photos: 'AND m.is_video = 0', videos: 'AND m.is_video = 1', selected: 'AND s.media_id IS NOT NULL' }[filter];
  const media = db
    .prepare(`SELECT m.*, (s.media_id IS NOT NULL) AS selected FROM media m LEFT JOIN selections s ON s.media_id = m.id AND s.gallery_id = m.gallery_id WHERE m.gallery_id = ? ${where} ORDER BY m.id`)
    .all(g.id);
  const c = db
    .prepare(`SELECT SUM(is_video = 0) AS photos, SUM(is_video = 1) AS videos, (SELECT COUNT(*) FROM selections WHERE gallery_id = ?) AS selected FROM media WHERE gallery_id = ?`)
    .get(g.id, g.id);
  const counts = { photos: c.photos || 0, videos: c.videos || 0, selected: c.selected || 0 };
  res.send(v.gallery({ user: req.user, g, media, counts, filter, shareUrl: `${BASE_URL}/s/${g.share_token}`, connected: sm.isConnected(), maxMb: MAX_MB, ...msgs(req) }));
});

app.post('/galleries/:id/upload', auth, upload.single('file'), wrap(async (req, res) => {
  const f = req.file;
  try {
    const g = ownGallery(req);
    if (!g) return res.status(404).json({ error: 'Gallery not found' });
    if (!f) return res.status(400).json({ error: 'No file received' });
    const name = fixName(f.originalname);
    const isRaw = /\.(heic|heif|cr2|cr3|nef|arw|dng|raf|orf|rw2)$/i.test(name);
    if (!/^(image|video)\//.test(f.mimetype) && !isRaw) return res.status(400).json({ error: 'Only photos and videos can be uploaded' });
    const img = await sm.uploadFile(f.path, { albumUri: g.album_uri, fileName: name, mime: f.mimetype });
    const info = await sm.getImage(img.ImageUri).catch(() => null);
    const isVideo = info?.IsVideo ? 1 : f.mimetype.startsWith('video/') ? 1 : 0;
    const r = db
      .prepare('INSERT INTO media(gallery_id, image_uri, album_image_uri, file_name, is_video, thumb_url) VALUES(?, ?, ?, ?, ?, ?)')
      .run(g.id, img.ImageUri, img.AlbumImageUri || null, name, isVideo, info?.ThumbnailUrl || null);
    res.json({ ok: true, id: Number(r.lastInsertRowid) });
  } finally {
    if (f) fs.rm(f.path, { force: true }, () => {});
  }
}));

app.post('/galleries/:id/unlock', auth, (req, res) => {
  const g = ownGallery(req);
  if (!g) return res.redirect('/dashboard');
  db.prepare('UPDATE galleries SET submitted_at = NULL WHERE id = ?').run(g.id);
  back(res, `/galleries/${g.id}`, 'ok', 'Client can change the selection again (same link).');
});

app.post('/galleries/:id/new-link', auth, (req, res) => {
  const g = ownGallery(req);
  if (!g) return res.redirect('/dashboard');
  db.prepare('UPDATE galleries SET share_token = ? WHERE id = ?').run(newToken(), g.id);
  back(res, `/galleries/${g.id}`, 'ok', 'New client link created. The old link no longer works.');
});

app.get('/galleries/:id/selected.txt', auth, (req, res) => {
  const g = ownGallery(req);
  if (!g) return res.redirect('/dashboard');
  const rows = db.prepare('SELECT m.file_name FROM selections s JOIN media m ON m.id = s.media_id WHERE s.gallery_id = ? ORDER BY m.id').all(g.id);
  const header = `${g.title} — client selection (${rows.length} files)${g.client_name ? `\nClient: ${g.client_name}` : ''}${g.client_note ? `\nNote: ${g.client_note}` : ''}\n\n`;
  const lr = rows.map((r) => r.file_name.replace(/\.[^.]+$/, '')).join(', ');
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="selected-${g.id}.txt"`);
  res.send(`${header}${rows.map((r) => r.file_name).join('\n')}\n\n--- For Lightroom filter (copy this line) ---\n${lr}\n`);
});

app.post('/galleries/:id/delete', auth, wrap(async (req, res) => {
  const g = ownGallery(req);
  if (!g) return res.redirect('/dashboard');
  try {
    await sm.deleteNode(g.node_uri);
  } catch (err) {
    if (!/\(404\)/.test(err.message)) return back(res, `/galleries/${g.id}`, 'e', `Could not delete from SmugMug: ${err.message}`);
  }
  db.prepare('DELETE FROM galleries WHERE id = ?').run(g.id);
  back(res, '/dashboard', 'ok', `Gallery “${g.title}” deleted.`);
}));

// ---------- media ----------
const PLACEHOLDER = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"><rect width="300" height="300" fill="#e9e3da"/><text x="150" y="155" font-family="sans-serif" font-size="16" fill="#8a8178" text-anchor="middle">Processing…</text></svg>`;

app.get('/media/:id/thumb', wrap(async (req, res) => {
  const a = mediaFor(req);
  if (!a) return res.status(404).end();
  let url = a.m.thumb_url;
  if (!url) {
    const info = await sm.getImage(a.m.image_uri).catch(() => null);
    url = info?.ThumbnailUrl || null;
    if (url) db.prepare('UPDATE media SET thumb_url = ? WHERE id = ?').run(url, a.m.id);
  }
  if (!url) return res.type('image/svg+xml').set('Cache-Control', 'no-store').send(PLACEHOLDER);
  res.set('Cache-Control', 'private, max-age=3600').redirect(url);
}));

app.get('/media/:id/view', wrap(async (req, res) => {
  const a = mediaFor(req);
  if (!a) return res.status(404).send(v.message('Not found', 'This file is not available.', req.user));
  const url = a.m.is_video ? await sm.largestVideoUrl(a.m.image_uri).catch(() => null) : await sm.largestImageUrl(a.m.image_uri).catch(() => null);
  if (!url) return res.send(v.message('Still processing', 'SmugMug is still processing this file (videos can take a few minutes). Please try again shortly.', req.user));
  res.redirect(url);
}));

app.get('/media/:id/download', auth, wrap(async (req, res) => {
  const a = mediaFor(req);
  if (!a?.owner) return res.status(404).send(v.message('Not found', 'This file is not available.', req.user));
  const r = await sm.openOriginal(a.m.image_uri);
  const ascii = a.m.file_name.replace(/[^\x20-\x7E]/g, '_').replace(/"/g, '');
  res.setHeader('Content-Type', r.headers.get('content-type') || 'application/octet-stream');
  if (r.headers.get('content-length')) res.setHeader('Content-Length', r.headers.get('content-length'));
  res.setHeader('Content-Disposition', `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(a.m.file_name)}`);
  Readable.fromWeb(r.body).pipe(res);
}));

app.post('/media/:id/delete', auth, wrap(async (req, res) => {
  const a = mediaFor(req);
  if (!a?.owner) return res.redirect('/dashboard');
  try {
    await sm.deleteAlbumImage(a.m.album_image_uri || a.m.image_uri);
  } catch (err) {
    if (!/\(404\)/.test(err.message)) return back(res, `/galleries/${a.m.gallery_id}`, 'e', `Could not delete from SmugMug: ${err.message}`);
  }
  db.prepare('DELETE FROM media WHERE id = ?').run(a.m.id);
  back(res, `/galleries/${a.m.gallery_id}`, 'ok', `Deleted ${a.m.file_name}`);
}));

// ---------- client (share link) ----------
const galleryByToken = (token) => db.prepare('SELECT * FROM galleries WHERE share_token = ?').get(String(token)) ?? null;

app.get('/s/:token', (req, res) => {
  const g = galleryByToken(req.params.token);
  if (!g) return res.status(404).send(v.message('Link not valid', 'This selection link is not valid any more. Please ask your photographer for a new link.'));
  const owner = db.prepare('SELECT name FROM users WHERE id = ?').get(g.user_id)?.name || v.SITE;
  const media = db.prepare('SELECT id, is_video FROM media WHERE gallery_id = ? ORDER BY id').all(g.id);
  const selectedIds = new Set(db.prepare('SELECT media_id FROM selections WHERE gallery_id = ?').all(g.id).map((r) => r.media_id));
  const coverId = media.find((m) => !m.is_video)?.id;
  res.set('X-Robots-Tag', 'noindex').send(v.clientPage({ g, owner, media, selectedIds, coverId }));
});

app.post('/s/:token/toggle/:mid', (req, res) => {
  const g = galleryByToken(req.params.token);
  if (!g) return res.status(404).json({ error: 'Link not valid' });
  if (g.submitted_at) return res.status(409).json({ error: 'Selection already submitted' });
  const m = db.prepare('SELECT id FROM media WHERE id = ? AND gallery_id = ?').get(req.params.mid, g.id);
  if (!m) return res.status(404).json({ error: 'Photo not found' });
  const has = db.prepare('SELECT 1 FROM selections WHERE gallery_id = ? AND media_id = ?').get(g.id, m.id);
  if (has) db.prepare('DELETE FROM selections WHERE gallery_id = ? AND media_id = ?').run(g.id, m.id);
  else db.prepare('INSERT INTO selections(gallery_id, media_id) VALUES(?, ?)').run(g.id, m.id);
  const count = db.prepare('SELECT COUNT(*) AS c FROM selections WHERE gallery_id = ?').get(g.id).c;
  res.json({ selected: !has, count });
});

app.post('/s/:token/submit', (req, res) => {
  const g = galleryByToken(req.params.token);
  if (!g) return res.status(404).send(v.message('Link not valid', 'This selection link is not valid any more.'));
  const name = String(req.body.name || '').trim().slice(0, 80);
  const note = String(req.body.note || '').trim().slice(0, 500);
  if (!g.submitted_at) {
    db.prepare("UPDATE galleries SET client_name = ?, client_note = ?, submitted_at = datetime('now') WHERE id = ?").run(name || null, note || null, g.id);
  }
  res.redirect(`/s/${encodeURIComponent(g.share_token)}`);
});

// ---------- SmugMug connection (admin, once) ----------
app.get('/admin/smugmug/connect', auth, adminOnly, wrap(async (req, res) => {
  if (!sm.hasApiKey()) return back(res, '/settings', 'e', 'Add SMUGMUG_API_KEY and SMUGMUG_API_SECRET to .env first.');
  const { token, secret } = await sm.getRequestToken(CALLBACK_URL);
  req.session.rt = token;
  req.session.rts = secret;
  res.redirect(sm.authorizeUrl(token));
}));

app.get('/admin/smugmug/callback', auth, adminOnly, wrap(async (req, res) => {
  const { rt, rts } = req.session;
  if (!rt || req.query.oauth_token !== rt || !req.query.oauth_verifier) return back(res, '/settings', 'e', 'SmugMug connection was cancelled or expired. Please try again.');
  req.session.rt = req.session.rts = null;
  await sm.finishConnect(rt, rts, String(req.query.oauth_verifier));
  back(res, '/settings', 'ok', `SmugMug connected as ${sm.accountName()}.`);
}));

app.post('/admin/smugmug/disconnect', auth, adminOnly, (req, res) => {
  sm.disconnect();
  back(res, '/settings', 'ok', 'SmugMug disconnected.');
});

// ---------- errors ----------
app.use((req, res) => res.status(404).send(v.message('Page not found', 'This page does not exist.', req.user)));
app.use((err, req, res, _next) => {
  const tooBig = err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE';
  const msg = tooBig ? `File is too big (max ${MAX_MB} MB).` : err.message || 'Something went wrong.';
  if (!tooBig) console.error(err);
  const status = tooBig ? 413 : 500;
  if (req.path.includes('/upload') || req.path.startsWith('/s/') && req.method === 'POST') return res.status(status).json({ error: msg });
  res.status(status).send(v.message('Something went wrong', msg, req.user));
});

app.listen(PORT, () => {
  console.log(`${v.SITE} running at ${BASE_URL}`);
  if (!ADMIN_EMAIL) console.log('Tip: set ADMIN_EMAIL in .env so that account can connect SmugMug.');
  if (!sm.hasApiKey()) console.log('Tip: SMUGMUG_API_KEY / SMUGMUG_API_SECRET not set yet.');
});

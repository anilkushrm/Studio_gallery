// Stand-in for SmugMug for trying the Android app on this computer: makes albums, takes uploads, gives sizes back.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
const [, , DIR, IMG] = process.argv, P = 4200, B = `http://127.0.0.1:${P}`; fs.mkdirSync(DIR, { recursive: true });
const file = (k) => { const a = path.join(DIR, k), b = path.join(IMG, k + '.webp'); return fs.existsSync(a) ? a : fs.existsSync(b) ? b : null; };
const type = (k) => { try { return fs.readFileSync(path.join(DIR, k + '.type'), 'utf8'); } catch { return 'image/webp'; } };
http.createServer((q, s) => {
  const u = new URL(q.url, B), p = u.pathname, json = (o, c = 200) => { s.writeHead(c, { 'Content-Type': 'application/json' }); s.end(JSON.stringify(o)); };
  let m;
  if (q.method === 'POST' && p === '/upload') {
    const k = 'u' + crypto.randomBytes(6).toString('hex'), w = fs.createWriteStream(path.join(DIR, k)); fs.writeFileSync(path.join(DIR, k + '.type'), q.headers['content-type'] || '');
    q.pipe(w); w.on('finish', () => { console.log('UP', q.headers['x-smug-filename'], fs.statSync(path.join(DIR, k)).size, crypto.createHash('md5').update(fs.readFileSync(path.join(DIR, k))).digest('hex')); json({ stat: 'ok', Image: { ImageUri: `/api/v2/image/${k}`, AlbumImageUri: `/api/v2/album/A/image/${k}` } }); }); return;
  }
  if (q.method === 'POST' && p.endsWith('!albums')) { q.resume(); return json({ Response: { Album: { AlbumKey: 'A' + Date.now(), Uri: '/api/v2/album/A' + Date.now() } } }, 201); }
  if (q.method === 'DELETE') return json({ ok: 1 });
  if ((m = p.match(/^\/api\/v2\/image\/(\w+)(!\w+)?$/))) {
    const f = `${B}/f/${m[1]}`;
    if (!m[2]) return json({ Response: { Image: { ImageKey: m[1], ArchivedUri: f, ThumbnailUrl: f } } });
    if (m[2] === '!sizes') return json({ Response: { ImageSizes: { MediumImageUrl: f, X2LargeImageUrl: f } } });
    if (m[2] === '!largestimage') return json({ Response: { LargestImage: { Url: f } } });
    if (m[2] === '!largestvideo') return json({ Response: { LargestVideo: { Url: f } } });
  }
  if ((m = p.match(/^\/f\/(\w+)$/)) && file(m[1])) {
    const n = file(m[1]), size = fs.statSync(n).size, r = /bytes=(\d+)-(\d*)/.exec(q.headers.range || ''), a = r ? +r[1] : 0, z = r && r[2] ? +r[2] : size - 1;
    s.writeHead(r ? 206 : 200, { 'Content-Type': type(m[1]), 'Content-Length': z - a + 1, 'Accept-Ranges': 'bytes', ...(r ? { 'Content-Range': `bytes ${a}-${z}/${size}` } : {}) });
    return fs.createReadStream(n, { start: a, end: z }).pipe(s);
  }
  if (p.startsWith('/api/v2/folder/')) return json({ Response: {} });
  json({ Message: 'Not found' }, 404);
}).listen(P, '127.0.0.1');

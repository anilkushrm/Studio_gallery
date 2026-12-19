// Stand-in for SmugMug used only by the tests (never on the live site).
import http from 'node:http'; import crypto from 'node:crypto';
const P = 4200, B = `http://127.0.0.1:${P}`;
export const bytes = (key, n) => { const out = Buffer.alloc(n); let h = crypto.createHash('sha256').update(key).digest(); for (let i = 0; i < n; i += 32) { h.copy(out, i, 0, Math.min(32, n - i)); h = crypto.createHash('sha256').update(h).digest(); } return out; };
export const SIZES = { p1: 300000, p2: 1234567, p3: 50, v1: 2500000, v2: 800000 };
export function start() {
  return http.createServer((req, res) => {
    const u = new URL(req.url, B); const m = u.pathname.match(/^\/api\/v2\/image\/([a-z0-9]+)(!\w+)?$/);
    const json = (o, c = 200) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (m) {
      const [, key, sub] = m; const isV = key.startsWith('v');
      if (!sub) return json({ Response: { Image: { ImageKey: key, IsVideo: isV, ArchivedUri: `${B}/arch/${key}`, ThumbnailUrl: `${B}/th/${key}` } } });
      if (sub === '!largestvideo') return isV && key !== 'v9' ? json({ Response: { LargestVideo: { Url: `${B}/vid/${key}` } } }) : json({ Message: 'Not found' }, 404);
      if (sub === '!largestimage') return json({ Response: { LargestImage: { Url: `${B}/img/${key}` } } });
      return json({}, 404);
    }
    const f = u.pathname.match(/^\/(arch|vid|img|th)\/([a-z0-9]+)$/);
    if (f) {
      const [, kind, key] = f; const isV = key.startsWith('v');
      if (kind === 'arch') {
        if (!/oauth_signature/.test(req.headers.authorization || '')) { res.writeHead(401); return res.end('no'); }
        // SmugMug quirk: the "original" of a video is only a still JPG frame
        if (isV) { res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Content-Length': 9 }); return res.end('JPGFRAME!'); }
        if (key === 'p3') { res.writeHead(404); return res.end(); }   // original missing -> largest size is used
        const b = bytes(key, SIZES[key]); res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Content-Length': b.length }); return res.end(b);
      }
      if (kind === 'vid') { const b = bytes(key, SIZES[key]); res.writeHead(200, { 'Content-Type': 'video/mp4', 'Content-Length': b.length }); return res.end(b); }
      if (kind === 'img') { const b = bytes('L' + key, SIZES[key]); res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Content-Length': b.length }); return res.end(b); }
      res.writeHead(200, { 'Content-Type': 'image/jpeg' }); return res.end('thumb');
    }
    res.writeHead(404); res.end();
  }).listen(P, '127.0.0.1');
}

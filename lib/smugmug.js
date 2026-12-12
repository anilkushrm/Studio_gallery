// SmugMug API v2 helper: OAuth 1.0a (HMAC-SHA1), albums, upload, image info.
// Docs: https://api.smugmug.com/api/v2/doc
import crypto from 'node:crypto';
import fs from 'node:fs';
import https from 'node:https';
import http from 'node:http';
import { getSetting, setSetting } from './db.js';

// Base URLs can be overridden only for local testing with a mock server.
const API = process.env.SMUGMUG_API_BASE || 'https://api.smugmug.com';
const OAUTH = `${API}/services/oauth/1.0a`;
const UPLOAD_URL = process.env.SMUGMUG_UPLOAD_URL || 'https://upload.smugmug.com/';

const KEY = process.env.SMUGMUG_API_KEY || '';
const SECRET = process.env.SMUGMUG_API_SECRET || '';

export const hasApiKey = () => Boolean(KEY && SECRET);
export const isConnected = () => Boolean(getSetting('smug_token') && getSetting('smug_root_node'));
export const accountName = () => getSetting('smug_nick');

const tok = () => ({ token: getSetting('smug_token'), tokenSecret: getSetting('smug_secret') });

// RFC 3986 percent-encoding, as OAuth 1.0a requires
const enc = (s) =>
  encodeURIComponent(String(s)).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());

function oauthHeader(method, url, { token = '', tokenSecret = '', extra = {} } = {}) {
  const u = new URL(url);
  const oauth = {
    oauth_consumer_key: KEY,
    oauth_nonce: crypto.randomBytes(16).toString('hex'),
    oauth_signature_method: 'HMAC-SHA1',
    oauth_timestamp: String(Math.floor(Date.now() / 1000)),
    oauth_version: '1.0',
    ...extra,
  };
  if (token) oauth.oauth_token = token;

  const pairs = [...Object.entries(oauth), ...u.searchParams.entries()]
    .map(([k, v]) => [enc(k), enc(v)])
    .sort((a, b) => (a[0] === b[0] ? (a[1] < b[1] ? -1 : 1) : a[0] < b[0] ? -1 : 1));
  const baseString = [
    method.toUpperCase(),
    enc(`${u.protocol}//${u.host}${u.pathname}`),
    enc(pairs.map(([k, v]) => `${k}=${v}`).join('&')),
  ].join('&');
  oauth.oauth_signature = crypto
    .createHmac('sha1', `${enc(SECRET)}&${enc(tokenSecret)}`)
    .update(baseString)
    .digest('base64');

  return 'OAuth ' + Object.entries(oauth).map(([k, v]) => `${enc(k)}="${enc(v)}"`).join(', ');
}

// ---------- Connecting the SmugMug account (done once by the admin) ----------

export async function getRequestToken(callbackUrl) {
  const url = `${OAUTH}/getRequestToken`;
  const r = await fetch(url, { headers: { Authorization: oauthHeader('GET', url, { extra: { oauth_callback: callbackUrl } }) } });
  const body = await r.text();
  if (!r.ok) throw new Error(`SmugMug request token failed (${r.status}): ${body.slice(0, 200)}`);
  const p = new URLSearchParams(body);
  return { token: p.get('oauth_token'), secret: p.get('oauth_token_secret') };
}

export const authorizeUrl = (requestToken) =>
  `${OAUTH}/authorize?oauth_token=${enc(requestToken)}&Access=Full&Permissions=Modify`;

export async function finishConnect(requestToken, requestSecret, verifier) {
  const url = `${OAUTH}/getAccessToken`;
  const r = await fetch(url, {
    headers: {
      Authorization: oauthHeader('GET', url, { token: requestToken, tokenSecret: requestSecret, extra: { oauth_verifier: verifier } }),
    },
  });
  const body = await r.text();
  if (!r.ok) throw new Error(`SmugMug access token failed (${r.status}): ${body.slice(0, 200)}`);
  const p = new URLSearchParams(body);
  setSetting('smug_token', p.get('oauth_token'));
  setSetting('smug_secret', p.get('oauth_token_secret'));

  const me = (await api('GET', '/api/v2!authuser')).User;
  setSetting('smug_nick', me.NickName);
  setSetting('smug_root_node', me.Uris?.Node?.Uri);
  if (!me.Uris?.Node?.Uri) throw new Error('Connected, but could not find the root folder of this SmugMug account.');
}

export function disconnect() {
  for (const k of ['smug_token', 'smug_secret', 'smug_nick', 'smug_root_node']) setSetting(k, null);
}

// ---------- Generic API call ----------

export async function api(method, path, body) {
  if (!isConnected() && !path.includes('!authuser')) throw new Error('SmugMug is not connected yet. Admin must connect it first.');
  const url = path.startsWith('http') ? path : API + path;
  const headers = { Authorization: oauthHeader(method, url, tok()), Accept: 'application/json' };
  if (body) headers['Content-Type'] = 'application/json';
  const r = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  let json;
  try { json = JSON.parse(text); } catch { json = null; }
  if (!r.ok) throw new Error(`SmugMug ${method} ${path} failed (${r.status}): ${json?.Message || text.slice(0, 200)}`);
  return json?.Response ?? {};
}

const urlName = (prefix) => `${prefix}${crypto.randomBytes(5).toString('hex').toUpperCase()}`;

// One SmugMug folder per website user, one album per gallery inside it.
export async function createUserFolder(user) {
  const res = await api('POST', `${getSetting('smug_root_node')}!children`, {
    Type: 'Folder',
    Name: `${user.name} (site user ${user.id})`.slice(0, 60),
    UrlName: urlName('U'),
    Privacy: 'Unlisted',
  });
  return res.Node.Uri;
}

export async function createAlbum(folderNodeUri, title) {
  const res = await api('POST', `${folderNodeUri}!children`, {
    Type: 'Album',
    Name: title.slice(0, 60),
    UrlName: urlName('G'),
    Privacy: 'Unlisted',
  });
  let node = res.Node;
  if (!node.Uris?.Album?.Uri) node = (await api('GET', node.Uri)).Node;
  return { nodeUri: node.Uri, albumUri: node.Uris.Album.Uri };
}

export const deleteNode = (nodeUri) => api('DELETE', nodeUri);

// ---------- Upload (https://api.smugmug.com/api/v2/doc/reference/upload.html) ----------

function md5Base64(filePath) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash('md5');
    fs.createReadStream(filePath).on('data', (d) => h.update(d)).on('end', () => resolve(h.digest('base64'))).on('error', reject);
  });
}

export async function uploadFile(filePath, { albumUri, fileName, mime }) {
  const size = fs.statSync(filePath).size;
  const md5 = await md5Base64(filePath);
  const safeName = fileName.replace(/[^\x20-\x7E]/g, '_'); // HTTP headers must be ASCII
  const headers = {
    Authorization: oauthHeader('POST', UPLOAD_URL, tok()),
    'Content-Length': size,
    'Content-MD5': md5,
    'Content-Type': mime || 'application/octet-stream',
    'X-Smug-AlbumUri': albumUri,
    'X-Smug-FileName': safeName,
    'X-Smug-ResponseType': 'JSON',
    'X-Smug-Version': 'v2',
  };
  return new Promise((resolve, reject) => {
    const req = (UPLOAD_URL.startsWith('http:') ? http : https).request(UPLOAD_URL, { method: 'POST', headers }, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => {
        let j = null;
        try { j = JSON.parse(data); } catch {}
        if (j?.stat === 'ok' && j.Image) resolve(j.Image);
        else reject(new Error(`Upload to SmugMug failed (${res.statusCode}): ${j?.message || data.slice(0, 200)}`));
      });
    });
    req.on('error', reject);
    fs.createReadStream(filePath).on('error', reject).pipe(req);
  });
}

// ---------- Image info / view / download ----------

export const getImage = async (imageUri) => (await api('GET', imageUri)).Image;

export async function largestImageUrl(imageUri) {
  return (await api('GET', `${imageUri}!largestimage`)).LargestImage?.Url;
}

export async function largestVideoUrl(imageUri) {
  return (await api('GET', `${imageUri}!largestvideo`)).LargestVideo?.Url;
}

// Returns a fetch Response streaming the original file (falls back to largest size).
export async function openOriginal(imageUri) {
  const img = await getImage(imageUri);
  if (img.ArchivedUri) {
    const r = await fetch(img.ArchivedUri, { headers: { Authorization: oauthHeader('GET', img.ArchivedUri, tok()) } });
    if (r.ok) return r;
  }
  const url = img.IsVideo ? await largestVideoUrl(imageUri) : await largestImageUrl(imageUri);
  if (!url) throw new Error('This file is not ready on SmugMug yet (videos take a few minutes to process).');
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Download from SmugMug failed (${r.status})`);
  return r;
}

export const deleteAlbumImage = (albumImageUri) => api('DELETE', albumImageUri);

// Shared helpers for all pages
const SG = {
  csrf: '',
  async api(route, data, opts = {}) {
    const isGet = data === undefined || opts.method === 'GET';
    let url = 'api.php?r=' + route;
    const init = { method: isGet ? 'GET' : 'POST', headers: {}, credentials: 'same-origin' };
    if (isGet && data) url += '&' + new URLSearchParams(data);
    if (!isGet) {
      init.headers['X-CSRF'] = SG.csrf;
      if (data instanceof FormData) init.body = data;
      else { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(data || {}); }
    }
    let res, j;
    try { res = await fetch(url, init); j = await res.json(); }
    catch { throw Object.assign(new Error('Network problem. Please check your internet.'), { code: 'NET' }); }
    if (!j.ok) throw Object.assign(new Error(j.error || 'Something went wrong'), { code: j.code, status: res.status });
    return j;
  },
  esc: (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]),
  n: (x) => Number(x || 0).toLocaleString('en-IN'),
  rupees: (paise) => '₹' + (Number(paise || 0) / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 }),
  date: (ts) => ts ? new Date(ts * 1000).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—',
  dateTime: (ts) => ts ? new Date(ts * 1000).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—',
  bytes(b) { b = Number(b || 0); const u = ['B', 'KB', 'MB', 'GB', 'TB']; let i = 0; while (b >= 1024 && i < 4) { b /= 1024; i++; } return (i ? b.toFixed(1) : b) + ' ' + u[i]; },
  toast(msg, err = false) {
    const t = document.createElement('div'); t.className = 'toast' + (err ? ' err' : ''); t.textContent = msg;
    document.body.appendChild(t); setTimeout(() => t.remove(), err ? 5000 : 2600);
  },
  modal(html, onReady) {
    const d = document.createElement('dialog'); d.innerHTML = html; document.body.appendChild(d);
    d.addEventListener('close', () => d.remove());
    d.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => d.close()));
    d.showModal(); if (onReady) onReady(d); return d;
  },
  formData: (form) => Object.fromEntries(new FormData(form).entries()),
  async busy(btn, fn) {
    const old = btn.innerHTML; btn.disabled = true; btn.innerHTML = 'Please wait…';
    try { return await fn(); } finally { btn.disabled = false; btn.innerHTML = old; }
  },
  waLink(num, text) { const d = String(num || '').replace(/\D/g, ''); return d ? `https://wa.me/${d.length === 10 ? '91' + d : d}?text=${encodeURIComponent(text || '')}` : ''; },
  copy: async (text) => { try { await navigator.clipboard.writeText(text); } catch { const i = document.createElement('textarea'); i.value = text; document.body.appendChild(i); i.select(); document.execCommand('copy'); i.remove(); } SG.toast('Copied ✓'); },
};

// Full-screen photo viewer used by the gallery and client pages
SG.lightbox = function (items, start, opts = {}) {
  let i = start;
  const lb = document.createElement('div'); lb.className = 'lb'; document.body.appendChild(lb);
  const close = () => { lb.remove(); document.removeEventListener('keydown', key); };
  function draw() {
    const it = items[i];
    const media = it.is_video ? `<video src="${it.view}" controls autoplay playsinline></video>` : `<img src="${it.view}" alt="">`;
    lb.innerHTML = `<div class="lb-top"><span>${i + 1} / ${items.length}</span><span class="sp"></span>
      ${opts.select ? `<button class="lb-btn ${it.selected ? 'on' : ''}" data-a="sel">♥ ${it.selected ? 'Selected' : 'Select'}</button>` : ''}
      ${it.download ? `<a class="lb-btn" href="${it.download}">⬇ Download</a>` : ''}
      <button class="lb-btn" data-a="x">✕ Close</button></div>
      ${media}
      ${items.length > 1 ? '<button class="nav-l" data-a="p">‹</button><button class="nav-r" data-a="n">›</button>' : ''}`;
  }
  lb.addEventListener('click', async (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'x' || e.target === lb) close();
    else if (a === 'p') { i = (i - 1 + items.length) % items.length; draw(); }
    else if (a === 'n') { i = (i + 1) % items.length; draw(); }
    else if (a === 'sel' && opts.select) { await opts.select(items[i]); draw(); }
  });
  const key = (e) => { if (e.key === 'Escape') close(); if (e.key === 'ArrowLeft') lb.querySelector('[data-a=p]')?.click(); if (e.key === 'ArrowRight') lb.querySelector('[data-a=n]')?.click(); };
  document.addEventListener('keydown', key);
  draw();
};

// Download many files.
// Chrome/Edge on a computer: straight into a new folder the user picks (e.g. "Wedding - Selected"), sub-folders kept.
// Phones and other browsers: as ZIP files (big downloads are split into parts), very large videos one by one.
SG.downloadMany = async function (items, folderName) {
  items = items.filter((it) => it.download);
  if (!items.length) return SG.toast('Nothing to download', true);
  if (items.length === 1) { const a = document.createElement('a'); a.href = items[0].download; a.download = ''; document.body.appendChild(a); a.click(); a.remove(); return SG.toast('Download started'); }
  const safe = (s) => String(s).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim() || 'file';
  // all from one folder: no extra sub-folder inside the download
  const flat = items.every((it) => (it.folder || '') === (items[0].folder || ''));
  if (flat) items = items.map((it) => ({ ...it, folder: '' }));
  if (window.showDirectoryPicker && !/Android|iPhone|iPad/i.test(navigator.userAgent)) {
    let root;
    try { root = await window.showDirectoryPicker({ mode: 'readwrite', id: 'sg-downloads' }); } catch { return; }
    const box = SG.modal(`<h3>Downloading</h3><p class="sub" id="dlm">Preparing…</p><div class="bar" style="margin-top:14px"><i id="dlb"></i></div>
      <p class="hint" id="dlf" style="margin-top:10px"></p><div class="row-end"><button class="btn" data-close>Hide</button></div>`);
    const msg = box.querySelector('#dlm'), bar = box.querySelector('#dlb'), fl = box.querySelector('#dlf');
    let done = 0; const failed = [];
    const show = () => { msg.textContent = `${done} of ${items.length} downloaded${failed.length ? ` · ${failed.length} failed` : ''}`; bar.style.width = Math.round(((done + failed.length) / items.length) * 100) + '%'; };
    const dir = await root.getDirectoryHandle(safe(folderName), { create: true });
    const dirs = new Map([['', dir]]), used = new Set();
    const subDir = async (folder) => {
      if (!dirs.has(folder)) { let d = dir; for (const part of folder.split(' / ')) d = await d.getDirectoryHandle(safe(part), { create: true }); dirs.set(folder, d); }
      return dirs.get(folder);
    };
    const saveOne = async (it) => {
      const r = await fetch(it.download, { credentials: 'same-origin' });
      if (!r.ok) throw new Error();
      // a video that comes back as MP4 keeps an .mp4 name
      let base = safe(it.file_name);
      if (it.is_video && /video\/mp4/i.test(r.headers.get('content-type') || '') && !/\.(mp4|m4v)$/i.test(base)) base = base.replace(/\.[^.]{1,5}$/, '') + '.mp4';
      const folder = it.folder || '';
      let name = base, k = 1;
      while (used.has((folder + '/' + name).toLowerCase())) name = base.replace(/(\.[^.]*)?$/, ` (${k++})$1`);
      used.add((folder + '/' + name).toLowerCase());
      const d = await subDir(folder);
      try { const w = await (await d.getFileHandle(name, { create: true })).createWritable(); await r.body.pipeTo(w); }
      catch (e) { try { await d.removeEntry(name); } catch {} throw e; }
    };
    for (const it of items) {
      fl.textContent = it.file_name;
      try { await saveOne(it); done++; }
      catch { try { await saveOne(it); done++; } catch { failed.push(it.file_name); } }   // one retry
      show();
    }
    msg.textContent = `Done ✓ ${done} files saved in folder “${safe(folderName)}”${failed.length ? ` · ${failed.length} failed` : ''}`;
    fl.textContent = failed.length ? 'Not downloaded (try again): ' + failed.slice(0, 8).join(', ') + (failed.length > 8 ? '…' : '') : '';
    bar.style.width = '100%';
    return;
  }
  // ---- ZIP parts
  const token = new URL(items[0].download, location.href).searchParams.get('t');
  const PART = 1200 * 1048576, MAXN = 300, guess = (it) => Number(it.size) || (it.is_video ? 150 * 1048576 : 8 * 1048576);
  const singles = items.filter((it) => guess(it) > PART), rest = items.filter((it) => guess(it) <= PART);
  const parts = []; let cur = [], curSize = 0;
  for (const it of rest) {
    if (cur.length && (curSize + guess(it) > PART || cur.length >= MAXN)) { parts.push({ items: cur, size: curSize }); cur = []; curSize = 0; }
    cur.push(it); curSize += guess(it);
  }
  if (cur.length) parts.push({ items: cur, size: curSize });
  const zipUrl = (p, i) => 'api.php?r=zip&ids=' + p.items.map((it) => it.id).join(',') + (token ? '&t=' + encodeURIComponent(token) : '')
    + (flat ? '&flat=1' : '') + '&name=' + encodeURIComponent(safe(folderName) + (parts.length > 1 ? ` - part ${i + 1} of ${parts.length}` : ''));
  const rows = parts.map((p, i) => `<a class="btn gold dlpart" href="${SG.esc(zipUrl(p, i))}" download>⬇ ${parts.length > 1 ? `Part ${i + 1} of ${parts.length}` : 'Download ZIP'} · ${p.items.length} files · about ${SG.bytes(p.size)}</a>`)
    .concat(singles.map((it) => `<a class="btn dlpart" href="${SG.esc(it.download)}" download>⬇ ${SG.esc(it.file_name)} · ${SG.bytes(guess(it))}</a>`));
  SG.modal(`<h3>Download ${items.length} files</h3>
    <p class="sub">${rows.length > 1 ? 'This is a big download, so it is split into parts. Tap each button one by one and wait for it to finish.' : 'Your files come as one ZIP file. Open it after the download to see all photos and videos.'}</p>
    <div class="dlparts">${rows.join('')}</div>
    <p class="hint" style="margin-top:10px">Keep this page open while downloading. If nothing downloads (for example inside WhatsApp), open this link in Chrome or Safari. On a computer, Chrome or Edge saves the files straight into a folder.</p>
    <div class="row-end"><button class="btn" data-close>Close</button></div>`, (d) => {
    d.querySelectorAll('.dlpart').forEach((a) => a.addEventListener('click', () => { a.classList.add('done'); if (!a.textContent.startsWith('✓')) a.textContent = '✓ ' + a.textContent.replace('⬇ ', ''); }));
  });
};

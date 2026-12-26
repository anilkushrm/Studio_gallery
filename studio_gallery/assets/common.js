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
    if (!j.ok) throw Object.assign(new Error(SG.app && j.code === 'PLAN' ? 'Your account is not active right now. Please contact support.' : j.error || 'Something went wrong'), { code: j.code, status: res.status });
    if (route === 'dashboard') SG.native('seen', JSON.stringify(j));
    return j;
  },
  esc: (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]),
  n: (x) => Number(x || 0).toLocaleString('en-IN'),
  rupees: (paise) => '₹' + (Number(paise || 0) / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 }),
  date: (ts) => ts ? new Date(ts * 1000).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—',
  dateTime: (ts) => ts ? new Date(ts * 1000).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—',
  bytes(b) { b = Number(b || 0); const u = ['B', 'KB', 'MB', 'GB', 'TB']; let i = 0; while (b >= 1024 && i < 4) { b /= 1024; i++; } return (i ? b.toFixed(1) : b) + ' ' + u[i]; },
  toast(msg, err = false) {
    document.querySelector('.toast')?.remove();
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
  waLink(num, text) { const d = String(num || '').replace(/\D/g, '').replace(/^0+/, ''); return d ? `https://wa.me/${d.length === 10 ? '91' + d : d}?text=${encodeURIComponent(text || '')}` : ''; },
  copy: async (text) => { try { await navigator.clipboard.writeText(text); } catch { const i = document.createElement('textarea'); i.value = text; document.body.appendChild(i); i.select(); document.execCommand('copy'); i.remove(); } SG.toast('Copied'); },
};

// Inside the Android app (it loads this website): bottom tabs instead of the menu, and nothing about plans or payments, as Google Play asks
SG.app = / StudioGalleryApp\//.test(navigator.userAgent);
SG.native = (f, ...a) => { try { return window.StudioApp?.[f]?.(...a); } catch { return undefined; } };
if (SG.app) { document.documentElement.classList.add('inapp'); document.head.insertAdjacentHTML('beforeend', `<link rel="stylesheet" href="assets/inapp.css${document.currentScript.src.replace(/^[^?]*/, '')}">`); }

// Line icons, one style everywhere
SG.icon = (() => {
  const P = {
    down: '<path d="M12 4v11m-4.500-4 4.500 4.500 4.500-4.500M5 20h14"/>', up: '<path d="M12 16V5m-4.500 4L12 4.500 16.500 9M5 20h14"/>', play: '<path d="M8 5.500v13l10.500-6.500z"/>', plus: '<path d="M12 5v14M5 12h14"/>',
    more: '<circle cx="5.500" cy="12" r="1.300"/><circle cx="12" cy="12" r="1.300"/><circle cx="18.500" cy="12" r="1.300"/>', check: '<path d="m5 12.500 4.500 4.500L19 7.500"/>', close: '<path d="m6 6 12 12M18 6 6 18"/>', back: '<path d="m14.500 5-7 7 7 7"/>', next: '<path d="m9.500 5 7 7-7 7"/>',
    folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2.500h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>', heart: '<path d="M12 19.500S4 14.800 4 9.300A4.300 4.300 0 0 1 12 7a4.300 4.300 0 0 1 8 2.300c0 5.500-8 10.200-8 10.200z"/>',
    copy: '<rect x="8.500" y="8.500" width="11" height="11" rx="2"/><path d="M15.500 8.500V6.500a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/>', qr: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M14 14h2.500v2.500M20 14v6h-6v-1.500"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.700 0l3-3A4 4 0 0 0 13 5.300l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3A4 4 0 0 0 11 18.700l1-1"/>', edit: '<path d="M5 19l1-4L16.500 4.500l3 3L9 18z"/>', trash: '<path d="M5 7h14M10 4h4M7 7l1 13h8l1-13M10.500 11v5M13.500 11v5"/>',
    image: '<rect x="3.500" y="5" width="17" height="14" rx="2"/><circle cx="8.500" cy="10" r="1.500"/><path d="m4.500 17 5-4 3 2.500 3.500-3.500 4 4"/>', list: '<path d="M9 6.500h11M9 12h11M9 17.500h11M4.500 6.500h.01M4.500 12h.01M4.500 17.500h.01"/>', tune: '<path d="M4 8h9m5 0h2M4 16h2m5 0h9"/><circle cx="15.500" cy="8" r="2.300"/><circle cx="8.500" cy="16" r="2.300"/>',
    face: '<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M9 10v.5M15 10v.5M9 14.500c1.800 1.600 4.200 1.600 6 0"/>', lock: '<path d="M7 11V8.500a5 5 0 0 1 9.500-2M5.500 11h13v9h-13z"/>', chat: '<path d="M4 20l1.200-4.200A8 8 0 1 1 8.300 19z"/>', phone: '<path d="M6 4h3l1.500 4-2 1.500a11 11 0 0 0 6 6l1.500-2 4 1.500v3a2 2 0 0 1-2 2A16 16 0 0 1 4 6a2 2 0 0 1 2-2z"/>',
    out: '<path d="M14 8V5H5v14h9v-3M10 12h10m-3.500-3.500L20 12l-3.500 3.500"/>',
    camera: '<path d="M4 8h3.500L9 5.500h6L16.500 8H20v11H4z"/><circle cx="12" cy="13" r="3.300"/>',
  };
  return (k) => `<svg class="ic ic-${k}" viewBox="0 0 24 24" aria-hidden="true">${P[k]}</svg>`;
})();
// Small menu under a button. items: [icon, label, function or link, 'red' for danger]
SG.menu = function (btn, items) {
  const again = document.querySelector('.menu')?.owner === btn;
  document.querySelector('.menu')?.shut();
  if (again) return;
  const m = document.createElement('div'); m.className = 'menu'; m.setAttribute('role', 'menu'); m.owner = btn;
  m.innerHTML = items.map(([ic, label, to, cls], i) => (typeof to === 'string' ? `<a role="menuitem" class="${cls || ''}" href="${SG.esc(to)}">${SG.icon(ic)}${label}</a>` : `<button type="button" role="menuitem" class="${cls || ''}" data-i="${i}">${SG.icon(ic)}${label}</button>`)).join('');
  document.body.appendChild(m);
  const b = btn.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight;
  m.style.left = Math.max(10, Math.min(b.right - w, innerWidth - w - 10)) + 'px';
  m.style.top = (b.bottom + 8 + h > innerHeight - 10 ? Math.max(10, b.top - 8 - h) : b.bottom + 8) + 'px';
  const out = (e) => { if (!m.contains(e.target) && !btn.contains(e.target)) m.shut(); };
  const key = (e) => {
    const all = [...m.children], i = all.indexOf(document.activeElement);
    if (e.key === 'Escape') { m.shut(); btn.focus(); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); all[(i + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length].focus(); }
  };
  const shut = () => m.shut();
  m.shut = () => { m.remove(); btn.setAttribute('aria-expanded', false); document.removeEventListener('pointerdown', out, true); document.removeEventListener('keydown', key); removeEventListener('scroll', shut); removeEventListener('hashchange', shut); };
  m.addEventListener('click', (e) => { const x = e.target.closest('[role=menuitem]'); if (!x) return; m.shut(); if (x.dataset.i) items[x.dataset.i][2](); });
  document.addEventListener('pointerdown', out, true); document.addEventListener('keydown', key); addEventListener('scroll', shut, { passive: true }); addEventListener('hashchange', shut);
  btn.setAttribute('aria-expanded', true); m.firstElementChild.focus({ preventScroll: true });
};
// Dark band with the page title, as on the public website. photos: up to three pictures beside it
SG.band = ({ crumb = '', title, sub = '', actions = '', photos = [], cls = '' }) => `<section class="band ${cls}"><div class="band-in"><div class="band-t">${crumb}<h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}${actions ? `<div class="btnrow">${actions}</div>` : ''}</div>
  ${photos.length === 3 ? `<div class="pile" aria-hidden="true">${photos.map((u) => `<img src="${SG.esc(u)}" alt="">`).join('')}</div>` : ''}</div></section>`;
// The header is light on the page and see-through on the dark band
(() => {
  const tone = () => { const h = document.querySelector('.nav'); if (h) { const b = document.querySelector('.band'); h.classList.toggle('ondark', !!b && b.getBoundingClientRect().bottom > 50); } };
  addEventListener('scroll', tone, { passive: true });
  const app = document.getElementById('app'); if (app) new MutationObserver(tone).observe(app, { childList: true });
})();
// Header and footer of the studio account and the admin panel (same look as the public website)
// A big photo made small enough to open fast on a client's phone (the original is sent if the browser cannot read it)
SG.shrink = async function (file, max, keepUnder = 900000) {
  try {
    const b = await createImageBitmap(file), k = Math.min(1, max / Math.max(b.width, b.height));
    if (k === 1 && file.size < keepUnder) return file;
    const c = document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height);
    const out = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.88));
    return out ? new File([out], 'poster.jpg', { type: 'image/jpeg' }) : file;
  } catch { return file; }
};
// Two letters for a studio without a logo
SG.initials = (name) => name.trim().split(/\s+/).slice(0, 2).map((w) => [...w][0] || '').join('').toUpperCase() || '?';
SG.header = function ({ site, home, links, chip = '', user, menu }) {
  const e = SG.esc;
  return `<header class="nav"><div class="nav-bar">
    <a class="logo" href="${home}"><i></i><span>${e(site)}</span></a>
    <button class="burger" type="button" data-burger aria-expanded="false">Menu</button>
    <div class="nav-in"><nav class="links" aria-label="Main">${links.map(([href, label, on, count]) => `<a href="${href}"${on ? ' class="on" aria-current="page"' : ''}>${label}${count ? ` <i class="nbadge">${count}</i>` : ''}</a>`).join('')}</nav>
      <div class="nav-r">${chip}<div class="acct"><button type="button" class="acct-btn" data-acct aria-expanded="false" aria-label="Account menu"><span class="avatar">${e((user.name.trim()[0] || '?').toUpperCase())}</span><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5"/></svg></button>
        <div class="acct-menu"><p><b>${e(user.name)}</b><span>${e(user.email)}</span></p>${menu.map(([href, label]) => `<a href="${href}">${label}</a>`).join('')}<button type="button" id="logout">Log out</button></div></div></div></div>
  </div></header>`;
};
SG.footer = function (site, show) {
  const f = document.getElementById('foot'); if (!f) return;
  f.hidden = !show; if (!show) return;
  const e = SG.esc, wa = SG.waLink(site.support_whatsapp, `Hello, I need help with ${site.name}.`);
  f.innerHTML = `<div class="foot-in"><a class="logo light" href="./"><i></i><span>${e(site.name)}</span></a>
    <nav aria-label="Policies"><a href="terms">Terms</a><a href="privacy">Privacy</a><a href="refund">Refunds</a><a href="shipping">Delivery</a><a href="contact">Contact</a></nav>
    <div class="foot-help">${wa ? `<a class="btn sm" target="_blank" rel="noopener" href="${e(wa)}">Help on WhatsApp</a>` : ''}${site.support_email ? `<a href="mailto:${e(site.support_email)}">${e(site.support_email)}</a>` : ''}</div></div>
    <p>© ${new Date().getFullYear()} ${e(site.name)}. Unlimited photo and video storage for studios.</p>`;
};
document.addEventListener('click', (ev) => {
  const bar = document.querySelector('.nav-bar'); if (!bar) return;
  const b = ev.target.closest('[data-burger]'), a = ev.target.closest('[data-acct]');
  const set = (cls, btn, on) => { bar.classList.toggle(cls, on); bar.querySelector(btn).setAttribute('aria-expanded', on); };
  if (b) { const on = !bar.classList.contains('open'); set('open', '[data-burger]', on); b.textContent = on ? 'Close' : 'Menu'; return; }
  const link = ev.target.closest('.nav-in a');
  if (link || !bar.contains(ev.target)) { set('open', '[data-burger]', false); bar.querySelector('[data-burger]').textContent = 'Menu'; }
  set('acct-open', '[data-acct]', !!a && !bar.classList.contains('acct-open'));
});
document.addEventListener('keydown', (ev) => { const bar = document.querySelector('.nav-bar.acct-open'); if (ev.key === 'Escape' && bar) { bar.classList.remove('acct-open'); const b = bar.querySelector('[data-acct]'); b.setAttribute('aria-expanded', false); b.focus(); } });

// Full-screen photo viewer used by the gallery and client pages
SG.lightbox = function (items, start, opts = {}) {
  let i = start;
  const lb = document.createElement('div'); lb.className = 'lb'; document.body.appendChild(lb);
  const close = () => { lb.remove(); document.removeEventListener('keydown', key); };
  function draw() {
    const it = items[i];
    const media = it.is_video ? `<video src="${it.view}" controls autoplay playsinline></video>` : `<img src="${it.view}" alt="">`;
    lb.innerHTML = `<div class="lb-top"><span>${i + 1} / ${items.length}</span><span class="sp"></span>
      ${opts.select ? `<button class="lb-btn ${it.selected ? 'on' : ''}" data-a="sel">${SG.icon('heart')}${it.selected ? 'Selected' : 'Select'}</button>` : ''}
      ${it.download ? `<a class="lb-btn" href="${it.download}">${SG.icon('down')}<span>Download</span></a>` : ''}
      <button class="lb-btn" data-a="x" aria-label="Close">${SG.icon('close')}</button></div>
      ${media}
      ${items.length > 1 ? `<button class="nav-l" data-a="p" aria-label="Previous">${SG.icon('back')}</button><button class="nav-r" data-a="n" aria-label="Next">${SG.icon('next')}</button>` : ''}`;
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

// Full-screen slideshow (photos only). Good on a laptop connected to a TV, or in the TV's own browser.
SG.slideshow = function (items, title) {
  items = items.filter((it) => !it.is_video);
  if (!items.length) return SG.toast('No photos to show', true);
  const s = document.createElement('div'); s.className = 'show'; s.tabIndex = -1;
  s.innerHTML = `<img alt=""><img alt=""><div class="show-bar"><b>${SG.esc(title)}</b><span id="shN"></span><span class="sp"></span>
    <button class="lb-btn" data-a="p" aria-label="Previous photo">‹</button><button class="lb-btn" data-a="play">Pause</button><button class="lb-btn" data-a="n" aria-label="Next photo">›</button><button class="lb-btn" data-a="x">Close</button></div>`;
  document.body.appendChild(s); s.focus();
  const im = s.querySelectorAll('img'), num = s.querySelector('#shN'), play = s.querySelector('[data-a=play]');
  let i = -1, on = 0, timer, playing = true, turn = 0, idle;
  const load = (it) => new Promise((ok) => { const p = new Image(); p.onload = () => ok(p.src); p.onerror = () => { p.onerror = () => ok(''); p.src = it.thumb; }; p.src = it.view; });
  async function go(d) {
    clearTimeout(timer); const my = ++turn;
    i = (i + d + items.length) % items.length; num.textContent = `${i + 1} / ${items.length}`;
    const src = await load(items[i]);
    if (my !== turn || !s.isConnected) return;
    if (src) { on = 1 - on; im[on].src = src; im[on].classList.add('on'); im[1 - on].classList.remove('on'); }
    load(items[(i + 1) % items.length]);
    if (playing) timer = setTimeout(() => go(1), 5000);
  }
  const wake = () => { s.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => s.classList.add('idle'), 3000); };
  const close = () => { turn++; clearTimeout(timer); clearTimeout(idle); document.removeEventListener('keydown', key); document.removeEventListener('fullscreenchange', fs); s.remove(); if (document.fullscreenElement) document.exitFullscreen(); };
  const act = (a) => { if (a === 'x') close(); else if (a === 'n') go(1); else if (a === 'p') go(-1); else if (a === 'play') { playing = !playing; play.textContent = playing ? 'Pause' : 'Play'; clearTimeout(timer); if (playing) timer = setTimeout(() => go(1), 1200); } };
  const key = (e) => { wake(); const a = { Escape: 'x', ArrowRight: 'n', ArrowLeft: 'p', ' ': 'play' }[e.key]; if (a) { e.preventDefault(); act(a); } };
  let was = false; const fs = () => { if (document.fullscreenElement) was = true; else if (was) close(); };
  s.addEventListener('click', (e) => act(e.target.closest('[data-a]')?.dataset.a));
  s.addEventListener('pointermove', wake); s.addEventListener('pointerdown', wake);
  document.addEventListener('keydown', key); document.addEventListener('fullscreenchange', fs);
  s.requestFullscreen?.().catch(() => {});
  wake(); go(1);
};

// QR code of a gallery link, with a ready-to-print PNG
SG.qr = async function (url, title, studio, scan = 'Scan to see the photos', use = 'Print it for the venue or the album cover. Guests scan it and the gallery opens.') {
  if (!window.qrcode) await new Promise((ok, no) => { const t = document.createElement('script'); t.src = 'assets/qr.js'; t.onload = ok; t.onerror = () => no(new Error('Could not load. Please check your internet.')); document.head.appendChild(t); });
  const q = window.qrcode(0, 'M'); q.addData(url); q.make();
  const n = q.getModuleCount(), W = 1000, box = 760, cell = Math.floor(box / n), size = cell * n;
  const c = document.createElement('canvas'); c.width = W; c.height = 1250; const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, 1250); x.textAlign = 'center';
  const text = (t, y, px, w, col) => { x.fillStyle = col; do { x.font = `${w} ${px}px Helvetica, Arial, sans-serif`; px -= 2; } while (x.measureText(t).width > 880 && px > 18); x.fillText(t, W / 2, y); };
  text(title, 130, 66, 700, '#1d1b20'); text(scan, 195, 36, 400, '#5f5a64');
  x.fillStyle = '#1d1b20'; const ox = (W - size) / 2, oy = 250;
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) x.fillRect(ox + k * cell, oy + r * cell, cell, cell);
  text(studio, 1130, 44, 700, '#5a0f2c');
  const png = c.toDataURL('image/png');
  SG.modal(`<h3>QR code</h3><p class="sub">${use}</p><img class="qrimg" src="${png}" alt="QR code for ${SG.esc(title)}">
    <div class="row-end"><button class="btn" data-close>Close</button><a class="btn pri" href="${png}" download="${SG.esc(title.replace(/[\\/:*?"<>|]/g, '_'))} - QR.png">${SG.icon('down')}Download QR</a></div>`);
};

// Download many files.
// Chrome/Edge on a computer: straight into a new folder the user picks (e.g. "Wedding - Selected"), sub-folders kept.
// Phones and other browsers: as ZIP files (big downloads are split into parts), very large videos one by one.
SG.downloadMany = async function (items, folderName) {
  items = items.filter((it) => it.download);
  if (!items.length) return SG.toast('Nothing to download', true);
  if (items.length === 1) { const a = document.createElement('a'); a.href = items[0].download; a.download = ''; document.body.appendChild(a); a.click(); a.remove(); return SG.toast('Download started'); }
  // The Android app saves every file by itself into Downloads / Studio Gallery, no ZIP
  if (SG.app && window.StudioApp?.save) { SG.native('save', JSON.stringify(items.map((it) => ({ url: new URL(it.download, location.href).href, name: it.file_name, folder: it.folder || '' }))), folderName); return SG.toast(`Saving ${SG.n(items.length)} files on your phone: Downloads, Studio Gallery`); }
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
    msg.textContent = `Done. ${done} files saved in folder “${safe(folderName)}”${failed.length ? ` · ${failed.length} failed` : ''}`;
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
  const rows = parts.map((p, i) => `<a class="btn gold dlpart" href="${SG.esc(zipUrl(p, i))}" download>${SG.icon('down')}${parts.length > 1 ? `Part ${i + 1} of ${parts.length}` : 'Download ZIP'} · ${p.items.length} files · about ${SG.bytes(p.size)}</a>`)
    .concat(singles.map((it) => `<a class="btn dlpart" href="${SG.esc(it.download)}" download>${SG.icon('down')}${SG.esc(it.file_name)} · ${SG.bytes(guess(it))}</a>`));
  SG.modal(`<h3>Download ${items.length} files</h3>
    <p class="sub">${rows.length > 1 ? 'This is a big download, so it is split into parts. Tap each button one by one and wait for it to finish.' : 'Your files come as one ZIP file. Open it after the download to see all photos and videos.'}</p>
    <div class="dlparts">${rows.join('')}</div>
    <p class="hint" style="margin-top:10px">Keep this page open while downloading. If nothing downloads (for example inside WhatsApp), open this link in Chrome or Safari. On a computer, Chrome or Edge saves the files straight into a folder.</p>
    <div class="row-end"><button class="btn" data-close>Close</button></div>`, (d) => {
    d.querySelectorAll('.dlpart').forEach((a) => a.addEventListener('click', () => { a.classList.add('done'); a.querySelector('.ic').outerHTML = SG.icon('check'); }));
  });
};

// Folders of a gallery. Paths look like "Wedding / Haldi": one card per main folder, and a row of its sub-folders once it is open.
SG.inFolder = (file, path) => path === null || file === path || (path !== '' && file.startsWith(path + ' / '));
SG.folderBar = function ({ media, names, cur, all, allLabel, mainLabel, thumb, kind, add = '' }) {
  const e = SG.esc, num = (x) => x.toLocaleString('en-IN');
  const icon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>';
  const say = (list) => {
    const v = list.filter((m) => m.is_video).length, p = list.length - v;
    return [p ? `${num(p)} photo${p > 1 ? 's' : ''}` : '', v ? `${num(v)} video${v > 1 ? 's' : ''}` : ''].filter(Boolean).join(', ') || 'Empty';
  };
  const card = (path, label, list) => {
    const c = list.find((m) => !m.is_video && thumb(m)) || list.find(thumb), on = path === null ? cur === null : path === '' ? cur === '' : cur !== null && SG.inFolder(cur, path);
    return `<a href="#" class="fcard ${on ? 'on' : ''}" ${on ? 'aria-current="true"' : ''} data-folder="${e(path === null ? all : path)}" ${path === null ? '' : 'data-drop="1"'} title="${e(label)}">
      <span class="fthumb">${icon}${c ? `<img loading="lazy" src="${e(thumb(c))}" alt="" onerror="this.remove()">` : ''}</span><span class="fname2"><b>${e(label)}</b><small>${say(list)}</small></span></a>`;
  };
  // With "All photos" or "All videos" on, only folders that hold such files are listed and counted
  const files = kind === 'photo' ? media.filter((m) => !m.is_video) : kind === 'video' ? media.filter((m) => m.is_video) : media;
  const of = (path) => files.filter((m) => SG.inFolder(m.folder, path));
  if (kind !== undefined) names = names.filter((x) => of(x).length);
  const roots = [...new Set(names.map((x) => x.split(' / ')[0]))], main = files.filter((m) => !m.folder);
  const root = cur ? cur.split(' / ')[0] : '', subs = root ? names.filter((x) => x.startsWith(root + ' / ')) : [];
  const chip = (path, label) => `<a href="#" class="fchip ${cur === path ? 'on' : ''}" data-folder="${e(path)}" data-drop="1">${label} <i>${num(of(path).length)}</i></a>`;
  // Client page (kind given): All, All photos and All videos as a filter first, then every folder
  const nV = media.filter((m) => m.is_video).length, nP = media.length - nV;
  const draw = { all: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>', photo: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.6"/><path d="m4 17 5-4 3 2.5 4-4 5 4.5"/>', video: '<rect x="3" y="6" width="12" height="12" rx="2"/><path d="m15 11 6-3.5v9L15 13z"/>' };
  const pill = (k, label, c) => `<a href="#" class="kind ${kind === k ? 'on' : ''}" ${kind === k ? 'aria-current="true"' : ''} data-kind="${k}"><svg viewBox="0 0 24 24" aria-hidden="true">${draw[k]}</svg><span>${label}</span><i>${num(c)}</i></a>`;
  const kinds = kind === undefined ? '' : `<nav class="kinds" aria-label="Photos and videos">${nP && nV ? pill('all', 'All', media.length) : ''}${nP ? pill(nV ? 'photo' : 'all', 'All photos', nP) : ''}${nV ? pill(nP ? 'video' : 'all', 'All videos', nV) : ''}</nav>`;
  if (kinds && !roots.length) return kinds;
  return `${kinds}${kinds ? `<h2 class="fhead">Folders <i>${num(roots.length)}</i></h2>` : ''}<nav class="fcards" aria-label="Folders">${kinds ? '' : card(null, allLabel, media)}${roots.length && main.length ? card('', mainLabel, main) : ''}${roots.map((r) => card(r, r, of(r))).join('')}${add}</nav>
    ${subs.length ? `<nav class="fsubs" aria-label="Folders inside ${e(root)}"><span>Inside ${e(root)}</span>${chip(root, 'All')}${subs.map((x) => chip(x, e(x.slice(root.length + 3).replace(/ \/ /g, ' › ')))).join('')}</nav>` : ''}`;
};

// This page opened as app.html (not /app): the server has no clean addresses, so page links need their file name
if (/\.html$/.test(location.pathname)) {
  const fix = (e) => {
    const a = e.target.closest?.('a[href]'), m = a && a.getAttribute('href').match(/^(app|admin|share|pricing|about|contact|terms|privacy|refund|shipping|delete-account)(#.*)?$/);
    if (m) a.setAttribute('href', m[1] + (/^(app|admin|share)$/.test(m[1]) ? '.html' : '.php') + (m[2] || ''));
  };
  for (const t of ['pointerdown', 'focusin', 'click', 'contextmenu']) document.addEventListener(t, fix, true);
}

// "Show password" under a password field: shows every password in that form
document.addEventListener('change', (e) => {
  if (!e.target.matches?.('[data-showpw]')) return;
  e.target.form.querySelectorAll('input[name^=password], input[name=current], input[name^=new]').forEach((i) => { i.type = e.target.checked ? 'text' : 'password'; });
});

// Forgot password: email → 6-digit code → new password. o = { email, min, help, done }
SG.forgot = (o) => SG.modal('<div id="fgb"></div>', (d) => {
  const box = d.querySelector('#fgb'), min = o.min || 8; let email = (o.email || '').trim(), timer;
  d.addEventListener('close', () => clearInterval(timer));
  const err = (m) => { box.querySelector('.fe').innerHTML = m ? `<div class="flash err">${SG.esc(m)}</div>` : ''; };
  const bind = () => {
    box.querySelector('[data-x]').onclick = () => d.close();
    const h = box.querySelector('[data-help]'); if (h) h.onclick = (e) => { e.preventDefault(); d.close(); o.help(); };
  };
  const help = o.help ? '<p class="note"><a href="#" data-help>No email? Ask the admin</a></p>' : '';
  const send = async () => { await SG.api('forgot_send', { email }); askCode(); };
  const askEmail = () => {
    box.innerHTML = `<h3>Forgot password?</h3><p class="sub">We will send a 6-digit code to your email.</p><div class="fe"></div>
      <form><label for="fgE">Email</label><input id="fgE" type="email" required autocomplete="email" value="${SG.esc(email)}">
      <div class="row-end"><button type="button" class="btn" data-x>Close</button><button class="btn pri">Send code</button></div></form>${help}`;
    bind();
    box.querySelector('form').onsubmit = async (e) => { e.preventDefault(); err(''); email = box.querySelector('#fgE').value.trim(); try { await SG.busy(box.querySelector('.pri'), send); } catch (x) { err(x.message); } };
  };
  const askCode = () => {
    box.innerHTML = `<h3>Enter the code</h3><p class="sub">Sent to <b>${SG.esc(email)}</b>. If you don’t see it, check Spam.</p><div class="fe"></div>
      <form><label for="fgC">6-digit code</label><input id="fgC" class="otp" required inputmode="numeric" autocomplete="one-time-code" maxlength="7" pattern="[0-9 ]{6,7}" title="6 digits" placeholder="000000">
      <label for="fgP">New password</label><input id="fgP" name="password" type="password" required minlength="${min}" autocomplete="new-password" placeholder="At least ${min} characters">
      <label class="showpw"><input type="checkbox" data-showpw> Show password</label>
      <div class="row-end"><button type="button" class="btn" data-x>Close</button><button class="btn pri">Save password</button></div></form>
      <p class="note"><button type="button" class="linkbtn" id="fgR"></button></p>${help}`;
    bind(); box.querySelector('#fgC').focus();
    const r = box.querySelector('#fgR'); let left = 60;
    const tick = () => { r.disabled = left > 0; r.textContent = left > 0 ? `Send a new code in ${left}s` : 'Send a new code'; left--; if (left < -1) clearInterval(timer); };
    clearInterval(timer); tick(); timer = setInterval(tick, 1000);
    r.onclick = async () => { err(''); r.disabled = true; try { await send(); SG.toast('New code sent'); } catch (x) { err(x.message); r.disabled = false; } };
    box.querySelector('form').onsubmit = async (e) => {
      e.preventDefault(); err('');
      try {
        const j = await SG.busy(box.querySelector('.pri'), () => SG.api('forgot_reset', { email, code: box.querySelector('#fgC').value, password: box.querySelector('#fgP').value }));
        d.close(); SG.toast('New password saved'); if (j.need_code) SG.loginCode(o.done); else await o.done();
      } catch (x) { err(x.message); }
    };
  };
  askEmail();
});

// Admin with Google Authenticator: second step after the password
SG.loginCode = (done) => SG.modal(`<h3>Enter the code</h3><p class="sub">Open <b>Google Authenticator</b> on your phone and type the 6-digit code for this website.</p><div class="fe"></div>
  <form><label for="lcC">Code from the app</label><input id="lcC" name="code" class="otp" required inputmode="numeric" autocomplete="one-time-code" maxlength="12" placeholder="000000">
  <div class="row-end"><button type="button" class="btn" data-close>Cancel</button><button class="btn pri">Log in</button></div></form>
  <p class="note"><button type="button" class="linkbtn" id="lcB">No phone? Use a backup code</button></p>`, (d) => {
  const f = d.querySelector('form'), c = f.code, err = (m) => { d.querySelector('.fe').innerHTML = m ? `<div class="flash err">${SG.esc(m)}</div>` : ''; };
  let backup = false; c.focus();
  d.querySelector('#lcB').onclick = (e) => {
    backup = !backup; err(''); c.value = ''; c.inputMode = backup ? 'text' : 'numeric'; c.placeholder = backup ? 'ABCDE-FGHJK' : '000000';
    d.querySelector('label').textContent = backup ? 'Backup code' : 'Code from the app'; e.target.textContent = backup ? 'Use the code from the app' : 'No phone? Use a backup code'; c.focus();
  };
  c.oninput = () => { if (!backup && /^\d{6}$/.test(c.value.replace(/\s/g, ''))) f.requestSubmit(); };
  f.onsubmit = async (e) => {
    e.preventDefault(); if (f.dataset.busy) return; f.dataset.busy = 1; err('');
    try { await SG.busy(f.querySelector('.pri'), () => SG.api('login_code', { code: c.value })); d.close(); await done(); }
    catch (x) { c.value = ''; if (x.code === 'RESTART') { d.close(); SG.toast(x.message, true); } else err(x.message); }
    finally { delete f.dataset.busy; }
  };
});
// Draws a QR code on this device only (used for the authenticator secret, which must not be sent anywhere)
SG.qrImage = async function (text) {
  if (!window.qrcode) await new Promise((ok, no) => { const t = document.createElement('script'); t.src = 'assets/qr.js'; t.onload = ok; t.onerror = () => no(new Error('Could not load. Please check your internet.')); document.head.appendChild(t); });
  const q = window.qrcode(0, 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(), k = 6, m = 4, c = document.createElement('canvas'); c.width = c.height = (n + m * 2) * k; const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#000';
  for (let r = 0; r < n; r++) for (let i = 0; i < n; i++) if (q.isDark(r, i)) x.fillRect((i + m) * k, (r + m) * k, k, k);
  return c.toDataURL('image/png');
};

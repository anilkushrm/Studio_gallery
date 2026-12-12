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

// Download many files. Chrome/Edge: into a new folder the user picks (e.g. "Wedding - Selected").
// Other browsers: one by one into the normal Downloads folder.
SG.downloadMany = async function (items, folderName) {
  if (!items.length) return SG.toast('Nothing to download', true);
  const safe = (s) => String(s).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim() || 'file';
  const box = SG.modal(`<h3>Downloading</h3><p class="sub" id="dlm">Preparing…</p><div class="bar" style="margin-top:14px"><i id="dlb"></i></div>
    <div class="row-end"><button class="btn" data-close>Hide</button></div>`);
  const msg = box.querySelector('#dlm'), bar = box.querySelector('#dlb');
  const show = (done, failed) => { msg.textContent = `${done} of ${items.length} downloaded${failed ? ` · ${failed} failed` : ''}`; bar.style.width = Math.round(((done + failed) / items.length) * 100) + '%'; };
  let done = 0, failed = 0;
  if (window.showDirectoryPicker) {
    let root;
    try { root = await window.showDirectoryPicker({ mode: 'readwrite', id: 'sg-downloads' }); } catch { box.close(); return; }
    const dir = await root.getDirectoryHandle(safe(folderName), { create: true });
    const used = new Set();
    for (const it of items) {
      try {
        let name = safe(it.file_name), k = 1;
        while (used.has(name.toLowerCase())) name = safe(it.file_name).replace(/(\.[^.]*)?$/, ` (${k++})$1`);
        used.add(name.toLowerCase());
        const r = await fetch(it.download, { credentials: 'same-origin' });
        if (!r.ok) throw new Error();
        const w = await (await dir.getFileHandle(name, { create: true })).createWritable();
        await r.body.pipeTo(w);
        done++;
      } catch { failed++; }
      show(done, failed);
    }
    msg.textContent = `Done ✓ ${done} files saved in folder “${safe(folderName)}”${failed ? ` · ${failed} failed (try again)` : ''}`;
  } else {
    for (const it of items) {
      const a = document.createElement('a'); a.href = it.download; a.download = it.file_name || ''; document.body.appendChild(a); a.click(); a.remove();
      done++; show(done, 0);
      await new Promise((r) => setTimeout(r, 1500));
    }
    msg.textContent = `Done ✓ ${done} files sent to your Downloads folder. (Tip: use Chrome or Edge on a computer to save them in one folder.)`;
  }
  bar.style.width = '100%';
};

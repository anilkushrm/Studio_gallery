// Studio Gallery – user website (index.html). Hash routes: #/login #/register #/dashboard #/g/ID #/selections #/plan #/account
(() => {
  const { api, esc, n, toast, modal } = SG;
  const $app = document.getElementById('app');
  const state = { user: null, site: {} };

  async function loadMe() {
    const j = await api('me');
    SG.csrf = j.csrf; state.user = j.user; state.site = j.site;
    document.title = state.site.name;
  }

  window.addEventListener('hashchange', route);
  loadMe().then(route).catch((e) => ($app.innerHTML = `<div class="loading">${esc(e.message)}</div>`));

  function go(h) { if (location.hash === h) route(); else location.hash = h; }

  async function route() {
    const h = location.hash.replace(/^#\/?/, '');
    const [page, arg] = h.split('/');
    if (!state.user && page !== 'register') return renderAuth('login');
    if (!state.user) return renderAuth('register');
    if (page === 'login' || page === 'register' || page === '') return go('#/dashboard');
    try {
      if (page === 'dashboard') await renderDashboard();
      else if (page === 'g') await renderGallery(Number(arg));
      else if (page === 'selections') await renderSelections();
      else if (page === 'plan') await renderPlan();
      else if (page === 'account') await renderAccount();
      else go('#/dashboard');
      window.scrollTo(0, 0);
    } catch (e) {
      if (e.code === 'LOGIN') { state.user = null; return renderAuth('login'); }
      $app.innerHTML = nav('') + `<main class="wrap"><div class="flash err">${esc(e.message)}</div><a class="btn" href="#/dashboard">← Back</a></main>`;
    }
  }

  // ------------------------------------------------------------------ layout
  function nav(active) {
    const u = state.user;
    const planChip = u.role === 'admin' ? '<span class="chip gray hide-sm">Admin</span>'
      : u.plan_active ? `<a href="#/plan" class="chip ok hide-sm"><span class="dot"></span>Plan active till ${SG.date(u.plan_expires_at)}</a>`
      : '<a href="#/plan" class="chip wait hide-sm"><span class="dot"></span>No active plan · Buy now</a>';
    return `<header class="nav">
      <a class="logo" href="#/dashboard"><i></i>${esc(state.site.name)}</a>
      <nav class="links">
        <a class="${active === 'g' ? 'on' : ''}" href="#/dashboard">My Galleries</a>
        <a class="${active === 's' ? 'on' : ''}" href="#/selections">Client Selections</a>
        <a class="${active === 'p' ? 'on' : ''}" href="#/plan">Plan</a>
        <a class="${active === 'a' ? 'on' : ''}" href="#/account">Account</a>
        ${u.role === 'admin' ? '<a href="admin.html">Admin Panel</a>' : ''}
      </nav><div class="sp"></div>${planChip}
      <div class="userbox"><span class="avatar" title="${esc(u.email)}">${esc((u.name.trim()[0] || '?').toUpperCase())}</span><button class="linkbtn" id="logout">Log out</button></div>
    </header>`;
  }
  function bindNav() {
    document.getElementById('logout')?.addEventListener('click', async () => { await api('logout', {}); await loadMe(); go('#/login'); });
  }
  function planBar() {
    const u = state.user;
    if (u.role === 'admin' || u.plan_active) return '';
    return `<div class="planbar expired"><b>${u.plan_expires_at ? 'Your plan has expired.' : 'Choose a plan to start uploading.'}</b>
      <span class="muted">You can still see and download your files. Uploading and new galleries need an active plan.</span><div class="sp"></div>
      <a class="btn gold" href="#/plan">See plans →</a></div>`;
  }

  // ------------------------------------------------------------------ login / register / forgot
  function renderAuth(mode) {
    const reg = mode === 'register';
    $app.innerHTML = `<div class="auth">
      <div class="auth-hero"><div class="logo light"><i></i>${esc(state.site.name)}</div>
        <div><h2>Your photos &amp; videos, safely stored and easy to share.</h2>
        <p>Unlimited cloud storage. Download any time, and let your clients view, select and download their photos online.</p>
        <div class="feat"><span>☁ Unlimited storage</span><span>⬇ Download</span><span>♥ Client selection</span></div></div></div>
      <div class="auth-side"><div class="auth-box">
        <h1>${reg ? 'Create your account' : 'Welcome back'}</h1>
        <p class="sub">${reg ? 'Takes less than a minute.' : 'Log in with your email and password.'}</p>
        <div class="seg"><a href="#/login" class="${reg ? '' : 'on'}">Log in</a><a href="#/register" class="${reg ? 'on' : ''}">Create account</a></div>
        <div id="err"></div>
        <form id="f">
          ${reg ? `<label>Full name</label><input name="name" required maxlength="80" placeholder="e.g. Rahul Verma" autocomplete="name">
          <label>Mobile number</label><input name="phone" required inputmode="tel" maxlength="15" placeholder="10-digit mobile" autocomplete="tel">` : ''}
          <label>Email</label><input name="email" type="email" required placeholder="you@example.com" autocomplete="email">
          <label>Password</label><input name="password" type="password" required minlength="6" placeholder="${reg ? 'At least 6 characters' : 'Your password'}" autocomplete="${reg ? 'new-password' : 'current-password'}">
          ${reg ? '<label>Confirm password</label><input name="password2" type="password" required minlength="6" placeholder="Type password again" autocomplete="new-password">' : ''}
          <button class="btn pri block">${reg ? 'Create account →' : 'Log in →'}</button>
        </form>
        ${reg ? '' : '<p class="note"><a href="#" id="forgot">Forgot password?</a></p>'}
        <p class="note">${reg ? 'Already have an account? <a href="#/login">Log in</a>' : 'New here? <a href="#/register">Create an account</a>'}</p>
      </div></div></div>`;
    const f = document.getElementById('f');
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = SG.formData(f);
      const errBox = document.getElementById('err');
      if (reg && d.password !== d.password2) { errBox.innerHTML = '<div class="flash err">Both passwords are not the same.</div>'; return; }
      try {
        await SG.busy(f.querySelector('button'), () => api(reg ? 'register' : 'login', d));
        await loadMe();
        go(reg && !state.user.plan_active ? '#/plan' : '#/dashboard');
      } catch (err) { errBox.innerHTML = `<div class="flash err">${esc(err.message)}</div>`; }
    });
    document.getElementById('forgot')?.addEventListener('click', (e) => { e.preventDefault(); forgotDialog(); });
  }

  function forgotDialog() {
    const s = state.site;
    const wa = SG.waLink(s.support_whatsapp, 'Hello, I forgot my password for ' + s.name + '. My email is: ');
    const ways = [
      wa ? `<a class="btn gold" target="_blank" rel="noopener" href="${wa}">WhatsApp admin</a>` : '',
      s.support_phone ? `<a class="btn" href="tel:${esc(s.support_phone)}">Call ${esc(s.support_phone)}</a>` : '',
      s.support_email ? `<a class="btn" href="mailto:${esc(s.support_email)}?subject=Password%20reset">Email admin</a>` : '',
    ].join('');
    modal(`<h3>Forgot password?</h3><p class="sub">Send your registered email to the admin. The admin will give you a new password, and you can change it later from the <b>Account</b> page.</p>
      <div class="btnrow" style="margin-top:18px">${ways || '<span class="muted">Please contact the studio that gave you this website.</span>'}</div>
      <div class="row-end"><button class="btn" data-close>Close</button></div>`);
  }

  // ------------------------------------------------------------------ dashboard
  function statusChip(g) {
    if (g.submitted_at) return `<span class="chip ok">✓ Selection submitted · ${n(g.sel_count)}</span>`;
    if (g.sel_count > 0) return `<span class="chip sel">♥ Selected ${n(g.sel_count)}</span>`;
    if (g.media_count > 0) return '<span class="chip wait"><span class="dot"></span>Waiting for client</span>';
    return '<span class="chip gray">Empty</span>';
  }

  async function renderDashboard() {
    const j = await api('dashboard');
    state.user = j.user; state.site = j.site;
    const gs = j.galleries;
    const t = { photos: 0, videos: 0, waiting: 0 };
    gs.forEach((g) => { t.photos += g.photo_count; t.videos += g.video_count; if (g.media_count && !g.submitted_at) t.waiting++; });
    $app.innerHTML = nav('g') + `<main class="wrap">
      ${planBar()}
      ${!state.site.smug_connected ? '<div class="flash warn">Storage is not connected yet, so uploads will not work. Please contact the admin.</div>' : ''}
      <div class="top"><div><h1>My Galleries</h1><p class="sub">Welcome, ${esc(state.user.name)}. Each gallery is one event / shoot.</p></div>
        <button class="btn pri" id="newg">＋ New Gallery</button></div>
      <div class="stats">
        <div class="stat"><span>Galleries</span><b>${n(gs.length)}</b></div><div class="stat"><span>Photos</span><b>${n(t.photos)}</b></div>
        <div class="stat"><span>Videos</span><b>${n(t.videos)}</b></div><div class="stat"><span>Waiting for client</span><b>${n(t.waiting)}</b></div></div>
      <div class="cards">${gs.map((g) => `<a class="card" href="#/g/${g.id}">
          <div class="cover">${g.cover_id ? `<img loading="lazy" src="api.php?r=thumb&id=${g.cover_id}" alt="">` : '<div class="cover-empty">No photos yet</div>'}</div>
          <div class="b"><h3>${esc(g.title)}</h3><div class="m">${n(g.photo_count)} photos · ${n(g.video_count)} videos · ${SG.date(g.created_at)}</div>${statusChip(g)}</div></a>`).join('')}
        <button class="newcard" id="newg2"><span class="plus">＋</span>Create a new gallery<small>Unlimited photos &amp; videos in each gallery</small></button>
      </div></main>`;
    bindNav();
    const newGallery = () => {
      if (!state.user.plan_active) { toast('Please buy a plan first.', true); return go('#/plan'); }
      modal(`<form><h3>New gallery</h3><p class="sub">Give it the event or shoot name.</p>
        <input name="title" required maxlength="60" placeholder="e.g. Rahul &amp; Priya — Wedding" autofocus>
        <div class="row-end"><button type="button" class="btn" data-close>Cancel</button><button class="btn pri">Create gallery</button></div></form>`, (d) => {
        const f = d.querySelector('form');
        f.addEventListener('submit', async (e) => {
          e.preventDefault();
          try { const r = await SG.busy(f.querySelector('.pri'), () => api('gallery_create', SG.formData(f))); d.close(); go('#/g/' + r.id); }
          catch (err) { toast(err.message, true); }
        });
      });
    };
    document.getElementById('newg').onclick = newGallery;
    document.getElementById('newg2').onclick = newGallery;
  }

  // ------------------------------------------------------------------ gallery
  let galleryFilter = 'all';
  async function renderGallery(id) {
    const j = await api('gallery', { id });
    state.user = j.user;
    const g = j.gallery, media = j.media;
    const photos = media.filter((m) => !m.is_video).length, videos = media.length - photos;
    const selected = media.filter((m) => m.selected);
    const shown = media.filter((m) => galleryFilter === 'all' || (galleryFilter === 'photos' && !m.is_video) || (galleryFilter === 'videos' && m.is_video) || (galleryFilter === 'selected' && m.selected));
    const dl = (m) => ({ ...m, download: `api.php?r=download&id=${m.id}`, view: `api.php?r=view&id=${m.id}` });
    const tab = (k, label, c) => `<a href="#" class="tab ${galleryFilter === k ? 'on' : ''}" data-f="${k}">${label} (${n(c)})</a>`;
    const canUpload = state.user.plan_active;
    const shareMsg = `Your photos from "${g.title}" are ready. View, select${g.allow_download ? ' and download' : ''} here: ${j.share_url}`;

    $app.innerHTML = nav('g') + `<main class="wrap">
      <div class="crumb"><a href="#/dashboard">My Galleries</a> / ${esc(g.title)}</div>
      ${planBar()}
      <div class="head"><div><h1>${esc(g.title)}</h1><p class="sub">${n(photos)} photos · ${n(videos)} videos · stored in cloud (SmugMug)</p></div>
        <div class="btnrow"><button class="btn" id="dlAll">⬇ Download all</button><button class="btn" id="rename">Rename</button><button class="btn danger-outline" id="delG">Delete gallery</button></div></div>
      <div class="two">
        <section class="panel"><h4>Upload photos &amp; videos</h4>
          ${canUpload ? `<label class="drop" id="drop"><input type="file" id="files" multiple accept="image/*,video/*,.heic,.heif,.cr2,.cr3,.nef,.arw,.dng,.raf,.orf,.rw2">
            <b>Drag &amp; drop files here</b> or <u>browse</u><br><small>Photos and videos of any size — uploaded straight to cloud storage</small></label>
            <div class="prog" id="prog"></div>` : '<div class="flash warn">Your plan is not active. <a href="#/plan">Buy a plan</a> to upload.</div>'}
        </section>
        <section class="panel"><h4>Share with client</h4>
          <div class="linkrow"><input readonly value="${esc(j.share_url)}" id="shareUrl"><button class="btn sm" id="copy">Copy</button>
            <a class="btn sm gold" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(shareMsg)}">WhatsApp</a></div>
          ${g.submitted_at ? `<div class="selbox"><b>♥ ${n(selected.length)}</b><div><strong>Selection submitted${g.client_name ? ' by ' + esc(g.client_name) : ''}</strong><br>
              <span class="muted">${SG.dateTime(g.submitted_at)}${g.client_note ? ' — “' + esc(g.client_note) + '”' : ''}</span></div></div>`
            : `<div class="selbox ${selected.length ? '' : 'idle'}"><b>♥ ${n(selected.length)}</b><div><strong>${selected.length ? 'Photos selected' : 'No selection yet'}</strong><br>
              <span class="muted">Client opens the link, taps ♥ on photos for print and presses Submit.</span></div></div>`}
          <div class="btnrow" style="margin-top:12px">${g.submitted_at ? '<button class="btn sm" id="unlock">Allow client to edit again</button>' : ''}<button class="btn sm" id="newlink">New link</button></div>
          <div class="dl-row"><label class="switch"><input type="checkbox" id="allowDl" ${g.allow_download ? 'checked' : ''}> Client can download photos</label>
            <span class="muted">${g.allow_download ? 'Client can view and download from the link.' : 'Client can only view and select.'}</span></div>
        </section>
      </div>
      <section class="panel" style="margin-bottom:22px;display:flex;align-items:center;gap:14px;flex-wrap:wrap">
        <span style="font-size:30px">📁</span><div><b style="font-size:16px">Selected</b> <span class="chip sel">♥ ${n(selected.length)}</span><br>
        <span class="muted">Photos marked for print (by your client or by you). Download them all into one folder named “${esc(g.title)} - Selected”.</span></div>
        <div class="sp"></div><a class="btn sm" href="#" data-f="selected" id="openSel">Open</a>
        <a class="btn sm" href="api.php?r=selected_txt&id=${g.id}">⬇ Names list (.txt)</a>
        <button class="btn sm gold" id="dlSel" ${selected.length ? '' : 'disabled'}>⬇ Download all selected</button>
      </section>
      <div class="tabs">${tab('all', 'All', media.length)}${tab('photos', 'Photos', photos)}${tab('videos', 'Videos', videos)}${tab('selected', '📁 Selected', selected.length)}
        <div class="sp"></div><span class="muted hide-sm">Tap ♥ to select / deselect for print · click a photo to view</span></div>
      ${shown.length ? `<div class="grid" id="grid">${shown.map((m, i) => `<div class="tile ${m.selected ? 'selring' : ''}" data-i="${i}">
          <img loading="lazy" src="api.php?r=thumb&id=${m.id}" alt="${esc(m.file_name)}" data-open="${i}" style="cursor:zoom-in">
          ${m.is_video ? '<span class="play">▶</span><span class="vbadge">VIDEO</span>' : ''}
          <button class="heart ${m.selected ? 'on' : ''}" data-sel="${m.id}" title="Select for print">♥</button>
          <div class="hov"><a href="#" data-open="${i}">View</a><a href="api.php?r=download&id=${m.id}">⬇ Download</a><button class="danger" data-del="${m.id}">Delete</button></div>
          <div class="fname">${esc(m.file_name)}</div></div>`).join('')}</div>`
        : `<div class="empty">${galleryFilter === 'selected' ? 'No photos selected yet.' : 'Nothing here yet. Upload photos above.'}</div>`}
    </main>`;
    bindNav();

    const $ = (s) => document.getElementById(s);
    document.querySelectorAll('[data-f]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); galleryFilter = a.dataset.f; renderGallery(id); }));
    $('copy').onclick = () => SG.copy(j.share_url);
    $('dlAll').onclick = () => SG.downloadMany(media.map(dl), g.title);
    $('dlSel').onclick = () => SG.downloadMany(selected.map(dl), g.title + ' - Selected');
    $('rename').onclick = () => modal(`<form><h3>Rename gallery</h3><input name="title" required maxlength="60" value="${esc(g.title)}">
      <div class="row-end"><button type="button" class="btn" data-close>Cancel</button><button class="btn pri">Save</button></div></form>`, (d) => {
      d.querySelector('form').addEventListener('submit', async (e) => { e.preventDefault(); try { await api('gallery_rename', { id, title: d.querySelector('input').value }); d.close(); renderGallery(id); } catch (err) { toast(err.message, true); } });
    });
    $('delG').onclick = async () => {
      if (!confirm(`Delete “${g.title}”? All its photos and videos will also be deleted from cloud storage. This cannot be undone.`)) return;
      try { await api('gallery_delete', { id }); toast('Gallery deleted'); go('#/dashboard'); } catch (err) { toast(err.message, true); }
    };
    $('unlock') && ($('unlock').onclick = async () => { await api('gallery_unlock', { id }); toast('Client can change the selection again'); renderGallery(id); });
    $('newlink').onclick = async () => { if (!confirm('Old link will stop working. Continue?')) return; await api('gallery_newlink', { id }); toast('New link created'); renderGallery(id); };
    $('allowDl').onchange = async (e) => { await api('gallery_download_toggle', { id, allow: e.target.checked ? 1 : 0 }); toast(e.target.checked ? 'Client can download now' : 'Client download turned off'); renderGallery(id); };

    const grid = $('grid');
    if (grid) grid.addEventListener('click', async (e) => {
      const sel = e.target.closest('[data-sel]'), del = e.target.closest('[data-del]'), open = e.target.closest('[data-open]');
      if (sel) {
        try { await api('owner_toggle', { id: Number(sel.dataset.sel) }); renderGallery(id); } catch (err) { toast(err.message, true); }
      } else if (del) {
        if (!confirm('Delete this file from the website and cloud storage?')) return;
        try { await api('media_delete', { id: Number(del.dataset.del) }); toast('Deleted'); renderGallery(id); } catch (err) { toast(err.message, true); }
      } else if (open) {
        e.preventDefault();
        SG.lightbox(shown.map(dl), Number(open.dataset.open), {
          select: async (it) => { const r = await api('owner_toggle', { id: it.id }); it.selected = r.selected; const m = media.find((x) => x.id === it.id); if (m) m.selected = r.selected; },
        });
        document.querySelector('.lb').addEventListener('click', (ev) => { if (ev.target.closest('[data-a=x]') || ev.target.classList.contains('lb')) renderGallery(id); });
      }
    });
    if (canUpload) setupUpload(id, j.chunk_size);
  }

  // Chunked upload: each file is sent in parts, so big videos work on normal hosting too.
  function setupUpload(galleryId, chunkSize) {
    const drop = document.getElementById('drop'), input = document.getElementById('files'), prog = document.getElementById('prog');
    let queue = [], running = 0, done = 0;
    const add = (files) => {
      for (const f of files) {
        const row = document.createElement('div'); row.className = 'pi';
        row.innerHTML = `<span title="${esc(f.name)}">${esc(f.name)}</span><div class="bar"><i></i></div><span class="st">Waiting</span>`;
        prog.appendChild(row); queue.push({ f, row });
      }
      window.onbeforeunload = () => 'Uploads are still running';
      pump();
    };
    const pump = () => {
      // 4 files at a time: while one file is being handed to SmugMug, the others keep your internet busy
      while (running < 4 && queue.length) send(queue.shift());
      if (!running && !queue.length) { window.onbeforeunload = null; if (done) setTimeout(() => renderGallery(galleryId), 800); }
    };
    async function send({ f, row }) {
      running++;
      const bar = row.querySelector('i'), st = row.querySelector('.st');
      const total = Math.max(1, Math.ceil(f.size / chunkSize));
      const uploadId = [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');
      try {
        for (let i = 0; i < total; i++) {
          const fd = new FormData();
          Object.entries({ gallery: galleryId, upload_id: uploadId, index: i, total, name: f.name, size: f.size, type: f.type || guessType(f.name) }).forEach(([k, v]) => fd.append(k, v));
          fd.append('chunk', f.slice(i * chunkSize, Math.min(f.size, (i + 1) * chunkSize)), 'chunk');
          let tries = 0;
          for (;;) {
            try { await api('upload_chunk', fd); break; }
            catch (err) { if (err.code === 'NET' && ++tries < 3) { await new Promise((r) => setTimeout(r, 2000 * tries)); continue; } throw err; }
          }
          const p = Math.round(((i + 1) / total) * 100);
          bar.style.width = p + '%'; st.textContent = i + 1 < total ? p + '%' : 'Saving…';
        }
        bar.className = 'ok'; st.textContent = '✓ Done'; st.className = 'st ok'; done++;
      } catch (err) {
        bar.style.width = '100%'; bar.className = 'bad'; st.textContent = '✗ Failed'; st.className = 'st bad'; row.title = err.message; toast(f.name + ': ' + err.message, true);
      }
      running--; pump();
    }
    const guessType = (name) => /\.(mp4|m4v)$/i.test(name) ? 'video/mp4' : /\.mov$/i.test(name) ? 'video/quicktime' : /\.(jpe?g)$/i.test(name) ? 'image/jpeg' : 'application/octet-stream';
    input.onchange = () => { add([...input.files]); input.value = ''; };
    ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
    ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
    drop.addEventListener('drop', (e) => add([...e.dataTransfer.files]));
  }

  // ------------------------------------------------------------------ selections overview
  async function renderSelections() {
    const j = await api('dashboard');
    state.user = j.user;
    const rows = j.galleries;
    $app.innerHTML = nav('s') + `<main class="wrap"><div class="top"><div><h1>Client Selections</h1><p class="sub">Which photos were selected for print, gallery by gallery.</p></div></div>
      ${rows.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Gallery</th><th>Selected</th><th>Status</th><th>Client</th><th></th></tr></thead><tbody>
      ${rows.map((g) => `<tr><td><a href="#/g/${g.id}">${esc(g.title)}</a></td><td>♥ ${n(g.sel_count)} / ${n(g.media_count)}</td><td>${statusChip(g)}</td>
        <td>${esc(g.client_name || '—')}${g.client_note ? `<div class="sub2">“${esc(g.client_note)}”</div>` : ''}</td>
        <td class="r"><a class="btn sm" href="#/g/${g.id}" data-sel="${g.id}">Open</a> <a class="btn sm" href="api.php?r=selected_txt&id=${g.id}">⬇ List</a></td></tr>`).join('')}
      </tbody></table></div>` : '<div class="empty">No galleries yet.</div>'}</main>`;
    bindNav();
    document.querySelectorAll('[data-sel]').forEach((a) => a.addEventListener('click', () => { galleryFilter = 'selected'; }));
  }

  // ------------------------------------------------------------------ plans & payment
  async function renderPlan() {
    const [pl, pays] = await Promise.all([api('plans'), api('my_payments')]);
    await loadMe();
    const u = state.user;
    $app.innerHTML = nav('p') + `<main class="wrap">
      <h1>Your plan</h1>
      <div class="planbar ${u.plan_active ? '' : 'expired'}" style="margin-top:16px">
        ${u.role === 'admin' ? '<b>You are the admin — no plan needed.</b>'
          : u.plan_active ? `<b>✓ ${esc(u.plan_name || 'Plan')} active</b><span class="muted">till ${SG.date(u.plan_expires_at)}. Paying again adds more days.</span>`
          : `<b>${u.plan_expires_at ? 'Plan expired on ' + SG.date(u.plan_expires_at) : 'No active plan'}</b><span class="muted">Choose a plan below to upload.</span>`}
      </div>
      ${!state.site.payments_ready ? '<div class="flash warn">Online payment is not set up yet. Please contact the admin to activate your plan.</div>' : ''}
      <div class="plans">${pl.plans.map((p, i) => `<div class="plan ${i === 0 ? 'best' : ''}">
          <h3>${esc(p.name)}</h3>
          <div class="price">${SG.rupees(p.price_paise)} <small>/ ${p.days === 30 ? 'month' : p.days + ' days'}</small></div>
          <ul><li>${esc(p.storage)} storage</li><li>Unlimited photos &amp; videos</li><li>Client selection &amp; download link</li><li>Download originals any time</li>
            ${p.description ? `<li>${esc(p.description)}</li>` : ''}</ul>
          <button class="btn ${i === 0 ? 'gold' : 'pri'}" data-buy="${p.id}" ${state.site.payments_ready ? '' : 'disabled'}>${u.plan_active ? 'Renew / add days' : 'Buy now'} — ${SG.rupees(p.price_paise)}</button>
        </div>`).join('')}</div>
      ${pays.payments.length ? `<h3 style="margin:30px 0 12px">Payment history</h3><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Plan</th><th>Amount</th><th>Payment ID</th></tr></thead><tbody>
        ${pays.payments.map((p) => `<tr><td>${SG.dateTime(p.paid_at)}</td><td>${esc(p.plan_name)}</td><td>${SG.rupees(p.amount_paise)}</td><td class="sub2">${esc(p.payment_id || p.source)}</td></tr>`).join('')}
      </tbody></table></div>` : ''}
    </main>`;
    bindNav();
    document.querySelectorAll('[data-buy]').forEach((b) => b.addEventListener('click', () => buy(Number(b.dataset.buy), b)));
  }

  function loadRazorpay() {
    return new Promise((res, rej) => {
      if (window.Razorpay) return res();
      const s = document.createElement('script'); s.src = 'https://checkout.razorpay.com/v1/checkout.js';
      s.onload = res; s.onerror = () => rej(new Error('Could not load the payment window. Check your internet.'));
      document.head.appendChild(s);
    });
  }

  async function buy(planId, btn) {
    try {
      const o = await SG.busy(btn, async () => { await loadRazorpay(); return api('pay_create', { plan_id: planId }); });
      const rzp = new window.Razorpay({
        key: o.key_id, order_id: o.order_id, amount: o.amount, currency: o.currency, name: o.name, description: o.description, prefill: o.prefill,
        theme: { color: '#b8873b' },
        handler: async (resp) => {
          try { await api('pay_verify', resp); await loadMe(); toast('Payment successful ✓ Your plan is active.'); renderPlan(); }
          catch (err) { toast(err.message, true); }
        },
      });
      rzp.on('payment.failed', (r) => toast('Payment failed: ' + (r.error?.description || 'please try again'), true));
      rzp.open();
    } catch (err) { toast(err.message, true); }
  }

  // ------------------------------------------------------------------ account
  async function renderAccount() {
    await loadMe();
    const u = state.user;
    $app.innerHTML = nav('a') + `<main class="wrap narrow"><h1>Account</h1>
      <section class="panel"><h4>Profile</h4><form id="pf">
        <label>Full name</label><input name="name" required maxlength="80" value="${esc(u.name)}">
        <label>Mobile number</label><input name="phone" maxlength="15" value="${esc(u.phone)}">
        <label>Email (login)</label><input value="${esc(u.email)}" disabled>
        <p class="hint">To change your login email, please contact the admin.</p>
        <div class="row-end"><button class="btn pri">Save profile</button></div></form></section>
      <section class="panel"><h4>Change password</h4><form id="cp">
        <label>Current password</label><input type="password" name="current" required autocomplete="current-password">
        <label>New password</label><input type="password" name="new" required minlength="6" autocomplete="new-password">
        <label>Confirm new password</label><input type="password" name="new2" required minlength="6" autocomplete="new-password">
        <div class="row-end"><button class="btn pri">Change password</button></div></form></section></main>`;
    bindNav();
    const pf = document.getElementById('pf'), cp = document.getElementById('cp');
    pf.addEventListener('submit', async (e) => { e.preventDefault(); try { const r = await SG.busy(pf.querySelector('button'), () => api('update_profile', SG.formData(pf))); toast(r.message); await loadMe(); } catch (err) { toast(err.message, true); } });
    cp.addEventListener('submit', async (e) => {
      e.preventDefault(); const d = SG.formData(cp);
      if (d.new !== d.new2) return toast('New passwords are not the same.', true);
      try { const r = await SG.busy(cp.querySelector('button'), () => api('change_password', d)); toast(r.message); cp.reset(); } catch (err) { toast(err.message, true); }
    });
  }
})();

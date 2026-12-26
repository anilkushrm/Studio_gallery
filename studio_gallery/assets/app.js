// Studio Gallery – user website (app.html; the public home page is index.php). Hash routes: #/login #/register #/dashboard #/g/ID #/selections #/plan #/account
(() => {
  const { api, esc, n, toast, modal, icon, band, menu } = SG;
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
      else if (page === 'enquiries') await renderEnquiries();
      else if (page === 'website') await SG.websitePage({ $app, nav, bindNav, user: state.user });
      else if (page === 'plan' && !SG.app) await renderPlan();
      else if (page === 'account') await renderAccount();
      else go('#/dashboard');
      window.scrollTo(0, 0);
    } catch (e) {
      if (e.code === 'LOGIN') { state.user = null; return renderAuth('login'); }
      $app.innerHTML = nav('') + `<main class="wrap"><div class="flash err">${esc(e.message)}</div><a class="btn" href="#/dashboard">${icon('back')}My galleries</a></main>`;
    }
  }

  // ------------------------------------------------------------------ layout
  function nav(active) {
    const u = state.user;
    if (SG.app) return appTabs(active);
    const planChip = u.role === 'admin' ? '<span class="chip gray hide-sm">Admin</span>'
      : u.plan_active ? `<a href="#/plan" class="chip ok hide-sm"><span class="dot"></span>${u.trial ? 'Free trial' : 'Plan active'} till ${SG.date(u.plan_expires_at)}</a>`
      : u.plan_expires_at ? '<a href="#/plan" class="chip sel hide-sm"><span class="dot"></span>Plan expired · Recharge</a>'
      : '<a href="#/plan" class="chip wait hide-sm"><span class="dot"></span>No active plan · Buy now</a>';
    SG.footer(state.site, true);
    return SG.header({ site: state.site.name, home: './', user: u, chip: planChip,
      links: [['#/dashboard', 'My galleries', active === 'g'], ['#/selections', 'Selections', active === 's'], ['#/enquiries', 'Enquiries', active === 'e', u.new_enquiries], ['#/website', 'My website', active === 'w'], ['#/plan', 'Plan', active === 'p']],
      menu: [['#/account', 'My profile'], ...(u.role === 'admin' ? [['admin', 'Admin panel']] : []), ['./', 'Open website']],
    });
  }
  // The Android app: five tabs at the bottom, like the other apps on the phone
  function appTabs(active) {
    const t = (k, to, ic, label, c) => `<a href="#/${to}" class="${active === k ? 'on' : ''}"${active === k ? ' aria-current="page"' : ''}>${icon(ic)}${label}${c && active !== k ? `<u>${n(c)}</u>` : ''}</a>`;
    return `<nav class="atabs" aria-label="Main">${t('g', 'dashboard', 'image', 'Galleries')}${t('s', 'selections', 'heart', 'Selections')}<button type="button" id="aUp" aria-label="Upload"><span class="bigf">${icon('up')}</span></button>${t('e', 'enquiries', 'chat', 'Enquiries', state.user.new_enquiries)}${t(active === 'w' ? 'w' : 'a', 'account', 'face', 'Profile')}</nav>`;
  }
  // Upload button of the app: inside a gallery it asks for files, everywhere else first for the gallery
  let uploadNext = false;
  async function appUpload() {
    const here = document.getElementById('files'); if (here) return here.click();
    if (!state.user.plan_active && state.user.role !== 'admin') return toast('Your account is not active right now. Please contact support.', true);
    const gs = (await api('dashboard')).galleries;
    if (!gs.length) { toast('First make a gallery for the wedding.'); return go('#/dashboard'); }
    modal(`<h3>Upload to</h3><div style="margin-top:12px">${gs.map((g) => `<button type="button" class="agal" data-g="${g.id}">${g.cover_id ? `<img loading="lazy" src="api.php?r=thumb&id=${g.cover_id}" alt="">` : `<i>${icon('image')}</i>`}<span><b>${esc(g.title)}</b><small>${count(g.media_count, 'file')}</small></span></button>`).join('')}</div>
      <div class="row-end"><button class="btn" data-close>Cancel</button></div>`, (d) => d.querySelectorAll('[data-g]').forEach((b) => (b.onclick = () => { d.close(); uploadNext = true; go('#/g/' + b.dataset.g); })));
  }
  function appAccount() {
    const u = state.user, s = state.site, wa = (t) => SG.waLink(s.support_whatsapp, t);
    if (u.role === 'admin' || u.plan_active) return u.plan_expires_at ? `<div class="aact">${icon('check')}<div><b>Account active</b>till ${SG.date(u.plan_expires_at)}</div></div>` : '';
    return `<div class="aact off"><b>Your account is not active</b>Uploads and client links are paused.${u.purge_at ? ` Your files are kept till ${SG.date(u.purge_at)}.` : ''}${s.support_whatsapp ? `<br><a class="btn sm wa" href="${wa('Hello, I need help with my Studio Gallery account (' + u.email + ').')}">${icon('chat')}Contact support</a>` : ''}</div>`;
  }
  const count = (x, one, many = one + 's') => `${n(x)} ${+x === 1 ? one : many}`;
  // Plan ending within 5 days, or already over: warning on top of every page with a link to the plans
  function planDaysLeft() {
    const u = state.user;
    if (u.role === 'admin' || !u.plan_expires_at) return null;
    return Math.ceil((u.plan_expires_at - Date.now() / 1000) / 86400);
  }
  // What happens to the files when a plan ends, in one sentence
  function keepLine() {
    const u = state.user, k = state.site.keep_days;
    if (u.purge_at) return `Your photos and videos will be <b>permanently deleted on ${SG.date(u.purge_at)}</b>. Recharge before then to keep them.`;
    return k ? `If it ends, your files are kept for ${k} days and then deleted.` : '';
  }
  function expiryBanner() {
    const left = planDaysLeft(), u = state.user;
    if (SG.app) return u.role === 'admin' || u.plan_active || location.hash === '#/account' ? '' : appAccount();
    if (left === null || left > 7) return '';
    const what = u.trial ? 'free trial' : 'plan';
    const msg = u.plan_active
      ? `<b>Your ${what} ends ${left <= 1 ? 'within a day' : 'in ' + left + ' days'} (${SG.date(u.plan_expires_at)}).</b> <span>Recharge so your client links keep working. ${keepLine()}</span>`
      : `<b>Your ${what} ended on ${SG.date(u.plan_expires_at)}.</b> <span>Uploads and client links are paused. ${keepLine() || 'Recharge to start again.'}</span>`;
    return `<div class="expbar ${u.plan_active ? '' : 'over'}">${msg}<a class="btn sm gold" href="#/plan">Recharge now</a></div>`;
  }
  function bindNav() {
    if (SG.app) document.getElementById('aUp').onclick = () => appUpload().catch((e) => toast(e.message, true));
    document.getElementById('logout')?.addEventListener('click', async () => { await api('logout', {}); await loadMe(); go('#/login'); });
  }
  function planBar() {
    const u = state.user;
    if (SG.app || u.role === 'admin' || u.plan_active || u.plan_expires_at) return '';
    return `<div class="planbar expired"><b>${u.plan_expires_at ? 'Your plan has expired.' : 'Choose a plan to start uploading.'}</b>
      <span class="muted">You can still see and download your files. Uploading and new galleries need an active plan.</span><div class="sp"></div>
      <a class="btn gold" href="#/plan">See plans</a></div>`;
  }

  // ------------------------------------------------------------------ login / register / forgot
  function renderAuth(mode) {
    const reg = mode === 'register';
    SG.footer(state.site, false);
    $app.innerHTML = `<div class="auth">
      <div class="auth-hero"><a class="logo light" href="./"><i></i>${esc(state.site.name)}</a>
        <div><h2>Every wedding, in <mark>one place</mark></h2>
        <p>Unlimited storage made only for wedding studios. Keep every function, share one private link and get the album selection back.</p>
        <ul><li>Unlimited photos and videos</li><li>Private client links</li><li>Album selection on the phone</li></ul></div>
        <div class="auth-pile" aria-hidden="true"><i></i><i></i><i></i></div></div>
      <div class="auth-side"><div class="auth-box">
        <h1>${reg ? 'Create your account' : 'Welcome back'}</h1>
        <p class="sub">${reg ? `${state.site.trial_days && !SG.app ? `Free for ${state.site.trial_days} days. ` : ''}Takes less than a minute.` : 'Log in with your email and password.'}</p>
        <div class="seg"><a href="#/login" class="${reg ? '' : 'on'}">Log in</a><a href="#/register" class="${reg ? 'on' : ''}">Create account</a></div>
        <div id="err"></div>
        <form id="f">
          ${reg ? `<label>Full name</label><input name="name" required maxlength="80" placeholder="e.g. Rahul Verma" autocomplete="name">
          <label>Studio name</label><input name="studio_name" maxlength="60" placeholder="Shown to your clients" autocomplete="organization">
          <label>Mobile number</label><input name="phone" required inputmode="tel" maxlength="15" placeholder="10-digit mobile" autocomplete="tel">` : ''}
          <label>Email</label><input name="email" type="email" required placeholder="you@example.com" autocomplete="email">
          <label>Password</label><input name="password" type="password" required minlength="${reg ? 8 : 6}" placeholder="${reg ? 'At least 8 characters' : 'Your password'}" autocomplete="${reg ? 'new-password' : 'current-password'}">
          ${reg ? '<label>Confirm password</label><input name="password2" type="password" required minlength="8" placeholder="Type password again" autocomplete="new-password">' : ''}
          <label class="showpw"><input type="checkbox" data-showpw> Show password</label>
          <button class="btn pri block">${reg ? 'Create account' : 'Log in'}</button>
        </form>
        ${reg ? '' : '<p class="note"><a href="#" id="forgot">Forgot password?</a></p>'}
        <p class="note">${reg ? 'Already have an account? <a href="#/login">Log in</a>' : 'New here? <a href="#/register">Create an account</a>'}</p>
        ${reg ? '<p class="note">By creating an account you agree to the <a href="terms">Terms</a> and <a href="privacy">Privacy Policy</a>.</p>' : ''}
        <p class="legal"><a href="./">Home</a><a href="terms">Terms</a><a href="privacy">Privacy</a><a href="refund">Refunds</a><a href="contact">Contact</a></p>
      </div></div></div>`;
    const f = document.getElementById('f');
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = SG.formData(f);
      const errBox = document.getElementById('err');
      if (reg && d.password !== d.password2) { errBox.innerHTML = '<div class="flash err">Both passwords are not the same.</div>'; return; }
      try {
        const j = await SG.busy(f.querySelector('button'), () => api(reg ? 'register' : 'login', d));
        if (j.need_code) return SG.loginCode(async () => { await loadMe(); go('#/dashboard'); });
        await loadMe();
        go(reg && !state.user.plan_active && !SG.app ? '#/plan' : '#/dashboard');
      } catch (err) { errBox.innerHTML = `<div class="flash err">${esc(err.message)}</div>`; }
    });
    document.getElementById('forgot')?.addEventListener('click', (e) => {
      e.preventDefault();
      if (state.site.mail_ready) SG.forgot({ email: f.elements.email.value, help: forgotDialog, done: async () => { await loadMe(); go('#/dashboard'); } });
      else forgotDialog();
    });
  }

  function forgotDialog() {
    const s = state.site;
    const wa = SG.waLink(s.support_whatsapp, 'Hello, I forgot my password for ' + s.name + '. My email is: ');
    const ways = [
      wa ? `<a class="btn gold" target="_blank" rel="noopener" href="${wa}">WhatsApp admin</a>` : '',
      s.support_phone ? `<a class="btn" href="tel:${esc(s.support_phone)}">Call ${esc(s.support_phone)}</a>` : '',
      s.support_email ? `<a class="btn" href="mailto:${esc(s.support_email)}?subject=Password%20reset">Email admin</a>` : '',
    ].join('');
    modal(`<h3>Ask the admin</h3><p class="sub">Send your registered email to the admin. The admin will give you a new password, and you can change it later from the <b>Account</b> page.</p>
      <div class="btnrow" style="margin-top:18px">${ways || '<span class="muted">Please contact the studio that gave you this website.</span>'}</div>
      <div class="row-end"><button class="btn" data-close>Close</button></div>`);
  }

  // ------------------------------------------------------------------ dashboard
  function statusChip(g) {
    if (g.submitted_at) return `<span class="chip ok">${icon('heart')}${n(g.sel_count)} submitted</span>`;
    if (g.sel_count > 0) return `<span class="chip sel">${icon('heart')}${n(g.sel_count)} selected</span>`;
    if (g.media_count > 0) return '<span class="chip wait">Waiting for client</span>';
    return '<span class="chip gray">Empty</span>';
  }

  async function renderDashboard() {
    const j = await api('dashboard');
    state.user = j.user; state.site = j.site;
    const gs = j.galleries;
    const t = { photos: 0, videos: 0, waiting: 0 };
    gs.forEach((g) => { t.photos += g.photo_count; t.videos += g.video_count; if (g.media_count && !g.submitted_at) t.waiting++; });
    const facts = [t.photos ? count(t.photos, 'photo') : '', t.videos ? count(t.videos, 'video') : '', t.waiting ? `${n(t.waiting)} waiting for the client` : ''].filter(Boolean).join(', ');
    const covers = gs.filter((g) => g.cover_id).slice(0, 3).map((g) => `api.php?r=thumb&z=m&id=${g.cover_id}`);
    $app.innerHTML = nav('g') + band({ title: 'My galleries', sub: gs.length ? `${count(gs.length, 'gallery', 'galleries')}${facts ? '. ' + facts + '.' : ''}` : `Welcome, ${esc(state.user.name)}. Make one gallery for each wedding.`,
      actions: `<button class="btn gold big" id="newg">${icon('plus')}New gallery</button>`, photos: covers.length === 3 ? covers : ['haldi2', 'mehndi2', 'wed1'].map((x) => `assets/img/${x}.webp`) }) + `<main class="wrap">
      ${expiryBanner()}${planBar()}
      ${!state.site.smug_connected ? '<div class="flash warn">Storage is not connected yet, so uploads will not work. Please contact the admin.</div>' : ''}
      ${gs.length > 6 ? `<label class="find">${icon('list')}<input id="findG" type="search" placeholder="Find a gallery" aria-label="Find a gallery"></label>` : ''}
      <div class="gcards">${gs.map((g) => `<a class="gcard" href="#/g/${g.id}" data-name="${esc(g.title.toLowerCase())}">
          <span class="gpic">${g.cover_id ? `<img loading="lazy" src="api.php?r=thumb&z=m&id=${g.cover_id}" alt="">` : icon('image')}</span>
          <span class="gchip">${statusChip(g)}</span>
          <span class="gtxt"><b>${esc(g.title)}</b><small>${g.media_count ? [g.photo_count ? count(g.photo_count, 'photo') : '', g.video_count ? count(g.video_count, 'video') : ''].filter(Boolean).join(', ') : 'No photos yet'} · ${SG.date(g.created_at)}</small></span></a>`).join('')}
        <button class="gnew" id="newg2"><span>${icon('plus')}</span><b>New gallery</b><small>One for each wedding</small></button>
      </div>
      ${gs.length ? '' : `<ol class="start"><li><b>Make a gallery</b>Name it after the couple.</li><li><b>Add the folders</b>Drop Haldi, Baraat and Phera together.</li><li><b>Send one link</b>The couple taps hearts, you get the album list.</li></ol>`}</main>`;
    document.getElementById('findG')?.addEventListener('input', (e) => { const q = e.target.value.trim().toLowerCase(); document.querySelectorAll('.gcard').forEach((c) => (c.hidden = !c.dataset.name.includes(q))); });
    bindNav();
    const newGallery = () => {
      if (!state.user.plan_active && SG.app) return toast('Your account is not active right now. Please contact support.', true);
      if (!state.user.plan_active) { toast('Please buy a plan first.', true); return go('#/plan'); }
      modal(`<form><h3>New gallery</h3><p class="sub">Give it the event or shoot name.</p>
        <input name="title" required maxlength="60" placeholder="e.g. Rahul &amp; Priya" autofocus>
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
  let galleryFilter = 'all';          // all / photos / videos / selected
  let galleryFolder = null;           // null = every file, '' = files not in a folder, 'Name' = one folder
  let galleryShownId = 0;
  let pickMode = false;
  const picked = new Set();
  let refreshTimer = 0;
  const ALL = '\u0000all';

  const busyNow = () => document.querySelector('.lb, .menu, dialog[open]');
  function refreshGallerySoon(id, ms) {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => {
      if (location.hash !== '#/g/' + id) return;
      if (busyNow()) return refreshGallerySoon(id, 3000);
      renderGallery(id).catch(() => {});
    }, ms);
  }

  // Three photos for the title band: the cover first, then photos from different folders
  function photos0(media, g) {
    const p = media.filter((m) => !m.is_video && m.state === 'ready'), seen = new Set(), first = p.find((m) => m.id === g.cover_media) || p[0];
    const other = p.filter((m) => m !== first && !seen.has(m.folder) && seen.add(m.folder)), list = [...new Set([...other, ...p.filter((m) => m !== first)])].slice(0, 2);
    return first && list.length === 2 ? [list[0], list[1], first].map((m) => `api.php?r=thumb&z=m&id=${m.id}`) : [];
  }

  async function renderGallery(id) {
    const j = await api('gallery', { id });
    state.user = j.user;
    if (galleryShownId !== id) { galleryShownId = id; galleryFolder = null; pickMode = false; picked.clear(); }
    const g = j.gallery, media = j.media, folders = j.folders;
    if (galleryFolder && !folders.some((f) => SG.inFolder(f.name, galleryFolder))) galleryFolder = null;
    const inScope = media.filter((m) => SG.inFolder(m.folder, galleryFolder));
    const ready = (m) => m.state === 'ready';
    const photos = inScope.filter((m) => !m.is_video).length, videos = inScope.length - photos;
    const selected = media.filter((m) => m.selected && ready(m));
    const scopeSel = inScope.filter((m) => m.selected);
    const shown = inScope.filter((m) => galleryFilter === 'all' || (galleryFilter === 'photos' && !m.is_video) || (galleryFilter === 'videos' && m.is_video) || (galleryFilter === 'selected' && m.selected));
    const openable = shown.filter(ready);
    const dl = (m) => ({ ...m, thumb: `api.php?r=thumb&id=${m.id}`, download: `api.php?r=download&id=${m.id}`, view: `api.php?r=view&id=${m.id}` });
    const tab = (k, label, c) => `<a href="#" class="tab ${galleryFilter === k ? 'on' : ''}" data-f="${k}"${galleryFilter === k ? ' aria-current="true"' : ''}>${label} <i>${n(c)}</i></a>`;
    const canUpload = state.user.plan_active;
    const shareMsg = `Your photos from "${g.title}" are ready. View, select${g.allow_download ? ' and download' : ''} here: ${j.share_url}`;
    const target = galleryFolder || '';
    const nice = (f) => esc(f.replace(/ \/ /g, ' › '));
    const sending = media.filter((m) => m.state === 'uploading').length;
    for (const pid of [...picked]) if (!media.some((m) => m.id === pid)) picked.delete(pid);
    const tileHtml = (m) => {
      const oi = openable.indexOf(m);
      const status = m.state === 'uploading' ? '<div class="tstate">Saving to cloud…</div>'
        : m.state === 'failed' ? `<div class="tstate bad" title="${esc(m.error)}">Not saved<br><small>${esc(m.error)}</small></div>` : '';
      return `<div class="tile ${m.selected ? 'selring' : ''} ${picked.has(m.id) ? 'picked' : ''} ${m.state !== 'ready' ? 'notready' : ''}" data-id="${m.id}" draggable="true">
          <img loading="lazy" src="api.php?r=thumb&id=${m.id}${m.state === 'ready' ? '' : '&s=' + m.state}" alt="${esc(m.file_name)}" ${oi >= 0 ? `data-open="${oi}"` : ''} draggable="false">
          ${m.is_video ? `<span class="play">${icon('play')}</span>` : ''}${status}
          ${pickMode ? `<span class="pick">${picked.has(m.id) ? icon('check') : ''}</span>` : `<button class="heart ${m.selected ? 'on' : ''}" data-sel="${m.id}" title="Select for the album" aria-label="Select for the album" aria-pressed="${!!m.selected}">${icon('heart')}</button><button class="tmore" data-more="${m.id}" aria-label="More for ${esc(m.file_name)}" aria-haspopup="menu">${icon('more')}</button>`}
          <div class="fname">${esc(m.file_name)}</div></div>`;
    };

    const nP = media.filter((m) => !m.is_video).length, nV = media.length - nP;
    const pile = photos0(media, g);
    const on = [g.allow_download ? 'Download' : '', nV && g.show_videos ? 'Videos' : '', g.face_search ? 'Selfie search' : ''].filter(Boolean);
    $app.innerHTML = nav('g') + band({ crumb: `<a class="crumb" href="#/dashboard">${icon('back')}My galleries</a>`, title: esc(g.title), cls: 'gal',
      sub: `${media.length ? [nP ? count(nP, 'photo') : '', nV ? count(nV, 'video') : ''].filter(Boolean).join(', ') + (folders.length ? ` in ${count(folders.length, 'folder')}` : '') : 'No photos yet. Drop the wedding folder below.'}${sending ? `. <b>${n(sending)} saving to cloud…</b>` : ''}`,
      actions: `${openable.some((m) => !m.is_video) ? `<button class="btn ghost" id="play">${icon('play')}Slideshow</button>` : ''}${media.length ? `<button class="btn ghost" id="dlAll">${icon('down')}Download ${galleryFolder !== null ? 'this folder' : 'all'}</button>` : ''}<button class="btn ghost rnd" id="moreG" aria-label="More" aria-haspopup="menu">${icon('more')}</button>`, photos: pile }) + `<main class="wrap">
      ${expiryBanner()}${planBar()}
      <div class="deck">
        <section class="dk up">
          ${canUpload ? `<label class="drop" id="drop"><input type="file" id="files" multiple accept="image/*,video/*,.heic,.heif,.cr2,.cr3,.nef,.arw,.dng,.raf,.orf,.rw2">
            <span class="bigf" aria-hidden="true">${icon('up')}</span><span class="dt"><b><span class="pc">Drop</span><span class="ph">Add</span> photos, videos or complete folders</b><small>Going into ${target ? `<b>${nice(target)}</b>` : 'the main gallery'}. Folder names are kept.</small>
            <span class="btnrow"><span class="btn pri">Choose files</span><label class="btn">Choose a folder<input type="file" id="dirs" webkitdirectory multiple hidden></label></span></span></label>
            <label class="switch small-switch"><input type="checkbox" id="skipDup" ${localStorage.getItem('sg_skip_dup') === '0' ? '' : 'checked'}> Skip files that are already here</label>`
            : SG.app ? '<p class="dn" style="padding:14px">You can still see and download your files here.</p>' : '<div class="flash warn">Your plan is not active. <a href="#/plan">Choose a plan</a> to upload.</div>'}
        </section>
        <section class="dk sh"><h2>Client link</h2>
          <div class="lnk"><input readonly value="${esc(j.share_url)}" id="shareUrl" aria-label="Client link"><button class="btn rnd" id="copy" aria-label="Copy link" title="Copy link">${icon('copy')}</button></div>
          <div class="btnrow"><a class="btn wa" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(shareMsg)}">${icon('chat')}Send on WhatsApp</a><button class="btn" id="linkSet">${icon('tune')}Settings</button></div>
          <p class="dn">${on.length ? 'Client can use: ' + on.join(', ') : 'Client can view and select only'}</p>
        </section>
        <section class="dk se ${selected.length ? 'has' : ''}"><h2>${g.submitted_at ? 'Selection received' : 'Album selection'}</h2>
          <p class="big">${n(selected.length)}</p>
          <p class="dn">${g.submitted_at ? `${g.client_name ? 'From ' + esc(g.client_name) + ', ' : ''}${SG.date(g.submitted_at)}${g.client_note ? `<br>“${esc(g.client_note)}”` : ''}` : selected.length ? 'photos selected so far' : 'The couple taps hearts on the link. You see the count here.'}</p>
          ${selected.length ? `<div class="btnrow"><button class="btn pri" id="dlSel">${icon('down')}Download</button><button class="btn rnd" id="moreS" aria-label="More for the selection" aria-haspopup="menu">${icon('more')}</button></div>` : ''}
        </section>
      </div>
      <div id="folders">${SG.folderBar({ media, names: folders.map((f) => f.name), cur: galleryFolder, all: ALL, allLabel: 'All files', mainLabel: 'Without folder', thumb: (m) => (ready(m) ? `api.php?r=thumb&id=${m.id}` : ''),
        add: `<button class="fcard add" id="newFolder">${icon('plus')}<b>New folder</b></button>` })}</div>
      <div class="tabs" ${media.length || folders.length ? '' : 'hidden'}><h2>${galleryFolder ? nice(galleryFolder) : galleryFolder === '' ? 'Without folder' : 'All files'}${galleryFolder ? `<button class="btn rnd sm" id="moreF" aria-label="Folder options" aria-haspopup="menu">${icon('more')}</button>` : ''}</h2><div class="sp"></div>
        ${inScope.length ? `<nav class="pills" aria-label="Show">${tab('all', 'All', inScope.length)}${photos && videos ? tab('photos', 'Photos', photos) + tab('videos', 'Videos', videos) : ''}${tab('selected', 'Selected', scopeSel.length)}</nav><button class="btn ${pickMode ? 'pri' : ''}" id="pickBtn">${pickMode ? 'Done' : 'Choose many'}</button>` : ''}</div>
      ${pickMode ? `<div class="pickbar"><b>${n(picked.size)} chosen</b><button class="btn sm" id="pickAll">All shown</button>${picked.size ? '<button class="btn sm" id="pickNone">Clear</button>' : ''}<span class="sp"></span>
        <button class="btn sm" id="pickDl" ${picked.size ? '' : 'disabled'}>${icon('down')}Download</button><button class="btn sm gold" id="pickMove" ${picked.size ? '' : 'disabled'}>${icon('folder')}Move</button><button class="btn sm danger" id="pickDel" ${picked.size ? '' : 'disabled'}>${icon('trash')}Delete</button></div>` : ''}
      ${shown.length ? `<div class="grid" id="grid">${shown.map(tileHtml).join('')}</div>`
        : `<div class="empty">${galleryFilter === 'selected' ? 'No photos selected yet.' : galleryFolder !== null ? 'This folder is empty. Drop files above to fill it.' : 'Your photos will appear here.'}</div>`}
    </main>`;
    bindNav();

    const $ = (s) => document.getElementById(s);
    const rerender = () => renderGallery(id);
    document.querySelectorAll('[data-f]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); galleryFilter = a.dataset.f; rerender(); }));
    document.querySelectorAll('[data-folder]').forEach((a) => a.addEventListener('click', (e) => {
      e.preventDefault(); galleryFolder = a.dataset.folder === ALL ? null : a.dataset.folder; galleryFilter = 'all'; rerender();
    }));
    $('copy').onclick = () => SG.copy(j.share_url);
    const showQr = () => SG.qr(j.share_url, g.title, state.user.studio.name || state.user.name).catch((e) => toast(e.message, true));
    $('play') && ($('play').onclick = () => SG.slideshow(openable.map(dl), g.title));
    if ($('dlAll')) $('dlAll').onclick = () => SG.downloadMany(inScope.filter(ready).map(dl), galleryFolder ? g.title + ' - ' + galleryFolder.replace(/ \/ /g, ' - ') : g.title);
    if ($('dlSel')) $('dlSel').onclick = () => SG.downloadMany(selected.map(dl), g.title + ' - Selected');
    const rename = () => modal(`<form><h3>Rename gallery</h3><input name="title" required maxlength="60" value="${esc(g.title)}">
      <div class="row-end"><button type="button" class="btn" data-close>Cancel</button><button class="btn pri">Save</button></div></form>`, (d) => {
      d.querySelector('form').addEventListener('submit', async (e) => { e.preventDefault(); try { await api('gallery_rename', { id, title: d.querySelector('input').value }); d.close(); rerender(); } catch (err) { toast(err.message, true); } });
    });
    const delG = async () => {
      if (!confirm(`Delete “${g.title}”? All its photos and videos will also be deleted from cloud storage. This cannot be undone.`)) return;
      try { await api('gallery_delete', { id }); toast('Gallery deleted'); go('#/dashboard'); } catch (err) { toast(err.message, true); }
    };
    const unlock = async () => { await api('gallery_unlock', { id }); toast('Client can change the selection again'); rerender(); };
    $('moreG').onclick = () => menu($('moreG'), [['edit', 'Rename gallery', rename], ['link', 'Open client page', () => window.open(j.share_url, '_blank', 'noopener')], ['qr', 'QR code', showQr], ['trash', 'Delete gallery', delG, 'red']]);
    if ($('moreS')) $('moreS').onclick = () => menu($('moreS'), [['heart', 'Show selected photos', () => { galleryFolder = null; galleryFilter = 'selected'; rerender(); }], ['list', 'File names (.txt)', `api.php?r=selected_txt&id=${g.id}`], ...(g.submitted_at ? [['lock', 'Let the client edit again', unlock]] : [])]);
    const newLink = async () => { if (!confirm('The old link will stop working. Continue?')) return false; await api('gallery_newlink', { id }); toast('New link created'); rerender(); return true; };
    // Everything about the client link in one window
    $('linkSet').onclick = () => modal(`<h3>Client link</h3><div class="sets">
        <label class="switch"><span><b>Download</b><small>The client can save photos and videos</small></span><input type="checkbox" data-set="download" ${g.allow_download ? 'checked' : ''}></label>
        <label class="switch"><span><b>Videos</b><small>Show videos on the link</small></span><input type="checkbox" data-set="video" ${g.show_videos ? 'checked' : ''}></label>
        <label class="switch"><span><b>Selfie search</b><small>${g.face_search ? faceLine(j.faces) : 'Guests find their own photos with a selfie'}</small></span><input type="checkbox" data-set="face" ${g.face_search ? 'checked' : ''}></label></div>
      <div class="btnrow" style="margin-top:20px"><button type="button" class="btn" data-qr>${icon('qr')}QR code</button><button type="button" class="btn" data-new>${icon('link')}Make a new link</button></div>
      <div class="row-end"><button class="btn pri" data-close>Done</button></div>`, (d) => {
      const say = { download: ['Client can download now', 'Client download turned off'], video: ['Client link now shows videos', 'Videos are hidden from the client'], face: ['Clients can find their photos with a selfie', 'Selfie search turned off'] };
      d.querySelectorAll('[data-set]').forEach((c) => (c.onchange = async () => {
        const k = c.dataset.set; c.disabled = true;
        try { await api(`gallery_${k}_toggle`, { id, allow: c.checked ? 1 : 0 }); toast(say[k][c.checked ? 0 : 1]); rerender(); } catch (err) { c.checked = !c.checked; toast(err.message, true); }
        c.disabled = false;
      }));
      d.querySelector('[data-qr]').onclick = () => { d.close(); showQr(); };
      d.querySelector('[data-new]').onclick = async () => { try { if (await newLink()) d.close(); } catch (err) { toast(err.message, true); } };
    });
    FACE.on[id] = g.face_search;
    if (g.face_search && j.faces.todo > 0 && !sending && !UP.files.some((x) => !x.finished)) faceScanGallery(id);

    // ---- folders
    const askName = (title, value, cb) => modal(`<form><h3>${title}</h3><input name="name" required maxlength="80" value="${esc(value)}" placeholder="e.g. Haldi, Mehndi, Wedding, Reception">
      <div class="row-end"><button type="button" class="btn" data-close>Cancel</button><button class="btn pri">Save</button></div></form>`, (d) => {
      const inp = d.querySelector('input'); inp.select();
      d.querySelector('form').addEventListener('submit', async (e) => { e.preventDefault(); try { await cb(inp.value.trim()); d.close(); } catch (err) { toast(err.message, true); } });
    });
    $('newFolder').onclick = () => askName('New folder', '', async (name) => { const r = await api('folder_create', { gallery: id, name }); galleryFolder = r.name; galleryFilter = 'all'; toast('Folder created. Drop photos into it.'); rerender(); });
    const renFolder = () => askName('Rename folder', galleryFolder, async (to) => { const r = await api('folder_rename', { gallery: id, name: galleryFolder, to }); galleryFolder = r.name; rerender(); });
    const delFolder = async () => {
      if (!confirm(`Delete folder “${galleryFolder}”? Its files are NOT deleted, they move back to the main gallery.${folders.some((f) => f.name.startsWith(galleryFolder + ' / ')) ? ' Folders inside it stay as they are.' : ''}`)) return;
      try { await api('folder_delete', { gallery: id, name: galleryFolder }); galleryFolder = null; toast('Folder removed, files kept'); rerender(); } catch (err) { toast(err.message, true); }
    };
    if ($('moreF')) $('moreF').onclick = () => menu($('moreF'), [['edit', 'Rename folder', renFolder], ...(folders.some((f) => f.name === galleryFolder) ? [['trash', 'Delete folder, keep files', delFolder, 'red']] : [])]);
    const moveTo = async (ids, folder) => {
      try { await api('media_move', { gallery: id, ids, folder }); toast(`Moved ${ids.length} file${ids.length > 1 ? 's' : ''} ${folder ? 'to “' + folder + '”' : 'out of the folder'}`); picked.clear(); rerender(); }
      catch (err) { toast(err.message, true); }
    };
    const chooseFolder = (ids) => modal(`<form><h3>Move ${n(ids.length)} file${ids.length > 1 ? 's' : ''} to…</h3>
      <div class="flist">${['', ...folders.map((f) => f.name)].map((f, i) => `<label class="fopt"><input type="radio" name="f" value="${esc(f)}" ${i === 0 && !folders.length ? 'checked' : ''}> ${f ? nice(f) : 'Without folder'}</label>`).join('')}
      <label class="fopt"><input type="radio" name="f" value="${ALL}"> New folder <input name="nf" maxlength="80" placeholder="Folder name" style="margin:0;flex:1"></label></div>
      <div class="row-end"><button type="button" class="btn" data-close>Cancel</button><button class="btn pri">Move</button></div></form>`, (d) => {
      const f = d.querySelector('form');
      f.nf.addEventListener('focus', () => { f.querySelector(`input[value="${ALL}"]`).checked = true; });
      f.addEventListener('submit', async (e) => {
        e.preventDefault();
        const choice = f.querySelector('input[name=f]:checked');
        if (!choice) return toast('Choose a folder', true);
        const dest = choice.value === ALL ? f.nf.value.trim() : choice.value;
        if (choice.value === ALL && !dest) return toast('Type the new folder name', true);
        d.close(); moveTo(ids, dest);
      });
    });

    // ---- select many
    $('pickBtn') && ($('pickBtn').onclick = () => { pickMode = !pickMode; picked.clear(); rerender(); });
    $('pickAll') && ($('pickAll').onclick = () => { shown.forEach((m) => picked.add(m.id)); rerender(); });
    $('pickNone') && ($('pickNone').onclick = () => { picked.clear(); rerender(); });
    $('pickMove') && ($('pickMove').onclick = () => chooseFolder([...picked]));
    $('pickDl') && ($('pickDl').onclick = () => SG.downloadMany(media.filter((m) => picked.has(m.id) && ready(m)).map(dl), g.title + ' - ' + picked.size + ' files'));
    $('pickDel') && ($('pickDel').onclick = async () => {
      if (!confirm(`Delete ${picked.size} file(s) from the website and cloud storage?`)) return;
      let ok = 0;
      for (const mid of [...picked]) { try { await api('media_delete', { id: mid }); ok++; } catch (err) { toast(err.message, true); } }
      toast(`Deleted ${ok} file(s)`); picked.clear(); rerender();
    });

    // ---- drag photos onto a folder chip
    const grid = $('grid');
    if (grid) {
      grid.addEventListener('dragstart', (e) => {
        const t = e.target.closest('.tile'); if (!t) return;
        const mid = Number(t.dataset.id);
        const ids = picked.has(mid) ? [...picked] : [mid];
        e.dataTransfer.setData('application/x-sg-media', JSON.stringify(ids));
        e.dataTransfer.effectAllowed = 'move';
        document.body.classList.add('dragging-media');
      });
      grid.addEventListener('dragend', () => document.body.classList.remove('dragging-media'));
    }
    document.querySelectorAll('[data-drop]').forEach((c) => {
      c.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('application/x-sg-media')) { e.preventDefault(); c.classList.add('over'); } });
      c.addEventListener('dragleave', () => c.classList.remove('over'));
      c.addEventListener('drop', (e) => {
        const raw = e.dataTransfer.getData('application/x-sg-media'); if (!raw) return;
        e.preventDefault(); c.classList.remove('over'); moveTo(JSON.parse(raw), c.dataset.folder);
      });
    });

    if (grid) grid.addEventListener('click', async (e) => {
      const tile = e.target.closest('.tile');
      if (pickMode && tile) { const mid = Number(tile.dataset.id); picked.has(mid) ? picked.delete(mid) : picked.add(mid); return rerender(); }
      const sel = e.target.closest('[data-sel]'), more = e.target.closest('[data-more]'), open = e.target.closest('[data-open]');
      if (sel) {
        try { await api('owner_toggle', { id: Number(sel.dataset.sel) }); rerender(); } catch (err) { toast(err.message, true); }
      } else if (more) {
        const mid = Number(more.dataset.more), m = media.find((x) => x.id === mid);
        menu(more, [...(ready(m) ? [['down', 'Download', `api.php?r=download&id=${mid}`]] : []), ['folder', 'Move to folder', () => chooseFolder([mid])],
          ...(m.is_video || !ready(m) ? [] : [[g.cover_media === mid ? 'check' : 'image', g.cover_media === mid ? 'This is the cover' : 'Use as cover', async () => {
            try { await api('gallery_cover', { id, mid }); toast(state.user.studio.poster ? 'Cover photo set. Client links show your studio poster.' : 'Cover photo set'); rerender(); } catch (err) { toast(err.message, true); }
          }]]),
          ['trash', 'Delete', async () => {
            if (!confirm('Delete this file from the website and cloud storage?')) return;
            try { await api('media_delete', { id: mid }); toast('Deleted'); rerender(); } catch (err) { toast(err.message, true); }
          }, 'red']]);
      } else if (open) {
        e.preventDefault();
        SG.lightbox(openable.map(dl), Number(open.dataset.open), {
          select: async (it) => { const r = await api('owner_toggle', { id: it.id }); it.selected = r.selected; const m = media.find((x) => x.id === it.id); if (m) m.selected = r.selected; },
        });
        document.querySelector('.lb').addEventListener('click', (ev) => { if (ev.target.closest('[data-a=x]') || ev.target.classList.contains('lb')) rerender(); });
      }
    });

    if (canUpload) bindUploadInputs(id, j.chunk_size, target);
    if (uploadNext) { uploadNext = false; $('files')?.click(); }
    if (sending) refreshGallerySoon(id, 5000);
  }

  // ------------------------------------------------------------------ find my photo: scan faces
  // Runs in this browser: photos just uploaded are scanned from the file on your computer (no extra download);
  // older photos are fetched once in mid size. Only face prints (numbers) are saved, never face pictures.
  const FACE_VER = '202612122118';
  const FACE = { q: [], queued: new Set(), running: false, done: 0, total: 0, on: {}, pill: null, broken: false };
  function faceLine(fs) {
    if (!fs) return '';
    if (!fs.scanned && !fs.todo) return 'Clients can take a selfie to find their photos.';
    return `${n(fs.scanned)} photos scanned · ${n(fs.faces)} faces found${fs.todo ? ` · ${n(fs.todo)} to scan` : ''}`;
  }
  function facePill() {
    if (!FACE.pill || !document.body.contains(FACE.pill)) { FACE.pill = document.createElement('div'); FACE.pill.className = 'facepill'; document.body.appendChild(FACE.pill); }
    FACE.pill.textContent = FACE.done < FACE.total ? `Scanning faces for selfie search, ${n(FACE.done)} of ${n(FACE.total)}` : `Face scan done, ${n(FACE.total)} photos`;
    if (FACE.done >= FACE.total) setTimeout(() => { if (!FACE.running && FACE.pill) { FACE.pill.remove(); FACE.pill = null; } }, 4000);
  }
  function faceAdd(item) {
    if (FACE.broken || FACE.queued.has(item.id)) return;
    FACE.queued.add(item.id); FACE.q.push(item); FACE.total++;
    faceRun();
  }
  async function faceScanGallery(galleryId) {
    if (FACE.broken) return;
    try { const r = await api('face_todo', { gallery: galleryId }, { method: 'GET' }); r.ids.forEach((id) => faceAdd({ id, blob: null, galleryId })); } catch {}
  }
  async function faceRun() {
    if (FACE.running) return;
    FACE.running = true;
    let mod;
    try { mod = await import(new URL('assets/faces.js?v=' + FACE_VER, location.href).href); facePill(); await mod.load(); }
    catch (err) { FACE.broken = true; FACE.running = false; if (FACE.pill) FACE.pill.remove(); toast('Face scan could not start in this browser: ' + err.message, true); return; }
    const touched = new Set();
    while (FACE.q.length) {
      const it = FACE.q.shift();
      // keep uploads first: wait while many parts are on their way
      while (UP.reqs >= UP.MAXREQ) await new Promise((r) => setTimeout(r, 400));
      let prints = null;
      try {
        if (it.blob) { try { prints = await mod.facePrints(it.blob); } catch { prints = null; } }
        if (prints === null) {
          const res = await fetch('api.php?r=face_src&id=' + it.id, { credentials: 'same-origin' });
          if (!res.ok) throw new Error('photo not ready');
          prints = await mod.facePrints(await res.blob());
        }
        await api('face_save', { id: it.id, faces: prints });
        touched.add(it.galleryId);
      } catch { FACE.queued.delete(it.id); /* tried again next time the gallery opens */ }
      FACE.done++; facePill();
    }
    FACE.running = false; facePill();
    for (const gid of touched) if (location.hash === '#/g/' + gid) refreshGallerySoon(gid, 800);
  }

  // ------------------------------------------------------------------ uploads
  // Files are cut into parts and up to 6 parts travel at the same time (several files, or several parts of one
  // big video). The queue lives outside the page, so uploads keep going while you switch folders or galleries.
  const RAW_EXT = /\.(heic|heif|cr2|cr3|nef|arw|dng|raf|orf|rw2)$/i;
  const isMedia = (f) => !f.name.startsWith('.') && (/^(image|video)\//.test(f.type) || RAW_EXT.test(f.name) || /\.(mp4|m4v|mov|avi|mts|m2ts|3gp|mkv|wmv|jpe?g|png|tiff?)$/i.test(f.name));
  const guessType = (name) => /\.(mp4|m4v)$/i.test(name) ? 'video/mp4' : /\.mov$/i.test(name) ? 'video/quicktime' : /\.(mts|m2ts)$/i.test(name) ? 'video/mp2t'
    : /\.(avi|mkv|wmv|3gp)$/i.test(name) ? 'video/x-msvideo' : /\.(jpe?g)$/i.test(name) ? 'image/jpeg' : /\.png$/i.test(name) ? 'image/png' : RAW_EXT.test(name) ? 'image/x-raw' : 'application/octet-stream';
  const joinFolder = (a, b) => [a, b].filter(Boolean).join(' / ');

  const UP = { files: [], active: [], reqs: 0, MAXREQ: 6, MAXFILES: 4, sent: 0, total: 0, done: 0, failed: 0, t0: 0, sentAt: [], panel: null };

  function upPanel() {
    if (UP.panel && document.body.contains(UP.panel)) return UP.panel;
    const p = document.createElement('div'); p.id = 'upq';
    p.innerHTML = `<div class="uph"><b id="upTitle">Uploading…</b><span class="sp"></span><span id="upSpeed" class="muted"></span><button id="upMin" title="Show or hide the list" aria-label="Show or hide the list">${icon('list')}</button><button id="upClose" title="Close" aria-label="Close" hidden>${icon('close')}</button></div>
      <div class="bar"><i id="upBar"></i></div><div class="upl" id="upList"></div>`;
    document.body.appendChild(p);
    p.querySelector('#upMin').onclick = () => p.classList.toggle('min');
    p.querySelector('#upClose').onclick = () => { p.remove(); UP.panel = null; UP.files = []; UP.sent = UP.total = UP.done = UP.failed = 0; };
    UP.panel = p; return p;
  }
  function upStatus() {
    const p = upPanel();
    const left = UP.files.filter((f) => !f.finished).length;
    p.querySelector('#upTitle').textContent = left ? `${n(UP.done)} of ${n(UP.files.length)} uploaded` : `${n(UP.done)} uploaded${UP.failed ? `, ${n(UP.failed)} failed` : ''}`;
    p.querySelector('#upBar').style.width = (UP.total ? Math.round((UP.sent / UP.total) * 100) : 0) + '%';
    const now = Date.now(); UP.sentAt = UP.sentAt.filter((x) => now - x[0] < 5000);
    const win = UP.sentAt.reduce((s, x) => s + x[1], 0) / 5;
    p.querySelector('#upSpeed').textContent = left && win ? SG.bytes(win) + '/s' : '';
    p.querySelector('#upClose').hidden = !!left;
    SG.native('busy', UP.done + UP.failed, UP.files.length);   // the app keeps working in the background while files are sent
    window.onbeforeunload = left && !SG.app ? () => 'Uploads are still running' : null;
  }

  async function enqueue(galleryId, chunkSize, items, skipDup) {
    let skipped = 0, dups = 0;
    items = items.filter(({ file }) => isMedia(file) || (skipped++, false));
    if (skipDup && items.length) {
      const key = (f) => f.name.toLowerCase() + '|' + f.size;
      const seen = new Set(UP.files.filter((x) => x.galleryId === galleryId && !x.failedOut).map((x) => key(x.file)));
      items = items.filter(({ file }) => { const k = key(file); if (seen.has(k)) { dups++; return false; } seen.add(k); return true; });
      try {
        const r = await api('upload_check', { gallery: galleryId, files: items.map(({ file }) => ({ name: file.name, size: file.size })) });
        const d = new Set(r.duplicates); dups += d.size;
        items = items.filter((_, i) => !d.has(i));
      } catch (err) { toast('Could not check for repeated files: ' + err.message, true); }
    }
    if (dups) toast(`${count(dups, 'file')} already here, skipped`);
    if (!items.length) { if (skipped) toast(`${skipped} file(s) skipped — only photos and videos can be uploaded`, true); return; }
    const list = upPanel().querySelector('#upList');
    for (const { file, folder } of items) {
      const parts = Math.max(1, Math.ceil(file.size / chunkSize));
      const row = document.createElement('div'); row.className = 'pi';
      row.innerHTML = `<span title="${esc((folder ? folder + ' / ' : '') + file.name)}">${folder ? '<small class="muted">' + esc(folder) + ' / </small>' : ''}${esc(file.name)}</span><div class="bar"><i></i></div><span class="st">Waiting</span>`;
      list.appendChild(row);
      UP.files.push({ file, folder, galleryId, chunkSize, parts, next: 0, inflight: 0, got: 0, loaded: new Array(parts).fill(0), finished: false, row,
        uploadId: [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('') });
      UP.total += file.size;
    }
    if (skipped) toast(`${skipped} file(s) skipped — only photos and videos can be uploaded`, true);
    upStatus(); pump();
  }

  function pump() {
    for (;;) {
      if (UP.reqs >= UP.MAXREQ) return;
      UP.active = UP.active.filter((f) => !f.finished);
      let f = UP.active.find((x) => x.next < x.parts);
      if (!f) {
        if (UP.active.length >= UP.MAXFILES) return;
        f = UP.files.find((x) => !x.finished && !x.started);
        if (!f) return;
        f.started = true; UP.active.push(f);
        f.row.querySelector('.st').textContent = '0%';
      }
      sendPart(f, f.next++);
    }
  }

  function xhrPart(fd, onProgress) {
    return new Promise((resolve, reject) => {
      const x = new XMLHttpRequest();
      x.open('POST', 'api.php?r=upload_chunk');
      x.setRequestHeader('X-CSRF', SG.csrf);
      x.timeout = 15 * 60 * 1000;
      x.upload.onprogress = (e) => onProgress(e.loaded);
      x.onload = () => {
        let j = null; try { j = JSON.parse(x.responseText); } catch {}
        if (j && j.ok) return resolve(j);
        if (j) return reject(Object.assign(new Error(j.error || 'Upload failed'), { code: j.code, status: x.status }));
        reject(Object.assign(new Error('Server busy (HTTP ' + x.status + ')'), { code: 'NET' }));
      };
      x.onerror = x.ontimeout = () => reject(Object.assign(new Error('Network problem. Please check your internet.'), { code: 'NET' }));
      x.send(fd);
    });
  }

  async function sendPart(f, i) {
    UP.reqs++; f.inflight++;
    const st = f.row.querySelector('.st'), bar = f.row.querySelector('i');
    const start = i * f.chunkSize, blob = f.file.slice(start, Math.min(f.file.size, start + f.chunkSize));
    let tries = 0;
    try {
      for (;;) {
        const fd = new FormData();
        Object.entries({ gallery: f.galleryId, upload_id: f.uploadId, index: i, total: f.parts, name: f.file.name, size: f.file.size, type: f.file.type || guessType(f.file.name), folder: f.folder })
          .forEach(([k, v]) => fd.append(k, v));
        fd.append('chunk', blob, 'chunk');
        try {
          const r = await xhrPart(fd, (loaded) => {
            const d = loaded - f.loaded[i]; f.loaded[i] = loaded; UP.sent += d; UP.sentAt.push([Date.now(), d]);
            const p = Math.min(99, Math.round((f.loaded.reduce((a, b) => a + b, 0) / f.file.size) * 100));
            bar.style.width = p + '%'; st.textContent = p + '%';
          });
          f.got++;
          if (r.done) { f.mediaId = r.id; finish(f, true); }
          else if (f.got === f.parts && !f.finished) { st.textContent = 'Joining…'; }
          break;
        } catch (err) {
          UP.sent -= f.loaded[i]; f.loaded[i] = 0;
          while (err.code === 'NET' && !navigator.onLine) { st.textContent = 'Waiting for internet'; await new Promise((r) => setTimeout(r, 2000)); }
          // A weak or changing network gets about four minutes, a server fault five tries
          const net = err.code === 'NET';
          if ((net || err.status >= 500 && err.status !== 502) && ++tries < (net ? 20 : 5)) { st.textContent = 'Retrying…'; await new Promise((r) => setTimeout(r, Math.min(15000, 1500 * tries))); continue; }
          throw err;
        }
      }
    } catch (err) {
      finish(f, false, err.message);
    } finally {
      UP.reqs--; f.inflight--;
      if (!f.finished && f.got === f.parts && f.inflight === 0) finish(f, false, 'Upload did not complete. Please upload this file again.');
      upStatus(); pump();
    }
  }

  function finish(f, ok, msg = '') {
    if (f.finished) return;
    f.finished = true;
    const st = f.row.querySelector('.st'), bar = f.row.querySelector('i');
    bar.style.width = '100%';
    if (ok) { UP.done++; bar.className = 'ok'; st.textContent = 'Done'; st.className = 'st ok'; f.row.classList.add('done'); }
    else {
      UP.failed++; f.failedOut = true; f.next = f.parts; bar.className = 'bad'; st.textContent = 'Failed'; st.className = 'st bad'; f.row.title = msg;
      toast(f.file.name + ': ' + msg, true);
    }
    UP.sent += f.file.size - f.loaded.reduce((a, b) => a + b, 0); f.loaded.fill(0); f.loaded[0] = f.file.size;
    upStatus();
    if (ok && location.hash === '#/g/' + f.galleryId) refreshGallerySoon(f.galleryId, 1500);
    if (ok && f.mediaId && FACE.on[f.galleryId] !== false && /^image\//.test(f.file.type || guessType(f.file.name)) && !RAW_EXT.test(f.file.name)) faceAdd({ id: f.mediaId, blob: f.file, galleryId: f.galleryId });
  }

  // Walk dropped folders (Chrome, Edge, Safari, Firefox) and keep each file's folder path
  async function droppedItems(dt) {
    const entries = [...(dt.items || [])].filter((i) => i.kind === 'file').map((i) => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean);
    if (!entries.length) return [...dt.files].map((file) => ({ file, dir: '' }));
    const out = [];
    const walk = async (entry, path) => {
      if (entry.isFile) { try { out.push({ file: await new Promise((res, rej) => entry.file(res, rej)), dir: path }); } catch {} return; }
      if (!entry.isDirectory) return;
      const sub = path ? path + '/' + entry.name : entry.name, reader = entry.createReader();
      for (;;) { const batch = await new Promise((res, rej) => reader.readEntries(res, rej)); if (!batch.length) break; for (const e of batch) await walk(e, sub); }
    };
    for (const e of entries) await walk(e, '');
    return out;
  }

  function bindUploadInputs(galleryId, chunkSize, target) {
    const drop = document.getElementById('drop'), input = document.getElementById('files'), dirs = document.getElementById('dirs');
    const skip = document.getElementById('skipDup');
    skip.onchange = () => localStorage.setItem('sg_skip_dup', skip.checked ? '1' : '0');
    const add = (list) => enqueue(galleryId, chunkSize, list.map(({ file, dir }) => ({ file, folder: joinFolder(target, dir) })), skip.checked);
    input.onchange = () => { add([...input.files].map((file) => ({ file, dir: '' }))); input.value = ''; };
    if (SG.app) { // the app opens Android's folder window and tells the folder of each file
      dirs.removeAttribute('webkitdirectory'); dirs.onclick = () => SG.native('folder');
      dirs.onchange = () => { let p = []; try { p = JSON.parse(SG.native('paths') || '[]'); } catch {} add([...dirs.files].map((file, i) => ({ file, dir: p[i] || '' }))); dirs.value = ''; };
    } else dirs.onchange = () => { add([...dirs.files].map((file) => ({ file, dir: (file.webkitRelativePath || '').split('/').slice(0, -1).join('/') }))); dirs.value = ''; };
    const isFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
    ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { if (!isFiles(e)) return; e.preventDefault(); drop.classList.add('over'); }));
    ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, () => drop.classList.remove('over')));
    drop.addEventListener('drop', async (e) => {
      if (!isFiles(e)) return;
      e.preventDefault();
      const items = await droppedItems(e.dataTransfer);
      if (!items.length) return toast('No files found in what you dropped', true);
      add(items);
    });
  }

  // ------------------------------------------------------------------ selections overview
  async function renderSelections() {
    const j = await api('dashboard');
    state.user = j.user;
    const rows = j.galleries;
    const got = rows.filter((g) => g.submitted_at).length;
    rows.sort((a, b) => (+b.submitted_at || 0) - (+a.submitted_at || 0) || b.sel_count - a.sel_count);
    $app.innerHTML = nav('s') + band({ title: 'Album selections', sub: got ? `${count(got, 'selection')} received. Download only the chosen photos.` : 'When a couple submits their hearts, the list comes here.' }) + `<main class="wrap">${expiryBanner()}
      ${rows.length ? `<div class="rows">${rows.map((g) => `<article class="row"><a class="rpic" href="#/g/${g.id}" data-sel="${g.id}" tabindex="-1" aria-hidden="true">${g.cover_id ? `<img loading="lazy" src="api.php?r=thumb&id=${g.cover_id}" alt="">` : icon('image')}</a>
        <div class="rt"><h2><a href="#/g/${g.id}" data-sel="${g.id}">${esc(g.title)}</a></h2><p>${g.submitted_at ? `${g.client_name ? 'From ' + esc(g.client_name) + ', ' : ''}${SG.date(g.submitted_at)}` : +g.sel_count ? 'Still choosing' : 'Waiting for the client'}${g.client_note ? `<br>“${esc(g.client_note)}”` : ''}</p></div>
        <p class="rn"><b>${n(g.sel_count)}</b> of ${n(g.media_count)}</p>
        <div class="btnrow">${+g.sel_count ? `<button class="btn ${g.submitted_at ? 'pri' : ''}" data-dlsel="${g.id}">${icon('down')}Download</button><a class="btn" href="api.php?r=selected_txt&id=${g.id}">${icon('list')}File names</a>` : `<a class="btn" href="#/g/${g.id}">Open gallery</a>`}</div></article>`).join('')}</div>` : '<div class="empty">No galleries yet. <a href="#/dashboard">Make the first one</a>.</div>'}</main>`;
    bindNav();
    document.querySelectorAll('[data-sel]').forEach((a) => a.addEventListener('click', () => { galleryFilter = 'selected'; }));
    document.querySelectorAll('[data-dlsel]').forEach((b) => b.addEventListener('click', async () => {
      try {
        const g = await SG.busy(b, () => api('gallery', { id: b.dataset.dlsel }));
        const sel = g.media.filter((m) => m.selected && m.state === 'ready').map((m) => ({ ...m, download: `api.php?r=download&id=${m.id}` }));
        SG.downloadMany(sel, g.gallery.title + ' - Selected');
      } catch (err) { toast(err.message, true); }
    }));
  }

  // ------------------------------------------------------------------ enquiries sent from client galleries
  async function renderEnquiries() {
    const list = (await api('enquiries')).enquiries;
    state.user.new_enquiries = 0;
    const fresh = list.filter((q) => !+q.seen).length;
    $app.innerHTML = nav('e') + band({ title: 'Enquiries', sub: fresh ? `${n(fresh)} new. People who saw your work and want to book you.` : 'People who saw your gallery or website and want to book you.' }) + `<main class="wrap">${expiryBanner()}
      ${list.length ? `<div class="rows">${list.map((q) => `<article class="row enq"><div class="rd">${q.event_date ? `<b>${new Date(q.event_date).getDate()}</b>${new Date(q.event_date).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}` : '<b>?</b>No date'}</div>
        <div class="rt"><h2>${esc(q.name)}${+q.seen ? '' : ' <span class="chip sel">New</span>'}</h2><p><b>${esc(q.event || 'Function not given')}</b>${q.message ? '. ' + esc(q.message) : ''}</p><p class="small">${esc(q.phone)} · saw ${esc(q.gallery_title)} · ${SG.date(+q.created_at)}</p></div>
        <div class="btnrow"><a class="btn wa" target="_blank" rel="noopener" href="${esc(SG.waLink(q.phone, `Hello ${q.name}, thank you for your enquiry.`))}">${icon('chat')}WhatsApp</a><a class="btn" href="tel:${esc(q.phone)}">${icon('phone')}Call</a><button class="btn rnd" data-x="${q.id}" aria-label="Delete enquiry" title="Delete">${icon('trash')}</button></div></article>`).join('')}</div>`
        : `<div class="empty">No enquiries yet. ${state.user.studio.enquiry_on ? 'Your galleries show a “Book this studio” button at the bottom.' : 'The enquiry button is off. Turn it on in <a href="#/account">My profile</a>.'}</div>`}</main>`;
    bindNav();
    document.querySelectorAll('[data-x]').forEach((b) => (b.onclick = async () => { if (!confirm('Delete this enquiry?')) return; try { await api('enquiry_delete', { id: Number(b.dataset.x) }); renderEnquiries(); } catch (err) { toast(err.message, true); } }));
  }

  // ------------------------------------------------------------------ plans & payment
  async function renderPlan() {
    const [pl, pays, info] = await Promise.all([api('plans'), api('my_payments'), api('pay_info')]);
    await loadMe();
    const u = state.user;
    const manual = info.mode === 'manual';
    const pending = pays.payments.filter((p) => p.status === 'pending');
    const per = (d) => d === 30 ? 'month' : (d === 365 || d === 366) ? 'year' : d + ' days';
    const monthly = pl.plans.find((p) => p.days === 30);
    const save = (p) => (monthly && p.days >= 360) ? Math.max(0, Math.round(monthly.price_paise * 12 * p.days / 365) - p.price_paise) : 0;
    const stChip = (p) => p.status === 'paid' ? '<span class="chip ok">Paid</span>' : p.status === 'pending' ? '<span class="chip wait">Waiting for approval</span>'
      : `<span class="chip sel" title="${esc(p.reject_reason || '')}">Rejected${p.reject_reason ? ': ' + esc(p.reject_reason) : ''}</span>`;
    const what = u.trial ? 'free trial' : esc(u.plan_name || 'plan');
    const line = u.role === 'admin' ? 'You are the admin, no plan needed.' : u.plan_active ? `Your ${what} is active till <b>${SG.date(u.plan_expires_at)}</b>. New days are added to what is left.`
      : u.plan_expires_at ? `Your ${what} ended on <b>${SG.date(u.plan_expires_at)}</b>. Uploads and client links are paused.` : 'Choose a plan to start uploading.';
    const canPay = manual ? info.upi_id || info.has_qr : state.site.payments_ready;
    $app.innerHTML = nav('p') + band({ title: 'Your plan', sub: line }) + `<main class="wrap">
      ${u.role !== 'admin' && planDaysLeft() !== null && planDaysLeft() <= 7 && keepLine() ? `<div class="flash warn"><span>${keepLine()}</span></div>` : ''}
      ${pending.length ? `<div class="flash ok">Your <b>${esc(pending[0].plan_name)}</b> request${pending[0].utr ? ` (UTR <b>${esc(pending[0].utr)}</b>)` : ''} is <b>waiting for approval</b>. The plan starts as soon as it is approved.</div>` : ''}
      ${canPay ? '' : '<div class="flash warn">Payment details are not set up yet. Please contact the admin to activate your plan.</div>'}
      <div class="plans">${pl.plans.map((p) => { const yr = p.days >= 360; return `<div class="plan ${yr ? 'best' : ''}">
          <h2>${esc(p.name)}${yr && save(p) ? '<span class="chip">Best price</span>' : ''}</h2>
          ${p.mrp_paise || p.offer_label ? `<p class="offer">${p.mrp_paise ? `<s>${SG.rupees(p.mrp_paise)}</s> <b>${Math.round((1 - p.price_paise / p.mrp_paise) * 100)}% off</b>` : ''}${p.offer_label ? ` ${esc(p.offer_label)}` : ''}</p>` : ''}
          <div class="price">${SG.rupees(p.price_paise)}</div><p>for ${per(p.days) === 'month' ? '30 days' : per(p.days) === 'year' ? '1 year' : per(p.days)}${save(p) ? `. ${SG.rupees(save(p))} less than paying monthly` : ''}</p>
          <ul>${[`${esc(p.storage)} storage`, 'Unlimited photos and videos', 'Album selection and client links', 'Original downloads', ...(p.description ? [esc(p.description)] : [])].map((x) => `<li>${icon('check')}${x}</li>`).join('')}</ul>
          <button class="btn big ${yr ? 'gold' : 'pri'}" data-buy="${p.id}" ${canPay ? '' : 'disabled'}>${u.plan_active && !u.trial ? 'Add' : 'Choose'} ${per(p.days) === 'month' ? 'monthly' : per(p.days) === 'year' ? 'yearly' : esc(p.name)}</button>
        </div>`; }).join('')}</div>
      ${pays.payments.length ? `<h2 class="hh">Payment history</h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Plan</th><th>Amount</th><th>Status</th><th>Reference</th></tr></thead><tbody>
        ${pays.payments.map((p) => `<tr><td>${SG.dateTime(p.paid_at || p.created_at)}</td><td>${esc(p.plan_name)}</td><td>${SG.rupees(p.amount_paise)}</td><td>${stChip(p)}</td><td class="sub2">${esc(p.utr ? 'UTR ' + p.utr : (p.payment_id || (p.source === 'upi' ? 'UPI' : p.source)))}</td></tr>`).join('')}
      </tbody></table></div>` : ''}
    </main>`;
    bindNav();
    document.querySelectorAll('[data-buy]').forEach((b) => b.addEventListener('click', () => {
      const plan = pl.plans.find((p) => p.id === Number(b.dataset.buy));
      manual ? payManual(plan, info) : buy(plan.id, b);
    }));
  }

  // UPI scanner: show QR / UPI ID, then the user sends the transaction ID (UTR) and a screenshot for approval
  function payManual(plan, info) {
    const amt = (plan.price_paise / 100).toFixed(2);
    const upiLink = info.upi_id ? `upi://pay?pa=${encodeURIComponent(info.upi_id)}&pn=${encodeURIComponent(info.upi_name)}&am=${amt}&cu=INR&tn=${encodeURIComponent(plan.name + ' - ' + state.user.email)}` : '';
    modal(`<form><h3>Pay ${SG.rupees(plan.price_paise)}</h3><p class="sub">${esc(plan.name)}</p>
      <div class="upibox">
        ${info.has_qr ? `<img src="api.php?r=upi_qr&v=${Date.now()}" alt="UPI QR" class="upiqr">` : ''}
        <div><p><b>1.</b> Scan the QR with any UPI app (PhonePe, Google Pay, Paytm…)${info.upi_id ? ' or pay to this UPI ID' : ''}.</p>
          ${info.upi_id ? `<div class="copybox" style="margin:8px 0"><input readonly value="${esc(info.upi_id)}"><button type="button" class="btn sm" id="cpUpi">Copy</button></div>
          <a class="btn sm gold mobile-only" href="${esc(upiLink)}">Open UPI app</a>` : ''}
          <p style="margin-top:8px">Amount: <b>${SG.rupees(plan.price_paise)}</b> · Name: <b>${esc(info.upi_name)}</b></p></div>
      </div>
      <p style="margin-top:14px"><b>2.</b> After paying, press the button below. The admin checks the payment and starts your plan.</p>
      <label>UPI transaction ID / UTR number <span class="muted">(optional, makes approval faster)</span></label><input name="utr" maxlength="40" placeholder="e.g. 412345678901" inputmode="text" autocomplete="off">
      <label>Payment screenshot <span class="muted">(optional)</span></label><input name="proof" type="file" accept="image/*">
      <div class="row-end"><button type="button" class="btn" data-close>Cancel</button><button class="btn gold">I have paid, send for approval</button></div></form>`, (d) => {
      const f = d.querySelector('form');
      const cp = d.querySelector('#cpUpi'); if (cp) cp.onclick = () => SG.copy(info.upi_id);
      f.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(); fd.append('plan_id', plan.id); fd.append('utr', f.utr.value);
        if (f.proof.files[0]) fd.append('proof', f.proof.files[0]);
        try { const r = await SG.busy(f.querySelector('.row-end .gold'), () => api('pay_manual_submit', fd)); d.close(); toast(r.message); renderPlan(); }
        catch (err) { toast(err.message, true); }
      });
    });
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
        theme: { color: '#5a0f2c' },
        handler: async (resp) => {
          try { await api('pay_verify', resp); await loadMe(); toast('Payment successful. Your plan is active.'); renderPlan(); }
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
    const st = u.studio;
    $app.innerHTML = nav('a') + band({ title: 'My profile', sub: 'Your name, studio and number. All client links update at once.' }) + `<main class="wrap prof">${expiryBanner()}${SG.app ? `${appAccount()}<div class="alist"><a href="#/website">${icon('camera')}My website</a>${state.site.support_whatsapp ? `<a href="${SG.waLink(state.site.support_whatsapp, 'Hello, I need help with the Studio Gallery app.')}">${icon('chat')}Help on WhatsApp</a>` : ''}<a href="privacy">${icon('lock')}Privacy policy</a><button type="button" id="logout">${icon('out')}Log out</button></div>` : ''}
      <form id="sf"><section class="panel pa"><h4>Your details</h4>
        <label for="pName">Your name</label><input id="pName" name="name" required maxlength="80" autocomplete="name" value="${esc(u.name)}">
        <label for="pStudio">Studio name</label><input id="pStudio" name="studio_name" maxlength="60" autocomplete="organization" value="${esc(st.name)}" placeholder="${esc(u.name)}">
        <label for="pPhone">Mobile number</label><input id="pPhone" name="phone" type="tel" maxlength="20" autocomplete="tel" value="${esc(u.phone)}" ${u.phone ? 'required' : ''}>
        <label for="pEmail">Email (login)</label><input id="pEmail" value="${esc(u.email)}" disabled>
        <p class="hint">To change your login email, please contact the admin.</p>
        <label for="pLogo">Studio logo or photo (JPG, PNG or WEBP, up to 2 MB)</label><div class="logorow">${st.logo ? `<img src="api.php?r=studio_logo&v=${st.logo}" alt="Your logo">` : ''}<input id="pLogo" type="file" name="logo" accept="image/png,image/jpeg,image/webp"></div>
        ${st.logo ? '<label class="switch"><input type="checkbox" name="remove_logo" value="1"> Remove this logo</label>' : ''}</section>
      <section class="panel pb"><h4>Your poster</h4>
        <p class="sub">Shown at the top of every client link. A wide poster looks best, for example 1920 × 700. The whole poster is shown, nothing is cut.</p>
        <div id="pposter"></div>
        <label for="pPoster">Choose poster (JPG, PNG or WEBP)</label><input id="pPoster" type="file" name="poster" accept="image/png,image/jpeg,image/webp">
        ${st.poster ? '<label class="switch"><input type="checkbox" name="remove_poster" value="1"> Remove this poster</label>' : ''}
        <div class="row-end"><button class="btn pri">Save poster</button></div></section>
      <section class="panel pc"><h4>What clients see on your links</h4>
        <div class="pcard" id="pcard" aria-live="polite"></div>
        <label class="switch"><input type="checkbox" name="show_email" value="1" ${st.show_email ? 'checked' : ''}> Show my email</label>
        <label class="switch"><input type="checkbox" name="show_phone" value="1" ${st.show_phone ? 'checked' : ''}> Show my number (with a WhatsApp button)</label>
        <label class="switch"><input type="checkbox" name="enquiry_on" value="1" ${st.enquiry_on ? 'checked' : ''}> Show “Book this studio”</label>
        <label for="pAlt">Different number for clients (optional)</label><input id="pAlt" name="studio_phone" type="tel" maxlength="20" value="${esc(st.phone)}" placeholder="Leave empty to use your mobile number">
        <label for="pInsta">Instagram (optional)</label><input id="pInsta" name="studio_insta" maxlength="120" value="${esc(st.insta)}" placeholder="yourstudio">
        <div class="row-end"><button class="btn pri">Save profile</button></div></section></form>
      <section class="panel"><h4>Change password</h4><form id="cp">
        <label>Current password</label><input type="password" name="current" required autocomplete="current-password">
        <label>New password</label><input type="password" name="new" required minlength="8" autocomplete="new-password">
        <label>Confirm new password</label><input type="password" name="new2" required minlength="8" autocomplete="new-password"><label class="showpw"><input type="checkbox" data-showpw> Show password</label>
        <div class="row-end"><button class="btn pri">Change password</button></div></form></section>
      ${u.role === 'admin' ? '' : '<section class="panel"><h4>Delete account</h4><p class="sub">Deletes your account, galleries, photos, videos and client links. This cannot be undone.</p><div class="row-end"><button class="btn danger" id="delAcc">Delete account</button></div></section>'}</main>`;
    bindNav();
    const cp = document.getElementById('cp');
    document.getElementById('delAcc')?.addEventListener('click', () => modal(`<h3>Delete account</h3><p class="sub">Every gallery, photo and video is deleted for ever, and all client links stop. Download what you need first.</p>
      <form><label for="daP">Your password</label><input id="daP" type="password" name="password" required autocomplete="current-password"><label for="daC">Type DELETE</label><input id="daC" name="confirm" required autocomplete="off" pattern="DELETE">
      <div class="row-end"><button type="button" class="btn" data-close>Cancel</button><button class="btn danger-solid">Delete for ever</button></div></form>`, (d) => d.querySelector('form').addEventListener('submit', async (e) => {
      e.preventDefault(); try { const r = await SG.busy(d.querySelector('.danger-solid'), () => api('account_delete', SG.formData(e.target))); d.close(); toast(r.message); setTimeout(() => (SG.app ? location.reload() : location.replace('./')), 1500); } catch (err) { toast(err.message, true); }
    })));
    const sf = document.getElementById('sf');
    sf.addEventListener('submit', async (e) => { e.preventDefault(); try { const r = await SG.busy(e.submitter || sf.querySelector('.pri'), async () => {
      const d = new FormData(sf), p = sf.elements.poster.files[0];
      if (p) d.set('poster', await SG.shrink(p, 2000)); return api('studio_save', d);
    }); toast(r.message); renderAccount(); } catch (err) { toast(err.message, true); } });
    // Live copy of the card on the client page
    let logoUrl = st.logo ? 'api.php?r=studio_logo&v=' + st.logo : '';
    const card = () => {
      const f = sf.elements, name = f.name.value.trim(), studio = f.studio_name.value.trim();
      const bits = [studio && studio !== name ? name : '', f.show_email.checked ? u.email : '', f.show_phone.checked ? f.studio_phone.value.trim() || f.phone.value.trim() : ''].filter(Boolean);
      const src = f.remove_logo?.checked && !f.logo.files.length ? '' : logoUrl;
      document.getElementById('pcard').innerHTML = `${src ? `<img src="${esc(src)}" alt="">` : `<span class="savatar">${esc(SG.initials(studio || name))}</span>`}<div><b>${esc(studio || name)}</b>${bits.map((b) => `<span>${esc(b)}</span>`).join('')}</div>`;
    };
    let posterUrl = st.poster ? 'api.php?r=studio_poster&v=' + st.poster : '';
    const poster = () => {
      const f = sf.elements, src = f.remove_poster?.checked && !f.poster.files.length ? '' : posterUrl;
      document.getElementById('pposter').innerHTML = src ? `<div class="cposter"><img src="${esc(src)}" alt=""><img src="${esc(src)}" alt="Your poster"></div>` : '<div class="noposter">No poster yet</div>';
    };
    sf.elements.poster.addEventListener('change', () => { const f = sf.elements.poster.files[0]; posterUrl = f ? URL.createObjectURL(f) : st.poster ? 'api.php?r=studio_poster&v=' + st.poster : ''; poster(); });
    sf.elements.remove_poster?.addEventListener('change', poster);
    poster();
    sf.addEventListener('input', card);
    sf.elements.logo.addEventListener('change', () => { const f = sf.elements.logo.files[0]; logoUrl = f ? URL.createObjectURL(f) : st.logo ? 'api.php?r=studio_logo&v=' + st.logo : ''; card(); });
    card();
    cp.addEventListener('submit', async (e) => {
      e.preventDefault(); const d = SG.formData(cp);
      if (d.new !== d.new2) return toast('New passwords are not the same.', true);
      try { const r = await SG.busy(cp.querySelector('button'), () => api('change_password', d)); toast(r.message); cp.reset(); } catch (err) { toast(err.message, true); }
    });
  }
})();

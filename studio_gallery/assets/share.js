// Client page (share.html?t=TOKEN): view, select for print, download, submit.
(() => {
  const { api, esc, toast } = SG;
  const $app = document.getElementById('app');
  const token = new URLSearchParams(location.search).get('t') || '';
  let data, mine = false, folder = null;   // folder: null = all photos
  let faceIds = null;                       // Find my photos result (ids, best match first)

  const q = (m, what) => `api.php?r=${what}&id=${m.id}&t=${encodeURIComponent(token)}`;
  const item = (m) => ({ ...m, thumb: q(m, 'thumb'), view: q(m, 'view'), download: data.gallery.allow_download ? q(m, 'download') : '' });

  async function load() {
    try { data = await api('share', { t: token }, { method: 'GET' }); render(); }
    catch (e) { $app.innerHTML = `<main class="wrap narrow"><h1>${e.code === "PAUSED" ? "Gallery paused" : "Link not valid"}</h1><p class="sub" style="margin-top:10px">${esc(e.message)}</p></main>`; }
  }

  function render() {
    const g = data.gallery, media = data.media;
    const sel = media.filter((m) => m.selected);
    const cover = media.find((m) => m.id === g.cover_media && !m.is_video) || media.find((m) => !m.is_video);
    const st = data.studio, logo = st.logo ? `<img class="slogo" src="api.php?r=studio_logo&t=${encodeURIComponent(token)}" alt="${esc(g.owner)}">` : '';
    const avatar = `<span class="savatar">${esc(SG.initials(g.owner))}</span>`;
    const wa = SG.waLink(st.phone, `Hello ${g.owner}, I saw your work in the gallery "${g.title}".`);
    const folders = data.folders || [];
    if (folder !== null && !folders.some((f) => f.name === folder)) folder = null;
    let scope = media.filter((m) => folder === null || m.folder === folder);
    if (faceIds) { const rank = new Map(faceIds.map((id, i) => [id, i])); scope = media.filter((m) => rank.has(m.id)).sort((a, b) => rank.get(a.id) - rank.get(b.id)); }
    const shown = mine ? scope.filter((m) => m.selected) : scope;
    const unfiled = media.filter((m) => !m.folder).length;
    const fchip = (val, label, c) => `<a href="#" class="fchip ${val === folder ? 'on' : ''}" data-folder="${val === null ? '\u0000' : esc(val)}">${label} <i>${c}</i></a>`;
    document.title = g.title;
    $app.innerHTML = `
      <div class="ccover">${cover ? `<img src="${q(cover, 'thumb')}" alt=""><img src="${q(cover, 'view')}" alt="" onerror="this.remove()">` : ''}<div class="sh"></div>
        <div class="ctext"><div class="cby">${logo || avatar}<div><b>${esc(g.owner)}</b>${st.person ? `<span>${esc(st.person)}</span>` : ''}</div></div><h1>${esc(g.title)}</h1>
        <p>${g.locked ? 'Thank you! Your selection has been sent to the studio.' : 'Tap ♥ on the photos you want for print. Your selection is saved automatically.'}${g.allow_download ? ' You can also download your photos.' : ''}</p></div></div>
      <div class="cbar">
        <div class="count"><b>♥ <span id="cnt">${sel.length}</span></b> selected <span class="muted">of ${media.length}</span></div>
        <div class="seg small"><a href="#" class="${mine ? '' : 'on'}" data-f="all">All</a><a href="#" class="${mine ? 'on' : ''}" data-f="mine">Selected</a></div>
        ${g.face_search ? `<button class="btn sm face-btn" id="findMe">🤳 Find my photos</button>` : ''}
        <div class="sp"></div>
        ${shown.some((m) => !m.is_video) ? '<button class="btn sm" id="play">▶ <span class="hide-sm">Slideshow</span></button>' : ''}
        ${g.allow_download ? `<button class="btn sm hide-sm" id="dlAll">⬇ Download ${folder !== null ? "this folder" : "all"}</button><button class="btn sm hide-sm" id="dlSel" ${sel.length ? '' : 'disabled'}>⬇ Download selected</button><button class="btn sm mobile-only" id="dlMenu">⬇ Download</button>` : ''}
        ${g.locked ? '<span class="chip ok">✓ Submitted</span>' : '<button class="btn gold" id="submit">Submit<span class="hide-sm"> selection</span> →</button>'}
      </div>
      ${g.face_search && !faceIds ? `<div class="face-cta"><button class="btn face-btn" data-findme>🤳 Find my photos with a selfie</button></div>` : ''}
      ${faceIds ? `<div class="facebar"><span><b>🤳 Your photos</b> — ${faceIds.length ? `we found you in <b>${faceIds.length}</b> photo${faceIds.length > 1 ? 's' : ''}. Tap ♥ to select them for print.` : 'no matching photos found. Try a clearer selfie with good light.'}</span>
        <span class="sp"></span><button class="btn sm" id="findAgain">Try another selfie</button><button class="btn sm" id="faceClear">Show all photos ✕</button></div>` : ''}
      ${folders.length && !faceIds ? `<div class="folders cfolders">${fchip(null, '🗂 All photos', media.length)}${unfiled ? fchip('', '🏠 Main', unfiled) : ''}${folders.map((f) => fchip(f.name, '📁 ' + esc(f.name), f.count)).join('')}</div>` : ''}
      <main class="cgrid" id="grid">${shown.length ? shown.map((m, i) => `<div class="tile ${m.selected ? 'selring' : ''}">
          <img loading="lazy" src="${q(m, 'thumb')}" alt="" data-open="${i}" style="cursor:zoom-in">
          ${m.is_video ? '<span class="vbadge">▶ VIDEO</span>' : ''}
          ${g.allow_download ? `<a class="dl" href="${q(m, 'download')}" title="Download">⬇</a>` : ''}
          <button class="heart ${m.selected ? 'on' : ''}" data-sel="${m.id}" ${g.locked ? 'disabled' : ''} aria-label="Select for print">♥</button></div>`).join('')
        : `<div class="empty">${mine ? 'You have not selected any photo yet.' : 'No photos here yet.'}</div>`}</main>
      <footer class="cfoot">${logo || avatar}<div class="cwho"><b>${esc(g.owner)}</b>${st.person ? `<span>${esc(st.person)}</span>` : ''}${st.email ? `<a href="mailto:${esc(st.email)}">${esc(st.email)}</a>` : ''}${st.phone ? `<a href="tel:${esc(st.phone)}">${esc(st.phone)}</a>` : ''}</div><div class="sp"></div>
        ${wa ? `<a class="btn" href="${esc(wa)}" target="_blank" rel="noopener">WhatsApp</a>` : ''}${st.insta ? `<a class="btn" href="https://instagram.com/${esc(st.insta)}" target="_blank" rel="noopener">Instagram</a>` : ''}
        ${st.enquiry ? '<button class="btn pri" id="enq">Book this studio</button>' : ''}</footer>`;
    document.getElementById('play')?.addEventListener('click', () => SG.slideshow(shown.map(item), g.title));
    document.getElementById('enq')?.addEventListener('click', enquire);

    document.querySelectorAll('[data-f]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); mine = a.dataset.f === 'mine'; render(); }));
    const fm = document.getElementById('findMe'), fa = document.getElementById('findAgain'), fc = document.getElementById('faceClear');
    if (fm) fm.onclick = findMe;
    document.querySelectorAll('[data-findme]').forEach((b) => (b.onclick = findMe));
    if (fa) fa.onclick = findMe;
    if (fc) fc.onclick = () => { faceIds = null; render(); };
    document.querySelectorAll('.fchip[data-folder]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); folder = a.dataset.folder === '\u0000' ? null : a.dataset.folder; render(); }));
    const dlAll = document.getElementById('dlAll'), dlSel = document.getElementById('dlSel');
    if (dlAll) dlAll.onclick = () => SG.downloadMany(scope.map(item), folder ? g.title + ' - ' + folder.replace(/ \/ /g, ' - ') : g.title);
    if (dlSel) dlSel.onclick = () => SG.downloadMany(sel.map(item), g.title + ' - Selected');
    const dlMenu = document.getElementById('dlMenu');
    if (dlMenu) dlMenu.onclick = () => {
      const nP = scope.filter((m) => !m.is_video).length, nV = scope.length - nP;
      SG.modal(`<h3>Download</h3><div class="dlparts">
        <button class="btn gold" data-d="all">⬇ ${faceIds ? 'My photos' : folder !== null ? 'This folder' : 'Everything'} · ${scope.length} files</button>
        ${nV && nP ? `<button class="btn" data-d="photos">⬇ Photos only · ${nP}</button><button class="btn" data-d="videos">⬇ Videos only · ${nV}</button>` : ''}
        <button class="btn" data-d="sel" ${sel.length ? '' : 'disabled'}>♥ Selected photos · ${sel.length}</button></div>
        <div class="row-end"><button class="btn" data-close>Cancel</button></div>`, (d) => {
        d.querySelectorAll('[data-d]').forEach((b) => b.onclick = () => {
          const k = b.dataset.d; d.close();
          const base = folder ? g.title + ' - ' + folder.replace(/ \/ /g, ' - ') : g.title;
          if (k === 'sel') SG.downloadMany(sel.map(item), g.title + ' - Selected');
          else if (k === 'photos') SG.downloadMany(scope.filter((m) => !m.is_video).map(item), base + ' - Photos');
          else if (k === 'videos') SG.downloadMany(scope.filter((m) => m.is_video).map(item), base + ' - Videos');
          else SG.downloadMany(scope.map(item), base);
        });
      });
    };
    const sb = document.getElementById('submit');
    if (sb) sb.onclick = submitDialog;
    document.getElementById('grid').addEventListener('click', async (e) => {
      const h = e.target.closest('[data-sel]'), o = e.target.closest('[data-open]');
      if (h && !g.locked) { await toggle(media.find((m) => m.id === Number(h.dataset.sel))); render(); }
      else if (o) {
        SG.lightbox(shown.map(item), Number(o.dataset.open), g.locked ? {} : {
          select: async (it) => { const m = media.find((x) => x.id === it.id); await toggle(m); it.selected = m.selected; },
        });
        document.querySelector('.lb').addEventListener('click', (ev) => { if (ev.target.closest('[data-a=x]') || ev.target.classList.contains('lb')) render(); });
      }
    });
  }

  // Find my photos: the selfie stays on this phone; only its face print (128 numbers) is sent to be compared.
  function findMe() {
    const d = SG.modal(`<div><h3>🤳 Find my photos</h3>
      <p class="sub">Take a selfie (or choose a clear photo of your face). We will show every photo you are in.</p>
      <p class="muted small" style="margin-top:8px">🔒 Your selfie is <b>not uploaded or saved</b>. It is read on this phone only, and just a face code is matched with this gallery.</p>
      <div class="btnrow" style="margin-top:16px;flex-wrap:wrap">
        <label class="btn gold">📷 Take selfie<input type="file" accept="image/*" capture="user" id="selfieCam" hidden></label>
        <label class="btn">🖼 Choose photo<input type="file" accept="image/*" id="selfieFile" hidden></label></div>
      <p class="sub" id="faceMsg" style="margin-top:14px"></p>
      <div class="row-end"><button type="button" class="btn" data-close>Close</button></div></div>`);
    const msg = d.querySelector('#faceMsg');
    const go = async (input) => {
      const file = input.files[0]; input.value = '';
      if (!file) return;
      d.querySelectorAll('label.btn').forEach((b) => b.classList.add('disabled'));
      try {
        msg.textContent = 'Loading face finder… (first time takes a few seconds)';
        const mod = await import(new URL('assets/faces.js?v=202612122118', location.href).href);
        await mod.load();
        msg.textContent = 'Looking for your face…';
        const print = await mod.selfiePrint(file);
        if (!print) { msg.innerHTML = '<b style="color:var(--red)">No face found.</b> Please take a clear selfie, facing the camera, in good light.'; return; }
        msg.textContent = 'Finding your photos…';
        const r = await api('share_face', { t: token, d: print });
        faceIds = r.ids; mine = false; folder = null; d.close(); render();
        window.scrollTo({ top: document.querySelector('.cbar').offsetTop, behavior: 'smooth' });
      } catch (err) {
        msg.innerHTML = '<b style="color:var(--red)">Could not search:</b> ' + esc(err.message);
      } finally { d.querySelectorAll('label.btn').forEach((b) => b.classList.remove('disabled')); }
    };
    d.querySelector('#selfieCam').onchange = (e) => go(e.target);
    d.querySelector('#selfieFile').onchange = (e) => go(e.target);
  }

  function enquire() {
    SG.modal(`<form><h3>Book ${esc(data.gallery.owner)}</h3><p class="sub">Your details go only to this studio. They will contact you.</p>
      <label>Your name</label><input name="name" required maxlength="80" autocomplete="name">
      <label>Mobile number</label><input name="phone" type="tel" required maxlength="20" autocomplete="tel">
      <div class="form-grid"><div><label>Function</label><input name="event" maxlength="60" placeholder="Wedding, birthday…"></div><div><label>Date (if decided)</label><input name="event_date" type="date"></div></div>
      <label>Message (optional)</label><textarea name="message" maxlength="500" rows="3" placeholder="City, number of days…"></textarea>
      <div class="row-end"><button type="button" class="btn" data-close>Cancel</button><button class="btn pri">Send enquiry</button></div></form>`, (d) => {
      const f = d.querySelector('form');
      f.addEventListener('submit', async (e) => {
        e.preventDefault();
        try { await SG.busy(f.querySelector('.pri'), () => api('share_enquiry', { t: token, ...SG.formData(f) })); d.close(); toast('Enquiry sent to the studio'); }
        catch (err) { toast(err.message, true); }
      });
    });
  }

  async function toggle(m) {
    try { const r = await api('share_toggle', { t: token, mid: m.id }); m.selected = r.selected; }
    catch (e) { toast(e.code === undefined && e.message.includes('submitted') ? 'Your selection was already submitted.' : e.message, true); if (e.status === 409) load(); }
  }

  function submitDialog() {
    const count = data.media.filter((m) => m.selected).length;
    if (!count && !confirm('You have not selected any photo. Submit anyway?')) return;
    SG.modal(`<form><h3>Submit your selection</h3><p class="sub">You selected <b>${count}</b> photos for print. After submitting you can’t change it (the studio can unlock it for you).</p>
      <label>Your name</label><input name="name" required maxlength="80" placeholder="Your name">
      <label>Message (optional)</label><textarea name="note" maxlength="500" rows="3" placeholder="e.g. Please include all varmala photos"></textarea>
      <div class="row-end"><button type="button" class="btn" data-close>Back</button><button class="btn gold">Submit</button></div></form>`, (d) => {
      const f = d.querySelector('form');
      f.addEventListener('submit', async (e) => {
        e.preventDefault();
        try { await api('share_submit', { t: token, ...SG.formData(f) }); d.close(); toast('Thank you! Selection sent ✓'); load(); }
        catch (err) { toast(err.message, true); }
      });
    });
  }

  load();
})();

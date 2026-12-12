// Client page (share.html?t=TOKEN): view, select for print, download, submit.
(() => {
  const { api, esc, toast } = SG;
  const $app = document.getElementById('app');
  const token = new URLSearchParams(location.search).get('t') || '';
  let data, mine = false, folder = null;   // folder: null = all photos

  const q = (m, what) => `api.php?r=${what}&id=${m.id}&t=${encodeURIComponent(token)}`;
  const item = (m) => ({ ...m, view: q(m, 'view'), download: data.gallery.allow_download ? q(m, 'download') : '' });

  async function load() {
    try { data = await api('share', { t: token }, { method: 'GET' }); render(); }
    catch (e) { $app.innerHTML = `<main class="wrap narrow"><h1>Link not valid</h1><p class="sub" style="margin-top:10px">${esc(e.message)}</p></main>`; }
  }

  function render() {
    const g = data.gallery, media = data.media;
    const sel = media.filter((m) => m.selected);
    const cover = media.find((m) => !m.is_video);
    const folders = data.folders || [];
    if (folder !== null && !folders.some((f) => f.name === folder)) folder = null;
    const scope = media.filter((m) => folder === null || m.folder === folder);
    const shown = mine ? scope.filter((m) => m.selected) : scope;
    const unfiled = media.filter((m) => !m.folder).length;
    const fchip = (val, label, c) => `<a href="#" class="fchip ${val === folder ? 'on' : ''}" data-folder="${val === null ? '\u0000' : esc(val)}">${label} <i>${c}</i></a>`;
    document.title = g.title;
    $app.innerHTML = `
      <div class="ccover">${cover ? `<img src="${q(cover, 'thumb')}" alt="">` : ''}<div class="sh"></div>
        <div class="ctext"><p class="kicker">${esc(g.owner || data.site.name)} · YOUR PHOTOS</p><h1>${esc(g.title)}</h1>
        <p>${g.locked ? 'Thank you! Your selection has been sent to the studio.' : 'Tap ♥ on the photos you want for print. Your selection is saved automatically.'}${g.allow_download ? ' You can also download your photos.' : ''}</p></div></div>
      <div class="cbar">
        <div class="count"><b>♥ <span id="cnt">${sel.length}</span></b> selected <span class="muted">of ${media.length}</span></div>
        <div class="seg small"><a href="#" class="${mine ? '' : 'on'}" data-f="all">All</a><a href="#" class="${mine ? 'on' : ''}" data-f="mine">Selected</a></div>
        <div class="sp"></div>
        ${g.allow_download ? `<button class="btn sm hide-sm" id="dlAll">⬇ Download ${folder !== null ? "this folder" : "all"}</button><button class="btn sm hide-sm" id="dlSel" ${sel.length ? '' : 'disabled'}>⬇ Download selected</button>` : ''}
        ${g.locked ? '<span class="chip ok">✓ Submitted</span>' : '<button class="btn gold" id="submit">Submit selection →</button>'}
      </div>
      ${folders.length ? `<div class="folders cfolders">${fchip(null, '🗂 All photos', media.length)}${unfiled ? fchip('', '🏠 Main', unfiled) : ''}${folders.map((f) => fchip(f.name, '📁 ' + esc(f.name), f.count)).join('')}</div>` : ''}
      <main class="cgrid" id="grid">${shown.length ? shown.map((m, i) => `<div class="tile ${m.selected ? 'selring' : ''}">
          <img loading="lazy" src="${q(m, 'thumb')}" alt="" data-open="${i}" style="cursor:zoom-in">
          ${m.is_video ? '<span class="vbadge">▶ VIDEO</span>' : ''}
          ${g.allow_download ? `<a class="dl" href="${q(m, 'download')}" title="Download">⬇</a>` : ''}
          <button class="heart ${m.selected ? 'on' : ''}" data-sel="${m.id}" ${g.locked ? 'disabled' : ''} aria-label="Select for print">♥</button></div>`).join('')
        : `<div class="empty">${mine ? 'You have not selected any photo yet.' : 'No photos here yet.'}</div>`}</main>`;

    document.querySelectorAll('[data-f]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); mine = a.dataset.f === 'mine'; render(); }));
    document.querySelectorAll('.fchip[data-folder]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); folder = a.dataset.folder === '\u0000' ? null : a.dataset.folder; render(); }));
    const dlAll = document.getElementById('dlAll'), dlSel = document.getElementById('dlSel');
    if (dlAll) dlAll.onclick = () => SG.downloadMany(scope.map(item), folder ? g.title + ' - ' + folder.replace(/ \/ /g, ' - ') : g.title);
    if (dlSel) dlSel.onclick = () => SG.downloadMany(sel.map(item), g.title + ' - Selected');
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

// "My website" page of the studio account: details, design, portfolio, launch, own domain. Opened by app.js.
SG.websitePage = async function ({ $app, nav, bindNav, user }) {
  const { api, esc, n, toast } = SG;
  let j = await api('site'), dirty = false, upload = false;
  const DESIGN = { classic: ['Classic', 'Full photo on top'], portrait: ['Portrait', 'Text beside a tall photo'], festive: ['Festive', 'Colour with an arched photo'] };
  const COLOR = { '#173f36': 'Green', '#5a0f2c': 'Wine', '#1d2f52': 'Navy', '#26262a': 'Charcoal', '#86361a': 'Rust', '#4a2553': 'Plum' };
  const row = (s = {}) => `<div class="svc"><input name="sn" maxlength="60" placeholder="Wedding photography" aria-label="Service" value="${esc(s.n)}"><input name="sp" maxlength="30" placeholder="Price, e.g. 45000" aria-label="Price" value="${esc(s.p)}">
    <input name="sd" maxlength="160" placeholder="What is included" aria-label="What is included" value="${esc(s.d)}"><button type="button" class="btn sm" data-rmsvc>Remove</button></div>`;

  function render() {
    const s = j.site, hasPhone = user.studio.phone || user.phone;
    $app.innerHTML = nav('w') + SG.band({ title: 'My website', sub: s.blocked ? 'Stopped by the admin. Please contact us.' : s.public ? `Live at <a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.url.replace(/^https?:\/\/|\/$/g, ''))}</a>` : s.live ? 'Paused, because your plan is not active.' : 'Fill in your details, check the preview, then launch.',
      actions: `${s.live ? '' : '<button class="btn gold big" id="launch">Launch website</button>'}<button class="btn ${s.live ? 'gold' : 'ghost'} big" id="save">Save</button><a class="btn ghost big" id="openPrev" target="_blank" href="${esc(s.path_url)}">${s.public ? 'Open' : 'Preview'}</a>${s.public || s.live ? `<button class="btn ghost big rnd" id="moreW" aria-label="More" aria-haspopup="menu">${SG.icon('more')}</button>` : ''}` }) + `<main class="wrap ws">
      <div class="wsg"><form id="wf">
        <section class="panel"><h4>Website address</h4><label for="wSlug">Address</label><div class="pfx"><span>${esc(s.prefix.replace(/^https?:\/\//, ''))}</span><input id="wSlug" name="slug" required minlength="3" maxlength="40" value="${esc(s.slug)}" autocapitalize="none" spellcheck="false"></div>
          <p class="hint">${s.live ? 'If you change this, the old address stops working.' : 'Use English letters, numbers and dashes.'}</p></section>
        <section class="panel"><h4>Design</h4><div class="dsg">${j.designs.map((d) => `<label><input type="radio" name="design" value="${d}" ${s.design === d ? 'checked' : ''}><span class="mini m-${d}"><i></i><u></u></span><b>${DESIGN[d][0]}</b><small>${DESIGN[d][1]}</small></label>`).join('')}</div>
          <label>Colour</label><div class="clr">${j.colors.map((c) => `<label style="--c:${c}" title="${COLOR[c]}"><input type="radio" name="color" value="${c}" ${s.color === c ? 'checked' : ''} aria-label="${COLOR[c]}"><span></span></label>`).join('')}</div></section>
        <section class="panel"><h4>Words</h4>
          <label for="wHead">Headline</label><input id="wHead" name="headline" maxlength="80" value="${esc(s.headline)}" placeholder="Wedding stories from Patna">
          <label for="wTag">One line below it</label><input id="wTag" name="tagline" maxlength="140" value="${esc(s.tagline)}" placeholder="Photography and films by ${esc(user.name)}">
          <label for="wCity">City</label><input id="wCity" name="city" maxlength="60" value="${esc(s.city)}" placeholder="Patna">
          <label for="wAbout">About your studio</label><textarea id="wAbout" name="about" rows="5" maxlength="1500" placeholder="Who you are, what you shoot, where you travel.">${esc(s.about)}</textarea></section>
        <section class="panel"><h4>Portfolio photos <span class="muted">${n(j.photos.length)} of ${j.max_photos}</span></h4>
          <p class="sub">Choose your best work. Photos from client galleries are never shown here by themselves.</p>
          <div class="wph" id="wph">${j.photos.map((p) => `<figure data-id="${p.id}"><img loading="lazy" src="studio.php?img=${p.id}&z=t" alt="">${(s.cover || j.photos[0].id) === p.id ? '<span class="chip ok">Main photo</span>' : ''}
            <select aria-label="Function" data-cat>${['', ...j.cats].map((c) => `<option value="${c}" ${c === p.cat ? 'selected' : ''}>${c || 'No function'}</option>`).join('')}</select>
            <div><button type="button" data-do="cover" title="Show on top of the website">Main</button><button type="button" data-do="first" title="Show first in the portfolio">First</button><button type="button" data-do="delete" class="red">Delete</button></div></figure>`).join('')}
            ${j.photos.length < j.max_photos ? `<label class="addp"><input type="file" id="addP" accept="image/jpeg,image/png,image/webp" multiple hidden>${SG.icon('plus')}<b>Add photos</b><small id="addMsg">JPG, PNG or WEBP</small></label>` : ''}</div>
          <label class="switch"><input type="checkbox" name="permission" value="1" ${s.permission ? 'checked' : ''}> I have permission from the people in these photos to show them publicly</label></section>
        <section class="panel"><h4>Services and prices</h4><p class="sub">Leave the price empty to show “Ask for price”.</p><div id="svcs">${(s.services.length ? s.services : [{}]).map(row).join('')}</div><button type="button" class="btn sm" id="addSvc">${SG.icon('plus')}Add service</button></section>
        <section class="panel"><h4>How clients reach you</h4>
          <label class="switch"><input type="checkbox" name="show_phone" value="1" ${s.show_phone ? 'checked' : ''}> Show my number ${hasPhone ? `(${esc(hasPhone)})` : '(add it in My profile)'} with a WhatsApp button</label>
          <label class="switch"><input type="checkbox" name="show_email" value="1" ${s.show_email ? 'checked' : ''}> Show my email (${esc(user.email)})</label>
          <p class="hint">Studio name, logo, number, Instagram and the enquiry form come from <a href="#/account">My profile</a>.</p></section>
        <div class="row-end"><button class="btn pri">Save website</button></div></form>
        <div class="side"><section class="panel"><h4>Preview</h4><div class="pvw"><iframe id="pv" src="${esc(s.path_url)}" title="Website preview" tabindex="-1"></iframe></div><p class="hint" id="pvMsg">Save to see your changes here.</p></section>
        ${domainPanel(s)}</div></div></main>`;
    bindNav(); wire(); fit();
  }

  function domainPanel(s) {
    const d = s.domain, ip = s.ips[0] || '';
    const state = { live: '<span class="chip ok">Live</span>', off: '<span class="chip gray">Turned off by the admin</span>', waiting: d.dns ? '<span class="chip wait">Waiting for admin</span>' : '<span class="chip wait">Add the records below</span>' }[d.status] || '';
    return `<section class="panel" id="dom"><h4>Your own domain (optional) ${state}</h4>
      <div class="linkrow"><input id="dName" aria-label="Your domain" placeholder="vermafilms.com" value="${esc(d.name)}" autocapitalize="none" spellcheck="false"><button type="button" class="btn" id="dSave">Save</button>${d.name ? '<button type="button" class="btn danger-outline" id="dDel">Remove</button>' : ''}</div>
      ${d.name && d.status === 'waiting' ? `<p class="sub">Open the DNS settings where you bought the domain and add these two records. Do not change MX records, they are for your email.</p>
        <table class="dns"><tr><th>Type</th><th>Name</th><th>Value</th></tr><tr><td>A</td><td>@</td><td>${ip ? `<code>${esc(ip)}</code>` : 'Ask the admin'}</td></tr><tr><td>CNAME</td><td>www</td><td><code>${esc(d.name)}</code></td></tr></table>
        ${d.checked ? `<p class="${d.dns ? 'okt' : 'badt'}">${d.dns ? 'Your domain points to us. The admin will turn it on.' : esc(d.note)}</p>` : ''}<p class="hint">This can take from a few minutes up to 48 hours.</p><button type="button" class="btn sm" id="dCheck">Check connection</button>`
        : d.name ? '' : '<p class="hint">Buy a domain from any company, then write it here.</p>'}</section>`;
  }

  const $ = (id) => document.getElementById(id);
  const values = () => {
    const f = $('wf'), d = SG.formData(f);
    ['sn', 'sp', 'sd'].forEach((k) => delete d[k]);
    d.services = [...f.querySelectorAll('.svc')].map((r) => ({ n: r.querySelector('[name=sn]').value, p: r.querySelector('[name=sp]').value, d: r.querySelector('[name=sd]').value }));
    return d;
  };
  const save = async () => { j = await api('site_save', values()); dirty = false; return j; };
  const keep = async () => { if (dirty) await save(); };   // unsaved words are not lost when photos or the domain change
  // Redraw without jumping
  const redraw = () => { const y = scrollY; render(); scrollTo(0, y); };
  const act = (btn, fn) => SG.busy(btn, fn).then(() => { toast(j.message || 'Saved'); redraw(); }).catch((e) => toast(e.message, true));

  // The website is drawn 1280px wide and made smaller to fit
  function fit() { const f = $('pv'); if (f) f.style.transform = `scale(${f.parentElement.clientWidth / 1280})`; }

  function wire() {
    const f = $('wf');
    f.addEventListener('input', () => { dirty = true; $('pvMsg').innerHTML = '<b>You have unsaved changes.</b> Save to see them here.'; });
    f.addEventListener('submit', (e) => { e.preventDefault(); act(e.submitter, save); });
    $('save').onclick = () => { if (f.reportValidity()) act($('save'), save); };
    const launch = () => {
      if (j.site.live) { if (confirm('Turn off your website? Nothing is deleted, you can launch it again.')) act($('moreW'), async () => { await keep(); j = await api('site_launch', { on: 0 }); }); return; }
      if (f.reportValidity()) act($('launch'), async () => { await save(); j = await api('site_launch', { on: 1 }); });
    };
    if ($('launch')) $('launch').onclick = launch;
    const qr = () => SG.qr(j.site.url, user.studio.name || user.name, j.site.city, 'Scan to see our work', 'Print it on your visiting card or shop board. It opens your website.').catch((e) => toast(e.message, true));
    if ($('moreW')) $('moreW').onclick = () => SG.menu($('moreW'), [...(j.site.public ? [['copy', 'Copy link', () => SG.copy(j.site.url)], ['qr', 'QR code', qr]] : []), ['close', 'Turn off website', launch, 'red']]);
    $('addSvc').onclick = () => { if (document.querySelectorAll('.svc').length >= 10) return toast('Up to 10 services', true); $('svcs').insertAdjacentHTML('beforeend', row()); $('svcs').lastElementChild.querySelector('input').focus(); };
    $('svcs').addEventListener('click', (e) => { const b = e.target.closest('[data-rmsvc]'); if (b) { b.closest('.svc').remove(); dirty = true; } });
    $('addP') && ($('addP').onchange = (e) => addPhotos([...e.target.files]));
    $('wph').addEventListener('click', async (e) => {
      const b = e.target.closest('[data-do]'); if (!b) return;
      if (b.dataset.do === 'delete' && !confirm('Delete this photo from your website?')) return;
      act(b, async () => { await keep(); j = await api('site_photo_edit', { id: Number(b.closest('figure').dataset.id), action: b.dataset.do }); });
    });
    $('wph').addEventListener('change', async (e) => {
      if (!e.target.matches('[data-cat]')) return; e.stopPropagation();
      try { const r = await api('site_photo_edit', { id: Number(e.target.closest('figure').dataset.id), action: 'cat', cat: e.target.value }); j.photos = r.photos; toast('Saved'); } catch (err) { toast(err.message, true); }
    });
    $('dSave').onclick = () => act($('dSave'), async () => { await keep(); j = await api('site_domain', { domain: $('dName').value.trim() }); });
    $('dDel') && ($('dDel').onclick = () => { if (confirm('Remove this domain from your website?')) act($('dDel'), async () => { await keep(); j = await api('site_domain', { domain: '' }); }); });
    $('dCheck') && ($('dCheck').onclick = () => act($('dCheck'), async () => { await keep(); j = await api('site_domain_check', {}); }));
  }

  async function addPhotos(files) {
    if (!files.length || upload) return;
    const room = j.max_photos - j.photos.length, bad = [];
    if (files.length > room) { toast(`Only ${room} more photo${room === 1 ? '' : 's'} can be added`, true); files = files.slice(0, room); }
    upload = true;
    for (const [i, file] of files.entries()) {
      const m = $('addMsg'); if (m) m.textContent = `Uploading ${i + 1} of ${files.length}…`; else break;   // page was left
      try {
        const d = new FormData(); d.append('photo', await SG.shrink(file, 2000)); d.append('thumb', await SG.shrink(file, 900, 0));
        await api('site_photo_add', d);
      } catch (e) { bad.push(`${file.name}: ${e.message}`); }
    }
    upload = false;
    if (bad.length) toast(bad.length === 1 ? bad[0] : `${bad.length} photos were not added. ${bad[0]}`, true);
    if (!$('wph')) return;
    try { if (dirty) await save(); else j = await api('site'); redraw(); } catch (e) { toast(e.message, true); }
  }

  render();
  if (!SG.websiteFit) { SG.websiteFit = true; addEventListener('resize', fit); }
};

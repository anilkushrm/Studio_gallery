// Server-rendered HTML pages (no template engine).
export const SITE = process.env.SITE_NAME || 'Studio Gallery';

export const h = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const fmtDate = (s) => {
  if (!s) return '';
  const d = new Date(s.replace(' ', 'T') + 'Z');
  return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
};
const fmtDay = (s) => (s ? new Date(s.replace(' ', 'T') + 'Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const n = (x) => Number(x || 0).toLocaleString('en-IN');

export function page(title, body, { user = null, active = '', connected = false, bodyClass = '', script = '' } = {}) {
  const nav = user
    ? `<header class="nav">
  <a class="logo" href="/dashboard"><i></i>${h(SITE)}</a>
  <nav class="links">
    <a class="${active === 'galleries' ? 'on' : ''}" href="/dashboard">My Galleries</a>
    <a class="${active === 'selections' ? 'on' : ''}" href="/selections">Client Selections</a>
    <a class="${active === 'settings' ? 'on' : ''}" href="/settings">Settings</a>
  </nav>
  <div class="sp"></div>
  ${connected ? '<span class="chip ok hide-sm"><span class="dot"></span>SmugMug connected</span>' : '<a href="/settings" class="chip wait hide-sm"><span class="dot"></span>SmugMug not connected</a>'}
  <form method="post" action="/logout" class="userbox"><span class="avatar" title="${h(user.email)}">${h(user.name.trim()[0]?.toUpperCase() || '?')}</span><button class="linkbtn">Log out</button></form>
</header>`
    : '';
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${h(title)} · ${h(SITE)}</title>
<link rel="stylesheet" href="/public/style.css">
</head><body class="${bodyClass}">${nav}${body}
${script ? `<script src="/public/${script}" defer></script>` : ''}
</body></html>`;
}

export const flash = (msg, kind = 'err') => (msg ? `<div class="flash ${kind}">${h(msg)}</div>` : '');

// ---------- Login / Register ----------
export function authPage(mode, { error = '', values = {} } = {}) {
  const reg = mode === 'register';
  return page(reg ? 'Create account' : 'Log in', `
<div class="auth">
  <div class="auth-hero">
    <div class="logo light"><i></i>${h(SITE)}</div>
    <div>
      <h2>Your photos &amp; videos, safely stored and easy to share.</h2>
      <p>Upload straight to cloud storage, download any time, and let your clients pick their favourite photos online.</p>
      <div class="feat"><span>☁ Cloud upload</span><span>⬇ Download</span><span>♥ Client selection</span></div>
    </div>
  </div>
  <div class="auth-side"><div class="auth-box">
    <h1>${reg ? 'Create your account' : 'Welcome back'}</h1>
    <p class="sub">${reg ? 'Free account. Takes less than a minute.' : 'Log in to see your galleries.'}</p>
    <div class="seg"><a href="/login" class="${reg ? '' : 'on'}">Log in</a><a href="/register" class="${reg ? 'on' : ''}">Create account</a></div>
    ${flash(error)}
    <form method="post" action="${reg ? '/register' : '/login'}">
      ${reg ? `<label>Full name</label><input name="name" required maxlength="80" placeholder="e.g. Rahul Verma" value="${h(values.name)}">` : ''}
      <label>Email</label><input name="email" type="email" required placeholder="you@example.com" value="${h(values.email)}">
      <label>Password</label><input name="password" type="password" required minlength="6" placeholder="${reg ? 'At least 6 characters' : 'Your password'}">
      <button class="btn pri block">${reg ? 'Create account →' : 'Log in →'}</button>
    </form>
    <p class="note">${reg ? 'Already have an account? <a href="/login">Log in</a>' : 'New here? <a href="/register">Create an account</a>'}</p>
  </div></div>
</div>`, { bodyClass: 'auth-body' });
}

// ---------- Dashboard ----------
function statusChip(g) {
  if (g.submitted_at) return `<span class="chip ok">✓ Selection submitted · ${n(g.sel_count)}</span>`;
  if (g.sel_count > 0) return `<span class="chip sel">♥ Client selected ${n(g.sel_count)}</span>`;
  if (g.media_count > 0) return '<span class="chip wait"><span class="dot"></span>Waiting for client</span>';
  return '<span class="chip gray">Empty</span>';
}

export function dashboard({ user, galleries, totals, connected, error, notice }) {
  const cards = galleries
    .map(
      (g) => `<a class="card" href="/galleries/${g.id}">
  <div class="cover">${g.cover_id ? `<img loading="lazy" src="/media/${g.cover_id}/thumb" alt="">` : '<div class="cover-empty">No photos yet</div>'}</div>
  <div class="b"><h3>${h(g.title)}</h3><div class="m">${n(g.photo_count)} photos · ${n(g.video_count)} videos · ${fmtDay(g.created_at)}</div>${statusChip(g)}</div>
</a>`
    )
    .join('');
  return page('My Galleries', `
<main class="wrap">
  ${flash(error)}${flash(notice, 'ok')}
  ${!connected ? `<div class="flash warn">SmugMug is not connected yet, so uploads will not work. ${user.isAdmin ? '<a href="/settings">Connect SmugMug now →</a>' : 'Please ask the site admin to connect it.'}</div>` : ''}
  <div class="top"><div><h1>My Galleries</h1><p class="sub">Welcome back, ${h(user.name)}. Each gallery is one event / shoot.</p></div>
    <button class="btn pri" onclick="document.getElementById('newg').showModal()">＋ New Gallery</button></div>
  <div class="stats">
    <div class="stat"><span>Galleries</span><b>${n(totals.galleries)}</b></div>
    <div class="stat"><span>Photos</span><b>${n(totals.photos)}</b></div>
    <div class="stat"><span>Videos</span><b>${n(totals.videos)}</b></div>
    <div class="stat"><span>Waiting for client</span><b>${n(totals.waiting)}</b></div>
  </div>
  <div class="cards">${cards}
    <button class="newcard" onclick="document.getElementById('newg').showModal()"><span class="plus">＋</span>Create a new gallery<small>A matching album is created in your SmugMug automatically</small></button>
  </div>
</main>
<dialog id="newg"><form method="post" action="/galleries">
  <h3>New gallery</h3><p class="sub">Give it the event or shoot name.</p>
  <input name="title" required maxlength="60" placeholder="e.g. Rahul &amp; Priya — Wedding" autofocus>
  <div class="row-end"><button type="button" class="btn" onclick="this.closest('dialog').close()">Cancel</button><button class="btn pri">Create gallery</button></div>
</form></dialog>`, { user, active: 'galleries', connected });
}

// ---------- Gallery (owner) ----------
export function gallery({ user, g, media, counts, filter, shareUrl, connected, error, notice, maxMb }) {
  const tab = (key, label, count) => `<a class="tab ${filter === key ? 'on' : ''}" href="?f=${key}">${label} (${n(count)})</a>`;
  const tiles = media
    .map(
      (m) => `<div class="tile ${m.selected ? 'selring' : ''}">
  <a href="/media/${m.id}/view" target="_blank" rel="noopener" title="${h(m.file_name)}"><img loading="lazy" src="/media/${m.id}/thumb" alt="${h(m.file_name)}"></a>
  ${m.is_video ? '<span class="play">▶</span><span class="vbadge">VIDEO</span>' : ''}
  ${m.selected ? '<span class="heart on">♥</span>' : ''}
  <div class="hov">
    <a href="/media/${m.id}/view" target="_blank" rel="noopener">View</a>
    <a href="/media/${m.id}/download">⬇ Download</a>
    <form method="post" action="/media/${m.id}/delete" onsubmit="return confirm('Delete this file from the website and SmugMug?')"><button class="danger">Delete</button></form>
  </div>
  <div class="fname">${h(m.file_name)}</div>
</div>`
    )
    .join('');

  const selBox = g.submitted_at
    ? `<div class="selbox"><b>♥ ${n(counts.selected)}</b><div><strong>Selection submitted${g.client_name ? ' by ' + h(g.client_name) : ''}</strong><br><span class="muted">${fmtDate(g.submitted_at)}${g.client_note ? ' — “' + h(g.client_note) + '”' : ''}</span></div></div>
       <div class="btnrow"><form method="post" action="/galleries/${g.id}/unlock"><button class="btn sm">Allow client to edit again</button></form>
       <form method="post" action="/galleries/${g.id}/new-link" onsubmit="return confirm('Old link will stop working. Continue?')"><button class="btn sm">New link</button></form></div>`
    : `<div class="selbox ${counts.selected ? '' : 'idle'}"><b>♥ ${n(counts.selected)}</b><div><strong>${counts.selected ? 'Client is selecting…' : 'No selection yet'}</strong><br><span class="muted">Send the link above. Client taps ♥ on photos and presses Submit.</span></div></div>
       <div class="btnrow"><form method="post" action="/galleries/${g.id}/new-link" onsubmit="return confirm('Old link will stop working. Continue?')"><button class="btn sm">New link</button></form></div>`;

  return page(g.title, `
<main class="wrap">
  <div class="crumb"><a href="/dashboard">My Galleries</a> / ${h(g.title)}</div>
  ${flash(error)}${flash(notice, 'ok')}
  <div class="head"><div><h1>${h(g.title)}</h1><p class="sub">${n(counts.photos)} photos · ${n(counts.videos)} videos · stored in your SmugMug album “${h(g.title)}”</p></div>
    <div class="btnrow">
      <a class="btn" href="/galleries/${g.id}/selected.txt">⬇ Download selected list</a>
      <form method="post" action="/galleries/${g.id}/delete" onsubmit="return confirm('Delete this whole gallery? All its photos and videos will also be deleted from SmugMug. This cannot be undone.')"><button class="btn danger-outline">Delete gallery</button></form>
    </div></div>
  <div class="two">
    <section class="panel"><h4>Upload photos &amp; videos</h4>
      ${connected ? `<label class="drop" id="drop"><input type="file" id="files" multiple accept="image/*,video/*,.heic,.heif,.cr2,.cr3,.nef,.arw,.dng,.raf,.orf,.rw2">
        <b>Drag &amp; drop files here</b> or <u>browse</u><br><small>Photos and videos — uploaded directly to SmugMug (max ${maxMb} MB per file)</small></label>
      <div class="prog" id="prog" data-url="/galleries/${g.id}/upload"></div>` : '<div class="flash warn">SmugMug is not connected, uploads are off.</div>'}
    </section>
    <section class="panel"><h4>Share with client for selection</h4>
      <div class="linkrow"><input id="share" readonly value="${h(shareUrl)}"><button class="btn sm" type="button" id="copy">Copy</button>
        <a class="btn sm gold" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(`Please select your favourite photos from "${g.title}": ${shareUrl}`)}">WhatsApp</a></div>
      ${selBox}
    </section>
  </div>
  <div class="tabs">${tab('all', 'All', counts.photos + counts.videos)}${tab('photos', 'Photos', counts.photos)}${tab('videos', 'Videos', counts.videos)}${tab('selected', '♥ Client selected', counts.selected)}
    <div class="sp"></div><span class="muted hide-sm">Click a photo to view full size</span></div>
  ${media.length ? `<div class="grid">${tiles}</div>` : '<div class="empty">Nothing here yet.</div>'}
</main>`, { user, active: 'galleries', connected, script: 'owner.js' });
}

// ---------- Client Selections overview ----------
export function selections({ user, rows, connected }) {
  const body = rows.length
    ? `<table class="tbl"><thead><tr><th>Gallery</th><th>Selected</th><th>Status</th><th>Client</th><th></th></tr></thead><tbody>
${rows.map((g) => `<tr><td><a href="/galleries/${g.id}">${h(g.title)}</a></td><td>♥ ${n(g.sel_count)} / ${n(g.media_count)}</td><td>${statusChip(g)}</td>
<td>${h(g.client_name || '—')}${g.client_note ? `<div class="muted small">“${h(g.client_note)}”</div>` : ''}</td>
<td class="r"><a class="btn sm" href="/galleries/${g.id}?f=selected">View</a> <a class="btn sm" href="/galleries/${g.id}/selected.txt">⬇ List</a></td></tr>`).join('')}
</tbody></table>`
    : '<div class="empty">No galleries yet.</div>';
  return page('Client Selections', `<main class="wrap"><div class="top"><div><h1>Client Selections</h1><p class="sub">Which photos your clients picked, gallery by gallery.</p></div></div>${body}</main>`,
    { user, active: 'selections', connected });
}

// ---------- Settings ----------
export function settings({ user, connected, account, hasKey, callbackUrl, error, notice }) {
  let smug;
  if (!user.isAdmin) {
    smug = `<p>${connected ? `Uploads go to the studio's SmugMug account.` : 'SmugMug is not connected yet. Please ask the site admin.'}</p>`;
  } else if (!hasKey) {
    smug = `<div class="flash warn">SMUGMUG_API_KEY / SMUGMUG_API_SECRET are missing in the <code>.env</code> file. Get a new key at
      <a href="https://api.smugmug.com/api/developer/apply" target="_blank" rel="noopener">api.smugmug.com/api/developer/apply</a>, put it in <code>.env</code> and restart.</div>`;
  } else if (connected) {
    smug = `<p><span class="chip ok"><span class="dot"></span>Connected</span> as <b>${h(account)}</b></p>
      <form method="post" action="/admin/smugmug/disconnect" onsubmit="return confirm('Disconnect SmugMug? Uploads will stop until you connect again.')"><button class="btn sm">Disconnect</button></form>`;
  } else {
    smug = `<p>Not connected. Click below, log in to SmugMug and press <b>Authorize</b>.</p>
      <a class="btn pri" href="/admin/smugmug/connect">Connect SmugMug account</a>
      <p class="muted small" style="margin-top:12px">Callback URL used: ${h(callbackUrl)}</p>`;
  }
  return page('Settings', `<main class="wrap narrow">${flash(error)}${flash(notice, 'ok')}
<h1>Settings</h1>
<section class="panel"><h4>Your account</h4><p><b>${h(user.name)}</b> · ${h(user.email)}${user.isAdmin ? ' · <span class="chip gray">Admin</span>' : ''}</p></section>
<section class="panel"><h4>SmugMug storage</h4>${smug}</section></main>`, { user, active: 'settings', connected });
}

// ---------- Client selection page (public, via share link) ----------
export function clientPage({ g, owner, media, selectedIds, coverId }) {
  const locked = Boolean(g.submitted_at);
  const t = encodeURIComponent(g.share_token);
  const tiles = media
    .map((m) => {
      const on = selectedIds.has(m.id);
      return `<div class="tile ${on ? 'selring' : ''}" data-id="${m.id}">
  <a href="/media/${m.id}/view?t=${t}" target="_blank" rel="noopener"><img loading="lazy" src="/media/${m.id}/thumb?t=${t}" alt=""></a>
  ${m.is_video ? '<span class="vbadge">▶ VIDEO</span>' : ''}
  <button class="heart ${on ? 'on' : ''}" ${locked ? 'disabled' : ''} aria-label="Select">♥</button>
</div>`;
    })
    .join('');
  return page(g.title, `
<div class="ccover">${coverId ? `<img src="/media/${coverId}/thumb?t=${t}" alt="">` : ''}<div class="sh"></div>
  <div class="ctext"><p class="kicker">${h(owner)} · SELECT YOUR PHOTOS</p><h1>${h(g.title)}</h1>
  <p>${locked ? 'Thank you! Your selection has been sent.' : 'Tap the ♥ on the photos you want. Your selection is saved automatically.'}</p></div></div>
<div class="cbar" id="cbar" data-token="${h(g.share_token)}" data-locked="${locked ? 1 : 0}">
  <div class="count"><b>♥ <span id="cnt">${selectedIds.size}</span></b> selected <span class="muted">of ${media.length}</span></div>
  <div class="seg small"><a href="#" class="on" data-f="all">All</a><a href="#" data-f="mine">Only my selection</a></div>
  <div class="sp"></div>
  ${locked ? '<span class="chip ok">✓ Submitted</span>' : '<button class="btn gold" id="submitBtn">Submit selection →</button>'}
</div>
<main class="cgrid" id="cgrid">${tiles || '<div class="empty">No photos yet.</div>'}</main>
<dialog id="submitDlg"><form method="post" action="/s/${t}/submit">
  <h3>Submit your selection</h3><p class="sub">You selected <b id="cnt2">0</b> photos. After submitting you can’t change it (the studio can unlock it for you).</p>
  <label>Your name</label><input name="name" required maxlength="80" placeholder="Your name">
  <label>Message (optional)</label><textarea name="note" maxlength="500" rows="3" placeholder="e.g. Please include all varmala photos"></textarea>
  <div class="row-end"><button type="button" class="btn" onclick="this.closest('dialog').close()">Back</button><button class="btn gold">Submit</button></div>
</form></dialog>`, { bodyClass: 'client', script: 'client.js' });
}

export const message = (title, text, user = null) =>
  page(title, `<main class="wrap narrow"><h1>${h(title)}</h1><p class="sub" style="margin:10px 0 20px">${h(text)}</p><a class="btn" href="${user ? '/dashboard' : '/'}">← Back</a></main>`, { user });

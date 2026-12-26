// Admin Panel (admin.html). Tabs: #overview #users #plans #payments #websites #security #settings
(() => {
  const { api, esc, n, toast, modal } = SG;
  const $app = document.getElementById('app');
  let me = null, site = {}, setupFile = "", isReset = false;

  async function boot() {
    const j = await api('me');
    SG.csrf = j.csrf; me = j.user; site = j.site;
    if (j.setup_needed && !(me && me.role === 'admin')) { setupFile = j.setup_file || ""; isReset = !!j.setup_reset; return renderSetup(); }
    if (!me || me.role !== 'admin') return renderLogin(me ? 'This account is not an admin.' : '');
    route();
  }
  window.addEventListener('hashchange', () => me && me.role === 'admin' && route());
  boot().catch((e) => ($app.innerHTML = `<div class="loading">${esc(e.message)}</div>`));

  // hash like  #settings?ok=message
  function parseHash() {
    const [tab, qs] = location.hash.replace(/^#/, '').split('?');
    return { tab: tab || 'overview', params: new URLSearchParams(qs || '') };
  }

  async function route() {
    const { tab, params } = parseHash();
    if (params.get('ok')) toast(params.get('ok'));
    if (params.get('e')) toast(params.get('e'), true);
    if (params.toString()) history.replaceState(null, '', '#' + tab);
    try {
      if (tab === 'users') await renderUsers();
      else if (tab === 'plans') await renderPlans();
      else if (tab === 'payments') await renderPayments();
      else if (tab === 'websites') await renderSites();
      else if (tab === 'security') await renderSecurity();
      else if (tab === 'settings') await renderSettings();
      else await renderOverview();
    } catch (e) {
      if (e.code === 'LOGIN' || e.code === 'ADMIN') return renderLogin();
      shell(tab, `<div class="flash err">${esc(e.message)}</div>`);
    }
  }

  function shell(tab, body) {
    SG.footer(site, true);
    const t = (k, l) => ['#' + k, l, tab === k];
    $app.innerHTML = SG.header({ site: site.name, home: './', user: me, chip: '<span class="chip gray hide-sm">Admin</span>',
      links: [t('overview', 'Overview'), t('users', 'Users'), t('plans', 'Plans'), t('payments', 'Payments'), t('websites', 'Websites'), t('security', 'Security'), t('settings', 'Settings')],
      menu: [['app#/dashboard', 'My galleries'], ['./', 'Open website']] }) + `<main class="wrap">${body}</main>`;
    document.getElementById('logout').onclick = async () => { await api('logout', {}); location.href = location.pathname; };
  }

  // ------------------------------------------------------------------ setup / login
  function renderSetup() {
    $app.innerHTML = `<main class="wrap narrow" style="padding-top:60px"><h1>${isReset ? 'Set a new admin login' : 'Create admin account'}</h1>
      <p class="sub">${isReset ? 'Your galleries, users and settings stay as they are.' : 'First time only.'} Open hPanel → File Manager and open this file — the 8-character code is written inside it:</p>
      <p class="copybox" style="margin:8px 0 4px"><input readonly value="${esc(setupFile || 'SETUP_CODE.php')}"></p>
      <p class="hint">In File Manager it is in the same folder as <b>admin.html</b> and <b>api.php</b> (refresh the file list if you don't see it). The code is 8 characters, like <b>0F66346D</b>.</p>
      <section class="panel"><div id="err"></div><form id="f">
        <label>Setup code</label><input name="code" required placeholder="8 characters, e.g. 0F66346D" autocomplete="off" maxlength="200">
        <label>Your name</label><input name="name" required maxlength="80">
        <label>Admin email (for login)</label><input name="email" type="email" required>
        <label>Password</label><input name="password" type="password" required minlength="8" placeholder="At least 8 characters" autocomplete="new-password"><label class="showpw"><input type="checkbox" data-showpw> Show password</label>
        <div class="row-end"><button class="btn pri">${isReset ? 'Save new login' : 'Create admin'}</button></div></form></section></main>`;
    const f = document.getElementById('f');
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      try { await SG.busy(f.querySelector('button'), () => api('setup_admin', SG.formData(f))); location.hash = '#settings'; boot(); }
      catch (err) { document.getElementById('err').innerHTML = `<div class="flash err">${esc(err.message)}</div>`; }
    });
  }

  function renderLogin(msg = '') {
    $app.innerHTML = `<main class="wrap narrow" style="padding-top:60px;max-width:440px"><div class="logo" style="margin-bottom:20px"><i></i>${esc(site.name)}</div>
      <h1>Admin login</h1><section class="panel"><div id="err">${msg ? `<div class="flash err">${esc(msg)}</div>` : ''}</div><form id="f">
        <label>Email</label><input name="email" type="email" required autocomplete="email">
        <label>Password</label><input name="password" type="password" required autocomplete="current-password"><label class="showpw"><input type="checkbox" data-showpw> Show password</label>
        <button class="btn pri block">Log in →</button></form>
        ${site.mail_ready ? '<p class="note"><a href="#" id="forgot">Forgot password?</a></p>' : ''}
        <details style="margin-top:16px"><summary>${site.mail_ready ? 'Email not working?' : 'Forgot admin password?'}</summary><ol style="margin:10px 0 0 18px;line-height:1.7"><li>Open Hostinger hPanel → File Manager.</li><li>In the folder that has <b>admin.html</b>, make an empty file named <b>RESET_ADMIN.txt</b>.</li><li>Reload this page. It will ask for a code and your new email and password. Google Authenticator is turned off too, so this also works if the phone is lost.</li></ol></details></section></main>`;
    const f = document.getElementById('f');
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      try { const j = await SG.busy(f.querySelector('button'), () => api('login', SG.formData(f))); if (j.need_code) SG.loginCode(boot); else boot(); }
      catch (err) { document.getElementById('err').innerHTML = `<div class="flash err">${esc(err.message)}</div>`; }
    });
    const fg = document.getElementById('forgot');
    if (fg) fg.onclick = (e) => { e.preventDefault(); SG.forgot({ email: f.elements.email.value, min: 8, done: boot }); };
  }

  // ------------------------------------------------------------------ overview
  async function renderOverview() {
    const j = await api('admin_stats');
    const s = j.stats; site = j.site;
    const warn = [];
    if (!j.totp_on) warn.push('<b>Anyone who knows your password can open this admin panel.</b> Add Google Authenticator, it takes 2 minutes. <a href="#security">Turn it on →</a>');
    if (!site.smug_connected) warn.push('Storage (SmugMug) is not connected — users cannot upload. <a href="#settings">Connect now →</a>');
    if (s.pending_payments > 0) warn.push(`<b>${n(s.pending_payments)} UPI payment${s.pending_payments > 1 ? 's' : ''} waiting for your approval.</b> <a href="#payments">Check &amp; approve →</a>`);
    if (site.pay_mode === 'manual' && !site.manual_ready) warn.push('Payment is in <b>Manual (UPI scanner)</b> mode but no UPI QR / UPI ID is added — users cannot pay. <a href="#settings">Add UPI scanner →</a>');
    if (j.biz_missing && j.biz_missing.length) warn.push(`Contact and policy pages need your ${esc(j.biz_missing.join(', '))}. Razorpay asks for these. <a href="#settings">Add now →</a>`);
    if (site.pay_mode === 'razorpay' && !site.payments_ready) warn.push('Razorpay keys are not set — users cannot pay online. <a href="#settings">Add keys →</a>');
    shell('overview', `${warn.map((w) => `<div class="flash warn">${w}</div>`).join('')}
      <div class="stats">
        <div class="stat"><span>Total users</span><b>${n(s.users)}</b></div>
        <div class="stat"><span>Active plans</span><b style="color:var(--green)">${n(s.active)}</b></div>
        <div class="stat"><span>Expired plans</span><b style="color:#a06a12">${n(s.expired)}</b></div>
        <div class="stat"><span>New users this month</span><b>${n(s.new_month)}</b></div>
        <div class="stat"><span>Revenue this month</span><b>${SG.rupees(s.revenue_month)}</b></div>
        <div class="stat"><span>Total revenue</span><b>${SG.rupees(s.revenue_total)}</b></div>
        <div class="stat"><span>Galleries / files</span><b>${n(s.galleries)} / ${n(s.files)}</b></div>
        <div class="stat"><span>Storage used</span><b>${SG.bytes(s.bytes)}</b></div>
      </div>
      ${j.purging.length ? `<section class="panel"><h4>🗑 Files to be deleted <span class="muted" style="font-weight:400">(plan ended ${j.keep_days} days ago or more; add days to a user to stop it)</span></h4><div class="tbl-wrap"><table class="tbl"><tbody>
        ${j.purging.map((x) => `<tr><td><b>${esc(x.name)}</b><div class="sub2">${esc(x.email)}</div></td><td>Ended ${SG.date(x.plan_expires_at)}</td><td><span class="chip sel">Deletes ${SG.date(x.purge_at)}</span></td>
          <td class="r">${x.phone ? `<a class="btn sm gold" target="_blank" rel="noopener" href="${SG.waLink(x.phone, `Hello ${x.name}, your ${site.name} plan has ended. Your photos and videos will be deleted on ${SG.date(x.purge_at)}. Please recharge before then to keep them.`)}">WhatsApp</a>` : ''}</td></tr>`).join('')}
        </tbody></table></div></section>` : ''}
      ${j.expiring.length ? `<section class="panel"><h4>⚠️ Plans ending in the next 5 days</h4><div class="tbl-wrap"><table class="tbl"><tbody>
        ${j.expiring.map((x) => `<tr><td><b>${esc(x.name)}</b><div class="sub2">${esc(x.email)}</div></td><td>${esc(x.plan_name || 'Plan')}</td><td>Ends ${SG.date(x.plan_expires_at)}</td>
          <td class="r">${x.phone ? `<a class="btn sm gold" target="_blank" rel="noopener" href="${SG.waLink(x.phone, `Hello ${x.name}, your ${site.name} plan ends on ${SG.date(x.plan_expires_at)}. Please recharge to keep using the service. Recharge here: ${location.origin + location.pathname.replace(/admin(?=(\.html)?$)/, 'app')}#/plan`)}">Remind on WhatsApp</a>` : '<span class="muted">no mobile</span>'}</td></tr>`).join('')}
        </tbody></table></div></section>` : ''}
      <section class="panel"><h4>Storage</h4><p>${site.smug_connected ? `<span class="chip ok"><span class="dot"></span>SmugMug connected</span> as <b>${esc(j.smug_nick)}</b> · files go to the folder <b>Studio Gallery</b>` : '<span class="chip wait">Not connected</span>'}</p></section>`);
  }

  // ------------------------------------------------------------------ photographers' websites and domains
  async function renderSites() {
    const j = await api('admin_sites'), L = j.sites, D = L.filter((s) => s.domain.name);
    const short = (u) => esc(u.replace(/^https?:\/\/|\/$/g, ''));
    const status = (s) => s.blocked ? '<span class="chip sel">Stopped by you</span>' : s.public ? '<span class="chip ok">Live</span>' : s.live ? '<span class="chip wait">Paused, no plan</span>' : '<span class="chip gray">Not launched</span>';
    const yes = (on, checked) => on ? '<span class="chip ok">✓ Correct</span>' : checked ? '<span class="chip sel">✗ Not yet</span>' : '<span class="chip gray">Not checked</span>';
    const dst = { live: '<span class="chip ok">Live</span>', off: '<span class="chip gray">Turned off</span>' };
    shell('websites', `<div class="top"><div><h1>Websites</h1><p class="sub">${n(L.filter((s) => s.public).length)} live, ${n(L.length)} in total</p></div></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Studio</th><th>Address</th><th>Status</th><th>First launch</th><th></th></tr></thead><tbody>
      ${L.map((s) => `<tr><td><b>${esc(s.title)}</b><div class="sub2">${esc(s.email)}</div></td><td><a href="${esc(s.path_url)}" target="_blank" rel="noopener">/s/${esc(s.slug)}</a></td><td>${status(s)}</td><td>${SG.date(s.launched_at)}</td>
        <td class="r">${s.domain.name ? '' : `<button class="btn sm" data-a="domain" data-id="${s.id}">Add domain</button> `}<button class="btn sm ${s.blocked ? '' : 'danger-outline'}" data-a="${s.blocked ? 'unblock' : 'block'}" data-id="${s.id}">${s.blocked ? 'Allow again' : 'Stop'}</button></td></tr>`).join('') || '<tr><td colspan="5" class="muted">No studio has opened My website yet.</td></tr>'}
      </tbody></table></div>
      <div class="top" style="margin-top:34px"><div><h1>Domains</h1><p class="sub">Connect a photographer’s own domain to their website.</p></div></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Studio</th><th>Domain</th><th>DNS</th><th>SSL</th><th>Status</th><th></th></tr></thead><tbody>
      ${D.map((s) => { const d = s.domain, b = (a, l, c = '') => `<button class="btn sm ${c}" data-a="${a}" data-id="${s.id}">${l}</button>`; return `<tr><td><b>${esc(s.title)}</b><div class="sub2">${s.phone ? `<a href="${SG.waLink(s.phone, '')}" target="_blank" rel="noopener">${esc(s.phone)}</a>` : esc(s.email)}</div></td>
        <td><a href="https://${esc(d.name)}" target="_blank" rel="noopener">${esc(d.name)}</a></td><td>${yes(d.dns, d.checked)}${d.note ? `<div class="sub2 wrapt">${esc(d.note)}</div>` : ''}</td><td>${yes(d.ssl, d.checked)}</td>
        <td>${dst[d.status] || (d.dns ? '<span class="chip wait">Waiting for you</span>' : '<span class="chip gray">Waiting for studio</span>')}</td>
        <td class="r">${b('check', 'Check')} ${d.status === 'live' ? b('domain_off', 'Turn off', 'danger-outline') : b('approve', 'Approve', d.dns ? 'pri' : '')} ${b('remove', 'Remove', 'danger-outline')}</td></tr>`; }).join('') || '<tr><td colspan="6" class="muted">No domains yet. A studio adds it in My website, or press Add domain above.</td></tr>'}
      </tbody></table></div>
      <div class="two" style="margin-top:22px"><section class="panel"><h4>Connecting a domain</h4><ol class="steps"><li>The photographer adds the two DNS records shown in My website.</li><li>Press <b>Check</b> until DNS is correct.</li><li>In Hostinger hPanel, add the domain so that it opens this website’s folder, and turn on SSL.</li><li>Press <b>Approve</b>. Their website opens on the domain.</li></ol></section>
      <section class="panel"><h4>Server IP for the A record</h4><p class="sub">Photographers see this number. Now: <b>${esc(j.ips.join(', ') || 'not found')}</b>${j.server_ip ? '' : ' (found automatically)'}</p>
        <form class="linkrow" id="ipf" style="margin-top:12px"><input name="ip" aria-label="Server IP" placeholder="IP address from hPanel" value="${esc(j.server_ip)}"><button class="btn">Save</button></form></section></div>`);
    const send = async (btn, data) => { try { const r = await SG.busy(btn, () => api('admin_site_action', data)); toast(r.message); } catch (e) { toast(e.message, true); } renderSites(); };
    document.getElementById('ipf').addEventListener('submit', (e) => { e.preventDefault(); send(e.submitter, { action: 'server_ip', ip: e.target.ip.value.trim() }); });
    document.querySelectorAll('[data-a]').forEach((b) => (b.onclick = () => {
      const id = Number(b.dataset.id), s = L.find((x) => x.id === id), a = b.dataset.a;
      if (a === 'domain') return modal(`<form><h3>Add domain</h3><p class="sub">${esc(s.title)}</p><input name="domain" required placeholder="vermafilms.com" autocapitalize="none" spellcheck="false" autofocus><div class="row-end"><button type="button" class="btn" data-close>Cancel</button><button class="btn pri">Add domain</button></div></form>`, (d) => {
        d.querySelector('form').addEventListener('submit', async (e) => { e.preventDefault(); try { const r = await SG.busy(d.querySelector('.pri'), () => api('admin_site_action', { id, action: 'domain', domain: e.target.domain.value })); d.close(); toast(r.message); renderSites(); } catch (err) { toast(err.message, true); } });
      });
      if (a === 'block' && !confirm(`Stop the website of ${s.title}? Visitors will see “paused”.`)) return;
      if (a === 'remove') { if (confirm(`Remove ${s.domain.name} from ${s.title}?`)) send(b, { id, action: 'domain', domain: '' }); return; }
      send(b, { id, action: a });
    }));
  }

  // ------------------------------------------------------------------ users
  let userSearch = '';
  async function renderUsers() {
    const j = await api('admin_users', { q: userSearch });
    const now = j.now, planName = (u) => `<div class="sub2">${esc(u.plan_name || 'Free trial or days added by you')}</div>`;
    const status = (u) => {
      if (u.status === 'blocked') return '<span class="chip sel">Blocked</span>';
      if (u.role === 'admin') return '<span class="chip badge-admin">Admin</span>';
      if (u.plan_expires_at > now && u.plan_expires_at - now <= 5 * 86400) return `<span class="chip wait">Ends in ${Math.max(1, Math.ceil((u.plan_expires_at - now) / 86400))} day(s) · ${SG.date(u.plan_expires_at)}</span>${planName(u)}`;
      if (u.plan_expires_at > now) return `<span class="chip ok">Active till ${SG.date(u.plan_expires_at)}</span>${planName(u)}`;
      if (u.plan_expires_at > 0) return `<span class="chip wait">Expired ${SG.date(u.plan_expires_at)}</span>${u.purge_at ? `<div class="sub2" style="color:var(--red)">Files delete ${SG.date(u.purge_at)}</div>` : u.purged_at ? `<div class="sub2">Files deleted ${SG.date(u.purged_at)}</div>` : ''}`;
      return '<span class="chip gray">No plan</span>';
    };
    shell('users', `<div class="top"><div><h1>Users</h1><p class="sub">${n(j.users.length)} accounts · who is using your website</p></div></div>
      <form class="searchbar" id="sf"><input name="q" placeholder="Search name, email or mobile" value="${esc(userSearch)}"><button class="btn">Search</button></form>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>User</th><th>Mobile</th><th>Plan</th><th>Usage</th><th>Paid</th><th>Joined / last login</th><th></th></tr></thead><tbody>
      ${j.users.map((u) => `<tr>
        <td><b>${esc(u.name)}</b><div class="sub2">${esc(u.email)}</div></td>
        <td>${u.phone ? `<a href="${SG.waLink(u.phone, '')}" target="_blank" rel="noopener">${esc(u.phone)}</a>` : '—'}</td>
        <td>${status(u)}</td>
        <td>${n(u.galleries)} galler${u.galleries == 1 ? "y" : "ies"}<div class="sub2">${n(u.files)} files · ${SG.bytes(u.bytes)}</div></td>
        <td>${SG.rupees(u.paid_total)}</td>
        <td>${SG.date(u.created_at)}<div class="sub2">${u.last_login_at ? 'last ' + SG.dateTime(u.last_login_at) : ''}</div></td>
        <td class="r"><div class="btnrow" style="flex-wrap:nowrap;justify-content:flex-end">${u.role === 'admin' ? '' : `<button class="btn sm gold" data-act="${u.id}">${u.plan_expires_at > now ? 'Add plan' : 'Activate'}</button>${u.plan_expires_at > now ? `<button class="btn sm danger" data-deact="${u.id}">Deactivate</button>` : ''}`}
          <button class="btn sm" data-u="${u.id}">Manage</button></div></td></tr>`).join('') || '<tr><td colspan="7" class="muted">No users found.</td></tr>'}
      </tbody></table></div>`);
    document.getElementById('sf').addEventListener('submit', (e) => { e.preventDefault(); userSearch = new FormData(e.target).get('q'); renderUsers(); });
    document.querySelectorAll('[data-u]').forEach((b) => b.addEventListener('click', () => manageUser(j.users.find((u) => u.id == b.dataset.u), now)));
    document.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => activatePlan(j.users.find((u) => u.id == b.dataset.act))));
    document.querySelectorAll('[data-deact]').forEach((b) => b.addEventListener('click', () => deactivatePlan(j.users.find((u) => u.id == b.dataset.deact))));
  }

  async function deactivatePlan(u) {
    if (!confirm(`Deactivate ${u.name}'s plan now?\n\nUploads and client links will stop.${site.keep_days && u.files > 0 ? ` Files are kept for ${site.keep_days} days and then deleted, unless you activate the plan again.` : ' Files are kept.'}`)) return;
    try { const r = await api('admin_user_action', { id: u.id, action: 'end_plan' }); toast(r.message); renderUsers(); } catch (err) { toast(err.message, true); }
  }

  // Activate (or extend) a plan for a user — e.g. after they paid you directly
  async function activatePlan(u) {
    const pl = (await api('admin_plans')).plans.filter((p) => p.active == 1);
    if (!pl.length) return toast('Add a plan first (Plans & Pricing).', true);
    const now = Date.now() / 1000;
    modal(`<form><h3>Activate plan — ${esc(u.name)}</h3><p class="sub">${esc(u.email)}${u.plan_expires_at > now ? ' · active till ' + SG.date(u.plan_expires_at) : ''}</p>
      <label style="margin-top:12px">Plan</label>
      <div class="fopts">${pl.map((p, i) => `<label class="fopt"><input type="radio" name="plan" value="${p.id}" ${i === 0 ? 'checked' : ''}> <b>${esc(p.name)}</b> — ${SG.rupees(p.price_paise)} · ${n(p.days)} days</label>`).join('')}</div>
      ${u.plan_expires_at > now ? `<label style="margin-top:12px">Start</label><div class="fopts"><label class="fopt"><input type="radio" name="start" value="add" checked> After the current plan (days are added)</label><label class="fopt"><input type="radio" name="start" value="today"> From today (the days left are dropped)</label></div>` : ''}
      <p class="hint" id="till" style="margin-top:10px"></p>
      <label style="margin-top:12px">Amount received ₹ <span class="muted">(saved in Payments — leave empty for free)</span></label><input name="amount" type="number" min="0" step="1">
      <div class="row-end"><button type="button" class="btn" data-close>Cancel</button><button class="btn gold">Activate plan</button></div></form>`, (d) => {
      const f = d.querySelector('form');
      const till = () => { const p = pl.find((x) => x.id == f.plan.value); d.querySelector('#till').innerHTML = `New end date: <b>${SG.date((f.start && f.start.value === 'add' ? u.plan_expires_at : now) + p.days * 86400)}</b>`; };
      const setAmt = () => { const p = pl.find((x) => x.id == f.plan.value); f.amount.value = p ? p.price_paise / 100 : ''; till(); };
      f.querySelectorAll('[name=start]').forEach((r) => (r.onchange = till));
      f.querySelectorAll('[name=plan]').forEach((r) => r.onchange = setAmt); setAmt();
      f.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          const r = await SG.busy(f.querySelector('.gold'), () => api('admin_user_action', { id: u.id, action: 'activate_plan', plan_id: f.plan.value, amount: f.amount.value, start: f.start ? f.start.value : 'add' }));
          d.close(); toast(r.message); renderUsers();
        } catch (err) { toast(err.message, true); }
      });
    });
  }

  const day = (t) => new Date(t * 1000).toLocaleDateString('en-CA');   // 2026-12-31
  function manageUser(u, now) {
    const act = async (data, d) => {
      try { const r = await api('admin_user_action', { id: u.id, ...data }); return r; }
      catch (err) { toast(err.message, true); throw err; }
    };
    modal(`<h3>${esc(u.name)}</h3><p class="sub">${esc(u.email)} · ${esc(u.phone || 'no mobile')}</p>
      <p style="margin-top:10px">Plan: <b>${u.plan_expires_at > now ? esc(u.plan_name ? u.plan_name + ', active till ' : 'Active till ') + SG.date(u.plan_expires_at) : u.plan_expires_at ? 'Expired on ' + SG.date(u.plan_expires_at) : 'No plan'}</b></p>
      <h4 style="margin-top:18px">Reset password</h4>
      <p class="hint">Leave empty to create a random password. Then send it to the user on WhatsApp.</p>
      <div class="copybox" style="margin-top:8px"><input id="np" placeholder="New password (optional)"><button class="btn sm" id="rp">Reset</button></div>
      <h4 style="margin-top:18px">Add some days</h4>
      <p class="hint">For a gift or a few extra days. For a monthly or yearly plan use “${u.plan_expires_at > now ? 'Add plan' : 'Activate plan'}” below.</p>
      <div class="copybox" style="margin-top:8px"><input id="days" type="number" min="1" value="30" style="max-width:100px"><span style="align-self:center">days</span>
        <input id="amt" type="number" min="0" placeholder="Amount ₹ (optional)" style="max-width:170px"><button class="btn sm" id="ext">Add days</button></div>
      ${u.role === 'admin' ? '' : `<h4 style="margin-top:18px">Change the end date</h4>
      <p class="hint">The plan works until the end of this day. Choose an earlier or a later date.</p>
      <div class="copybox" style="margin-top:8px"><input id="ed" type="date" style="max-width:190px" value="${day(Math.max(now, u.plan_expires_at))}" min="${day(now)}"><button class="btn sm" id="edb">Save date</button></div>`}
      <h4 style="margin-top:18px">Edit details</h4>
      <div class="form-grid"><div><label>Name</label><input id="en" value="${esc(u.name)}"></div><div><label>Mobile</label><input id="eph" value="${esc(u.phone)}"></div>
        <div class="full"><label>Email (login)</label><input id="ee" value="${esc(u.email)}"></div></div>
      <div class="row-end" style="justify-content:space-between;flex-wrap:wrap">
        <div class="btnrow">${u.role !== 'admin' ? (u.status === 'blocked' ? '<button class="btn sm" id="ub">Unblock</button>' : '<button class="btn sm danger-outline" id="bl">Block user</button>') : ''}
          ${u.role !== 'admin' ? (u.plan_expires_at > now ? '<button class="btn sm gold" id="actp">Add plan</button><button class="btn sm danger" id="endp">Deactivate plan</button>' : '<button class="btn sm gold" id="actp">Activate plan</button>') : ''}
          ${u.role !== 'admin' ? '<button class="btn sm danger" id="delu">🗑 Delete user</button>' : ''}</div>
        <div class="btnrow"><button class="btn" data-close>Close</button><button class="btn pri" id="sv">Save details</button></div></div>`, (d) => {
      const $ = (id) => d.querySelector('#' + id);
      $('rp').onclick = async () => {
        const r = await act({ action: 'reset_password', password: $('np').value });
        d.close();
        const msg = `Hello ${u.name}, your new password for ${site.name} is: ${r.password}\nLogin email: ${u.email}\nPlease change it from the Account page after login.`;
        modal(`<h3>New password set ✓</h3><p class="sub">Send this to ${esc(u.name)}:</p><div class="pwbox">${esc(r.password)}</div>
          <div class="row-end">${u.phone ? `<a class="btn gold" target="_blank" rel="noopener" href="${SG.waLink(u.phone, msg)}">Send on WhatsApp</a>` : ''}
          <button class="btn" id="cpy">Copy message</button><button class="btn pri" data-close>Done</button></div>`, (d2) => { d2.querySelector('#cpy').onclick = () => SG.copy(msg); });
      };
      $('ext').onclick = async () => { const r = await act({ action: 'extend', days: $('days').value, amount: $('amt').value, record_payment: $('amt').value ? 1 : 0 }); toast(r.message); d.close(); renderUsers(); };
      if ($('edb')) $('edb').onclick = async () => { const r = await act({ action: 'set_end', date: $('ed').value }); toast(r.message); d.close(); renderUsers(); };
      $('sv').onclick = async () => { const r = await act({ action: 'edit', name: $('en').value, phone: $('eph').value, email: $('ee').value, password: $('np').value }); toast(r.message); d.close(); renderUsers(); };
      if ($('bl')) $('bl').onclick = async () => { if (!confirm('Block this user? They will not be able to log in.')) return; const r = await act({ action: 'block' }); toast(r.message); d.close(); renderUsers(); };
      if ($('ub')) $('ub').onclick = async () => { const r = await act({ action: 'unblock' }); toast(r.message); d.close(); renderUsers(); };
      if ($('delu')) $('delu').onclick = () => {
        d.close();
        modal(`<form><h3 style="color:var(--red)">Delete ${esc(u.name)} completely?</h3>
          <p class="sub">This removes the account <b>${esc(u.email)}</b>, all <b>${n(u.galleries)}</b> galleries and all <b>${n(u.files)}</b> photos &amp; videos from SmugMug. Client links stop working. <b>This cannot be undone.</b></p>
          <p class="hint" style="margin-top:8px">Payment records are kept for your accounts.</p>
          <label style="margin-top:14px">Type <b>DELETE</b> to confirm</label><input name="c" autocomplete="off" placeholder="DELETE">
          <div class="row-end"><button type="button" class="btn" data-close>Cancel</button><button class="btn danger-solid" disabled>Delete forever</button></div></form>`, (d2) => {
          const f = d2.querySelector('form'), b = f.querySelector('.danger-solid');
          f.c.oninput = () => { b.disabled = f.c.value.trim() !== 'DELETE'; };
          f.addEventListener('submit', async (e) => {
            e.preventDefault();
            try {
              const r = await SG.busy(b, () => api('admin_user_action', { id: u.id, action: 'delete', confirm: f.c.value.trim(), force: f.dataset.force ? 1 : 0 }));
              toast(r.message); d2.close(); renderUsers();
            } catch (err) {
              if (err.code !== 'SMUG_DELETE') return toast(err.message, true);
              f.dataset.force = '1';
              b.textContent = 'Delete from website anyway';
              f.querySelector('.hint').innerHTML = '<b style="color:var(--red)">' + esc(err.message) + '</b><br>Best: open Settings → Connect SmugMug account, then delete again. Or press the button to remove the user from the website now and delete the albums in SmugMug yourself.';
            }
          });
        });
      };
      if ($('endp')) $('endp').onclick = () => { d.close(); deactivatePlan(u); };
      if ($('actp')) $('actp').onclick = () => { d.close(); activatePlan(u); };
    });
  }

  // ------------------------------------------------------------------ plans
  async function renderPlans() {
    const j = await api('admin_plans');
    shell('plans', `<div class="top"><div><h1>Plans &amp; Pricing</h1><p class="sub">Users see active plans on their Plan page. Change the price or the % offer any time. The website and the Plan page show it at once. Plans already bought do not change.</p></div>
      <button class="btn pri" id="add">＋ Add plan</button></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Plan</th><th>Price users pay</th><th>Duration</th><th>Storage</th><th>Status</th><th></th></tr></thead><tbody>
      ${j.plans.map((p) => `<tr><td><b>${esc(p.name)}</b><div class="sub2">${esc(p.description)}</div></td><td><b>${SG.rupees(p.price_paise)}</b>${+p.mrp_paise > +p.price_paise ? ` <s class="muted">${SG.rupees(p.mrp_paise)}</s> <span class="chip ok">${Math.round((1 - p.price_paise / p.mrp_paise) * 100)}% OFF</span>` : ''}${p.offer_label ? `<div class="sub2">${esc(p.offer_label)}</div>` : ''}</td><td>${n(p.days)} days</td>
        <td>${esc(p.storage)}</td><td>${p.active == 1 ? '<span class="chip ok">Shown to users</span>' : '<span class="chip gray">Hidden</span>'}</td>
        <td class="r"><button class="btn sm" data-p="${p.id}">Edit</button></td></tr>`).join('')}
      </tbody></table></div>`);
    document.getElementById('add').onclick = () => editPlan({ name: '', price_paise: 79900, mrp_paise: 0, offer_label: '', days: 30, storage: 'Unlimited', description: '', active: 1, sort: 0 });
    document.querySelectorAll('[data-p]').forEach((b) => b.addEventListener('click', () => editPlan(j.plans.find((p) => p.id == b.dataset.p))));
  }

  function editPlan(p) {
    modal(`<form><h3>${p.id ? 'Edit plan' : 'New plan'}</h3>
      <div class="form-grid">
        <div class="full"><label>Plan name</label><input name="name" required maxlength="60" value="${esc(p.name)}" placeholder="e.g. Unlimited Monthly"></div>
        <div><label>Original price (₹) <span class="muted">— shown crossed out</span></label><input name="mrp" type="number" min="0" step="1" value="${+p.mrp_paise ? p.mrp_paise / 100 : ''}" placeholder="e.g. 799 (leave empty for no offer)"></div>
        <div><label>Offer / final price (₹) <span class="muted">— user pays this</span></label><input name="price" type="number" min="1" step="1" required value="${p.price_paise / 100}"></div>
        <div><label>Offer <span class="muted">— % off</span></label><input name="off" type="number" min="0" max="99" step="1" placeholder="0"><p class="hint">Type the % and the final price is worked out from the original price. 0 = no offer.</p></div>
        <div class="full"><p class="hint" id="offPrev"></p></div>
        <div class="full"><label>Offer label (optional)</label><input name="offer_label" maxlength="40" value="${esc(p.offer_label || '')}" placeholder="e.g. Launch offer · Diwali offer"></div>
        <div><label>Duration (days)</label><input name="days" type="number" min="1" required value="${p.days}"><p class="hint">30 = 1 month, 365 = 1 year</p></div>
        <div><label>Storage</label><input name="storage" maxlength="40" value="${esc(p.storage)}"></div>
        <div><label>Order</label><input name="sort" type="number" value="${p.sort || 0}"><p class="hint">Lower number shows first</p></div>
        <div class="full"><label>Extra line (optional)</label><input name="description" maxlength="300" value="${esc(p.description)}"></div>
        <div class="full" style="margin-top:14px"><label class="switch"><input type="checkbox" name="active" value="1" ${p.active == 1 ? 'checked' : ''}> Show this plan to users</label></div>
      </div>
      <div class="row-end"><button type="button" class="btn" data-close>Cancel</button><button class="btn pri">Save plan</button></div></form>`, (d) => {
      const f = d.querySelector('form');
      const prev = () => {
        const m = +f.mrp.value, pr = +f.price.value, el = d.querySelector('#offPrev');
        el.innerHTML = m > pr && pr > 0 ? `Users will see: <s>₹${m.toLocaleString('en-IN')}</s> <b>₹${pr.toLocaleString('en-IN')}</b> · <b style="color:var(--green)">${Math.round((1 - pr / m) * 100)}% OFF</b>`
          : pr > 0 ? `Users will see: <b>₹${pr.toLocaleString('en-IN')}</b> (no offer — original price empty or not higher)` : '';
      };
      const pct = () => { const m = +f.mrp.value, pr = +f.price.value; f.off.value = m > pr && pr > 0 ? Math.round((1 - pr / m) * 100) : ''; };
      f.off.addEventListener('input', () => {
        const o = Math.max(0, Math.min(99, Math.round(+f.off.value || 0)));
        if (!+f.mrp.value) f.mrp.value = f.price.value;          // no original price yet: today's price becomes it
        if (+f.mrp.value) f.price.value = Math.max(1, Math.round(+f.mrp.value * (1 - o / 100)));
        prev();
      });
      f.mrp.addEventListener('input', () => { pct(); prev(); }); f.price.addEventListener('input', () => { pct(); prev(); }); pct(); prev();
      f.addEventListener('submit', async (e) => {
        e.preventDefault();
        const data = { ...SG.formData(f), id: p.id || 0, active: f.active.checked ? 1 : 0 };
        try { const r = await api('admin_plan_save', data); toast(r.message); d.close(); renderPlans(); } catch (err) { toast(err.message, true); }
      });
    });
  }

  // ------------------------------------------------------------------ payments
  async function renderPayments() {
    const j = await api('admin_payments');
    const chip = (p) => p.status === 'paid' ? '<span class="chip ok">Paid</span>'
      : p.status === 'pending' ? '<span class="chip wait">Waiting for approval</span>'
      : p.status === 'rejected' ? `<span class="chip sel">Rejected</span>${p.reject_reason ? `<div class="sub2">${esc(p.reject_reason)}</div>` : ''}`
      : p.status === 'created' ? '<span class="chip gray">Not completed</span>' : `<span class="chip gray">${esc(p.status)}</span>`;
    const ref = (p) => {
      if (p.source === 'upi') return `${p.utr ? `UTR <b>${esc(p.utr)}</b>` : 'UPI · no UTR given'}${p.proof ? `<div><a href="api.php?r=admin_payment_proof&id=${p.id}" target="_blank" rel="noopener">View screenshot</a></div>` : ''}`;
      return esc(p.payment_id || (p.source === 'manual' ? 'Manual · ' + (p.note || '') : p.order_id || ''));
    };
    const pending = j.payments.filter((p) => p.status === 'pending');
    shell('payments', `<div class="top"><div><h1>Payments</h1><p class="sub">UPI scanner payments wait here for your approval. Check the money reached your bank/UPI app (match the UTR), then press <b>Approve</b> — the user's plan starts at once.</p></div></div>
      ${pending.length ? `<div class="flash warn"><b>${pending.length} payment${pending.length > 1 ? 's' : ''} waiting for approval</b></div>` : ''}
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Date</th><th>User</th><th>Plan</th><th>Amount</th><th>Status</th><th>Reference</th><th></th></tr></thead><tbody>
      ${j.payments.map((p) => `<tr${p.status === 'pending' ? ' style="background:#fff8e6"' : ''}><td>${SG.dateTime(p.paid_at || p.created_at)}</td>
        <td><b>${esc(p.user_name || 'Deleted user')}</b><div class="sub2">${esc(p.user_email || '')}${p.user_phone ? ' · ' + esc(p.user_phone) : ''}</div></td>
        <td>${esc(p.plan_name)}<div class="sub2">${n(p.days)} days</div></td><td>${SG.rupees(p.amount_paise)}</td><td>${chip(p)}</td>
        <td class="sub2">${ref(p)}</td>
        <td>${p.status === 'pending' ? `<div class="btnrow" style="flex-wrap:nowrap"><button class="btn sm gold" data-ok="${p.id}">✓ Approve</button><button class="btn sm danger" data-no="${p.id}">Reject</button></div>` : ''}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">No payments yet.</td></tr>'}
      </tbody></table></div>`);
    const byId = (id) => j.payments.find((p) => String(p.id) === String(id));
    document.querySelectorAll('[data-ok]').forEach((b) => b.onclick = async () => {
      const p = byId(b.dataset.ok);
      if (!confirm(`Approve ${SG.rupees(p.amount_paise)} from ${p.user_name || p.user_email} ${p.utr ? '(UTR ' + p.utr + ')' : ''}?\n\nOnly approve after you see this money in your bank / UPI app.`)) return;
      try {
        const r = await SG.busy(b, () => api('admin_payment_review', { id: p.id, decision: 'approve' }));
        toast(r.message);
        if (p.user_phone) {
          const msg = `Hello ${p.user_name || ''}, your payment of ${SG.rupees(p.amount_paise)} is received. Your ${p.plan_name} plan on ${site.name || 'Studio Gallery'} is now active till ${SG.date(r.expires)}. Thank you!`;
          SG.modal(`<h3>Plan activated ✓</h3><p>${esc(r.message)}</p><p class="muted">Tell the user on WhatsApp (optional):</p>
            <div class="row-end"><button class="btn" data-close>Close</button><a class="btn gold" target="_blank" rel="noopener" href="${SG.waLink(p.user_phone, msg)}" data-close>Send on WhatsApp</a></div>`);
        }
        renderPayments();
      } catch (err) { toast(err.message, true); renderPayments(); }
    });
    document.querySelectorAll('[data-no]').forEach((b) => b.onclick = () => {
      const p = byId(b.dataset.no);
      SG.modal(`<form method="dialog" id="rjf"><h3>Reject payment?</h3><p class="muted">${esc(p.user_name || p.user_email)} · ${SG.rupees(p.amount_paise)} ${p.utr ? '· UTR ' + esc(p.utr) : ''}</p>
        <label>Reason (user will see this)</label><input name="reason" maxlength="200" value="Payment not received. Please check the UTR and try again.">
        <div class="row-end" style="margin-top:14px"><button type="button" class="btn" data-close>Cancel</button><button class="btn danger-solid">Reject payment</button></div></form>`, (d) => {
        const f = d.querySelector('#rjf');
        f.addEventListener('submit', async (e) => {
          e.preventDefault();
          try { const r = await SG.busy(f.querySelector('.danger-solid'), () => api('admin_payment_review', { id: p.id, decision: 'reject', reason: f.reason.value })); d.close(); toast(r.message); renderPayments(); }
          catch (err) { toast(err.message, true); }
        });
      });
    });
  }

  // ------------------------------------------------------------------ security
  async function renderSecurity(j) {
    j = j || await api('admin_security');
    shell('security', `<h1>Security</h1><p class="sub">Protect this admin panel</p>
      <section class="panel"><h4>Google Authenticator</h4>
        <p style="margin-bottom:10px">${j.totp_on ? '<span class="chip ok"><span class="dot"></span>On</span>' : '<span class="chip wait"><span class="dot"></span>Off</span>'}</p>
        <p class="sub">${j.totp_on ? `Login needs your password and the 6-digit code from your phone. ${n(j.backup_left)} backup code${j.backup_left === 1 ? '' : 's'} left.` : 'After the password, login will also ask for a 6-digit code from your phone. Someone who knows only the password cannot get in.'}</p>
        <div class="btnrow" style="margin-top:14px">${j.totp_on ? '<button class="btn sm" id="bk">New backup codes</button><button class="btn sm danger-outline" id="off">Turn off</button>' : '<button class="btn pri" id="on">Turn on</button>'}</div></section>
      <section class="panel"><h4>Admin password</h4><form id="cp" class="form-grid">
        <div class="full"><label>Current password</label><input type="password" name="current" required autocomplete="current-password"></div>
        <div><label>New password</label><input type="password" name="new" required minlength="8" autocomplete="new-password" placeholder="At least 8 characters"></div>
        <div><label>New password again</label><input type="password" name="new2" required minlength="8" autocomplete="new-password"></div>
        <div class="full"><label class="showpw"><input type="checkbox" data-showpw> Show password</label><p class="hint">Changing it logs out every other phone and computer.</p></div>
        <div class="full"><button class="btn">Change password</button></div></form></section>
      <section class="panel"><h4>Recent activity</h4><p class="sub">Every admin login also sends an email to ${esc(j.email)}.</p><div class="tbl-wrap" style="margin-top:12px"><table class="tbl"><thead><tr><th>Time</th><th>What</th><th>Details</th><th>Who</th></tr></thead><tbody>
        ${j.log.map((x) => `<tr><td>${SG.dateTime(x.at)}</td><td>${/^Wrong/.test(x.what) ? `<span class="chip sel">${esc(x.what)}</span>` : esc(x.what)}</td><td class="sub2 wrapt">${esc(x.detail)}</td><td class="sub2">${esc(x.who)}<br>${esc(x.ip)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Nothing yet.</td></tr>'}
      </tbody></table></div></section>`);
    const cp = document.getElementById('cp');
    cp.addEventListener('submit', async (e) => {
      e.preventDefault(); const d = SG.formData(cp);
      if (d.new !== d.new2) return toast('Both new passwords are not the same.', true);
      try { const r = await SG.busy(cp.querySelector('.btn'), () => api('change_password', d)); toast(r.message); renderSecurity(); } catch (err) { toast(err.message, true); }
    });
    const on = document.getElementById('on'), off = document.getElementById('off'), bk = document.getElementById('bk');
    if (on) on.onclick = turnOn;
    if (off) off.onclick = () => askBoth('Turn off Google Authenticator?', 'After this, only the password protects the admin panel.', 'Turn off', 'totp_disable', () => toast('Google Authenticator is off'));
    if (bk) bk.onclick = () => askBoth('New backup codes', 'The old backup codes stop working.', 'Make new codes', 'backup_codes', (r) => showCodes(r.codes));
  }

  async function turnOn() {
    let s, img;
    try { s = await api('totp_start', {}); img = await SG.qrImage(s.uri); } catch (e) { return toast(e.message, true); }
    modal(`<h3>Turn on Google Authenticator</h3><ol class="steps" style="margin-top:12px">
        <li>Install <b>Google Authenticator</b> on your phone from the Play Store or App Store.</li>
        <li>In the app press <b>+</b>, then <b>Scan a QR code</b>, and scan this:</li></ol>
      <img src="${img}" alt="QR code for Google Authenticator" style="display:block;width:210px;margin:10px auto;border:1px solid var(--line);border-radius:12px">
      <details><summary>Cannot scan? Type this key in the app</summary><div class="pwbox" style="font-size:15px;overflow-wrap:anywhere">${esc(s.secret.replace(/(.{4})/g, '$1 ').trim())}</div></details>
      <div class="fe"></div><form><label for="tC">6-digit code shown in the app</label><input id="tC" name="code" class="otp" required inputmode="numeric" autocomplete="one-time-code" maxlength="7" placeholder="000000">
        <label for="tP">Your admin password</label><input id="tP" name="password" type="password" required autocomplete="current-password">
        <div class="row-end"><button type="button" class="btn" data-close>Cancel</button><button class="btn pri">Turn on</button></div></form>`, (d) => {
      const f = d.querySelector('form');
      f.onsubmit = async (e) => {
        e.preventDefault(); d.querySelector('.fe').innerHTML = '';
        try { const r = await SG.busy(f.querySelector('.pri'), () => api('totp_enable', SG.formData(f))); d.close(); renderSecurity(r); showCodes(r.codes, true); }
        catch (x) { d.querySelector('.fe').innerHTML = `<div class="flash err">${esc(x.message)}</div>`; }
      };
    });
  }

  function askBoth(title, text, label, route, done) {
    modal(`<h3>${title}</h3><p class="sub">${text}</p><div class="fe"></div><form><label for="aP">Your admin password</label><input id="aP" name="password" type="password" required autocomplete="current-password">
      <label for="aC">Code from the app, or a backup code</label><input id="aC" name="code" required autocomplete="one-time-code" maxlength="12">
      <div class="row-end"><button type="button" class="btn" data-close>Cancel</button><button class="btn pri">${label}</button></div></form>`, (d) => {
      const f = d.querySelector('form');
      f.onsubmit = async (e) => {
        e.preventDefault(); d.querySelector('.fe').innerHTML = '';
        try { const r = await SG.busy(f.querySelector('.pri'), () => api(route, SG.formData(f))); d.close(); renderSecurity(r); done(r); }
        catch (x) { d.querySelector('.fe').innerHTML = `<div class="flash err">${esc(x.message)}</div>`; }
      };
    });
  }

  function showCodes(codes, first) {
    const txt = `${site.name} admin backup codes\nEach code works once.\n\n${codes.join('\n')}\n`;
    modal(`<h3>${first ? 'Google Authenticator is on ✓' : 'New backup codes'}</h3><p class="sub">Save these 8 codes now. If your phone is lost, one code lets you log in. They are shown only once.</p>
      <div class="pwbox" style="font-size:16px;columns:2;line-height:2">${codes.map((c) => `<div>${esc(c)}</div>`).join('')}</div>
      <div class="row-end"><button class="btn" id="cc">Copy</button><a class="btn" download="${esc(site.name)} backup codes.txt" href="data:text/plain;charset=utf-8,${encodeURIComponent(txt)}">Download</a><button class="btn pri" data-close>I saved them</button></div>`, (d) => { d.querySelector('#cc').onclick = () => SG.copy(txt); });
  }

  // ------------------------------------------------------------------ settings
  async function renderSettings() {
    const j = await api('admin_settings');
    const s = j.settings;
    shell('settings', `<h1>Settings</h1>
      <form id="sf">
      <section class="panel"><h4>Website</h4><div class="form-grid">
        <div><label>Website name</label><input name="site_name" maxlength="60" value="${esc(s.site_name || 'Studio Gallery')}"></div>
        <div><label>Free trial for new users (days)</label><input name="trial_days" type="number" min="0" max="365" value="${esc(s.trial_days)}"><p class="hint">0 = no free trial, users must pay first</p></div>
        <div><label>Delete files after a plan ends (days)</label><input name="keep_days" type="number" min="0" max="365" value="${esc(s.keep_days === '' ? 30 : s.keep_days)}"><p class="hint">Users get emails 7, 3 and 1 day before the plan ends and before deleting. 0 = never delete.</p></div>
      </div></section>
      <section class="panel"><h4>Support contact <span class="muted" style="font-weight:400">(shown on “Forgot password?”, Contact page and footer)</span></h4><div class="form-grid">
        <div><label>WhatsApp number</label><input name="support_whatsapp" value="${esc(s.support_whatsapp)}" placeholder="10-digit mobile"></div>
        <div><label>Phone</label><input name="support_phone" value="${esc(s.support_phone)}"></div>
        <div><label>Show phone number on website pages?</label><select name="show_phone"><option value="0">No, keep it hidden</option><option value="1"${s.show_phone === '1' ? ' selected' : ''}>Yes, show it</option></select><p class="hint">WhatsApp and email are always shown when filled.</p></div>
        <div><label>Email</label><input name="support_email" type="email" value="${esc(s.support_email)}"></div>
        <div class="full"><label>Support hours</label><input name="support_hours" maxlength="80" value="${esc(s.support_hours)}" placeholder="e.g. Monday to Saturday, 10 AM to 7 PM (IST)"></div>
      </div></section>
      <section class="panel"><h4>Business details <span class="muted" style="font-weight:400">(shown on Contact, policy pages and footer — Razorpay checks these)</span></h4><div class="form-grid">
        <div><label>Business / legal name</label><input name="biz_name" maxlength="120" value="${esc(s.biz_name)}" placeholder="Same name as on your PAN / bank / Razorpay"></div>
        <div><label>City for legal matters</label><input name="biz_city" maxlength="60" value="${esc(s.biz_city)}" placeholder="e.g. your city, state"></div>
        <div class="full"><label>Full address with PIN code</label><textarea name="biz_address" rows="3" maxlength="300">${esc(s.biz_address)}</textarea></div>
        <div><label>Refund request allowed within (days)</label><input name="refund_days" type="number" min="0" max="90" value="${esc(s.refund_days === '' ? 7 : s.refund_days)}"><p class="hint">Shown on the Refund page. 0 = only double or failed payments are refunded.</p></div>
        <div class="full"><label>Google Search Console code</label><input name="google_verify" maxlength="300" value="${esc(s.google_verify)}" placeholder="Paste the HTML tag from Google"><p class="hint">Needed once, so Google can confirm this website is yours.</p></div>
      </div></section>
      <section class="panel" id="mailp"><h4>Email for OTP <span class="muted" style="font-weight:400">(users who forget their password get a code by email)</span></h4>
        <p style="margin-bottom:10px">${!site.mail_ready ? '<span class="chip wait"><span class="dot"></span>Not complete</span>' : s.mail_type ? '<span class="chip ok"><span class="dot"></span>Filled in</span>' : '<span class="chip ok"><span class="dot"></span>Using website server</span>'}</p>
        <div class="form-grid">
          <div class="full"><label>Email service</label><select name="mail_type">${[['', 'Website server (no setup)'], ['gmail', 'Gmail (free)'], ['hostinger', 'Hostinger email'], ['other', 'Other (SMTP)']].map(([v, l]) => `<option value="${v}"${(s.mail_type || '') === v ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
          <div class="full" data-mail="none"><p class="hint">Codes go from your website’s own server. Send a test email. If it does not arrive or lands in Spam, choose Gmail.</p></div>
          <div data-mail="gmail hostinger other"><label>Email that sends the code</label><input name="mail_user" type="email" value="${esc(s.mail_user)}" placeholder="yourstudio@gmail.com" autocomplete="off"></div>
          <div data-mail="gmail hostinger other"><label id="mpl">Password</label><input name="mail_pass" type="password" placeholder="${s.mail_pass_set ? '•••••••• saved (leave empty to keep)' : 'Paste here'}" autocomplete="new-password"></div>
          <div data-mail="other"><label>SMTP server</label><input name="mail_host" value="${esc(s.mail_host)}" placeholder="smtp.example.com" autocomplete="off"></div>
          <div data-mail="other"><label>Port</label><input name="mail_port" type="number" min="1" max="65535" value="${esc(s.mail_port)}" placeholder="465 or 587"></div>
          <div class="full" data-mail="gmail"><p class="hint">Turn on 2-Step Verification in that Google account, then make an App password at <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noopener">myaccount.google.com/apppasswords</a> and paste its 16 letters here. Your normal Gmail password does not work.</p></div>
          <div class="full" data-mail="hostinger"><p class="hint">Use a mailbox made in hPanel → Emails, and the password of that mailbox.</p></div>
        </div>
        <div class="btnrow" style="margin-top:12px"><button type="button" class="btn sm" id="mtest">Save and send test email</button></div></section>
      <section class="panel"><h4>Storage — SmugMug</h4>
        <p style="margin-bottom:10px">${j.smug_connected ? `<span class="chip ok"><span class="dot"></span>Connected</span> as <b>${esc(j.smug_nick)}</b>` : '<span class="chip wait"><span class="dot"></span>Not connected</span>'}</p>
        <div class="form-grid">
          <div><label>API Key</label><input name="smug_api_key" value="${esc(s.smug_api_key)}" autocomplete="off"></div>
          <div><label>API Secret</label><input name="smug_api_secret" type="password" placeholder="${s.smug_api_secret_set ? '•••••••• saved (leave empty to keep)' : 'Paste secret'}" autocomplete="new-password"></div>
          <div class="full"><p class="hint">Get a NEW key for this website at <a href="https://api.smugmug.com/api/developer/apply" target="_blank" rel="noopener">api.smugmug.com/api/developer/apply</a> (don’t reuse the PhotoFlow key).
            Callback URL: <b>${esc(j.callback_url)}</b></p></div>
        </div>
        <div class="btnrow" style="margin-top:12px">${j.smug_connected ? '<button type="button" class="btn sm" id="sdis">Disconnect</button>' : ''}
          <a class="btn sm ${j.smug_connected ? '' : 'gold'}" href="api.php?r=smug_connect" id="scon">${j.smug_connected ? 'Re-connect' : 'Connect SmugMug account'}</a>
          <span class="hint">Paste Key + Secret, click Connect, then press “Authorize” on SmugMug.</span></div>
      </section>
      <section class="panel"><h4>Payment method</h4><div class="form-grid">
        <div class="full"><label>How users pay for plans</label><select name="pay_mode">
          <option value="manual"${s.pay_mode !== 'razorpay' ? ' selected' : ''}>Manual — UPI scanner, I approve each payment</option>
          <option value="razorpay"${s.pay_mode === 'razorpay' ? ' selected' : ''}>Razorpay — automatic (plan starts after online payment)</option></select>
          <p class="hint">Now working: <b>${j.pay_mode_now === 'razorpay' ? 'Razorpay (automatic)' : 'Manual UPI scanner (you approve in Payments)'}</b>${!j.rz_ready ? ' · Razorpay works only after its Key ID and Secret are saved below.' : ''}</p></div>
        <div><label>Your UPI ID</label><input name="upi_id" value="${esc(s.upi_id)}" placeholder="name@okhdfcbank" autocomplete="off"></div>
        <div><label>Name shown to users</label><input name="upi_name" value="${esc(s.upi_name)}" placeholder="Business / your name"></div>
        <div class="full"><label>UPI QR / scanner image</label>
          <div class="upibox" style="justify-content:flex-start">${j.has_qr ? `<img class="upiqr" src="api.php?r=admin_qr&t=${Date.now()}" alt="UPI QR">` : '<span class="muted">No QR added yet.</span>'}
            <div class="btnrow"><label class="btn sm" style="margin:0">${j.has_qr ? 'Change QR' : 'Upload QR'}<input type="file" id="qrf" accept="image/*" hidden></label>${j.has_qr ? '<button type="button" class="btn sm danger" id="qrd">Remove</button>' : ''}</div></div>
          <p class="hint">Screenshot of your PhonePe / GPay / Paytm / bank QR. Users scan it, pay, then send you the UTR number and screenshot.</p></div>
      </div></section>
      <section class="panel"><h4>Payment gateway — Razorpay</h4><div class="form-grid">
        <div><label>Key ID</label><input name="rz_key_id" value="${esc(s.rz_key_id)}" placeholder="rzp_live_... or rzp_test_..." autocomplete="off"></div>
        <div><label>Key Secret</label><input name="rz_key_secret" type="password" placeholder="${s.rz_key_secret_set ? '•••••••• saved (leave empty to keep)' : 'Paste secret'}" autocomplete="new-password"></div>
        <div><label>Webhook Secret (recommended)</label><input name="rz_webhook_secret" type="password" placeholder="${s.rz_webhook_secret_set ? '•••••••• saved (leave empty to keep)' : 'Make one in Razorpay and paste it here too'}" autocomplete="new-password"></div>
        <div><label>Webhook URL (paste in Razorpay)</label><div class="copybox"><input readonly value="${esc(j.webhook_url)}"><button type="button" class="btn sm" id="cwh">Copy</button></div>
          <p class="hint">Razorpay Dashboard → Webhooks → Add → event <b>order.paid</b></p></div>
      </div>
      <div class="btnrow" style="margin-top:12px"><button type="button" class="btn sm" id="rzt">Test Razorpay connection</button></div></section>
      <div class="row-end" style="position:sticky;bottom:0;background:var(--bg);padding:14px 0"><button class="btn pri">Save settings</button></div>
      </form>`);
    const f = document.getElementById('sf');
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      try { const r = await SG.busy(f.querySelector('.pri'), () => api('admin_settings_save', SG.formData(f))); toast(r.message + ' SmugMug Key: ' + (r.smug_key_saved ? '✓' : '✗') + ', Secret: ' + (r.smug_secret_saved ? '✓' : '✗')); const me2 = await api('me'); site = me2.site; renderSettings(); }
      catch (err) { toast(err.message, true); }
    });
    const mt = f.elements.mail_type, mailView = () => {
      f.querySelectorAll('[data-mail]').forEach((x) => { x.hidden = !x.dataset.mail.split(' ').includes(mt.value || 'none'); });
      document.getElementById('mpl').textContent = mt.value === 'gmail' ? 'App password (16 letters)' : 'Password of this email';
    };
    mt.onchange = mailView; mailView();
    document.getElementById('mtest').onclick = async (e) => {
      try {
        const r = await SG.busy(e.target, async () => { await api('admin_settings_save', SG.formData(f)); return api('admin_mail_test', {}); });
        site = (await api('me')).site; await renderSettings(); document.getElementById('mailp').scrollIntoView({ block: 'center' }); SG.modal(`<h3>Test email sent ✓</h3><p class="sub">${esc(r.message)}</p><div class="row-end"><button class="btn pri" data-close>OK</button></div>`);
      } catch (err) { SG.modal(`<h3>Email did not go</h3><p class="sub">${esc(err.message)}</p><div class="row-end"><button class="btn pri" data-close>OK</button></div>`); }
    };
    document.getElementById('cwh').onclick = () => SG.copy(j.webhook_url);
    document.getElementById('qrf').onchange = async (e) => {
      const file = e.target.files[0]; if (!file) return;
      const fd = new FormData(); fd.append('qr', file);
      try { const r = await api('admin_qr_upload', fd); toast(r.message); renderSettings(); } catch (err) { toast(err.message, true); }
    };
    const qrd = document.getElementById('qrd');
    if (qrd) qrd.onclick = async () => { if (!confirm('Remove the UPI QR?')) return; try { await api('admin_qr_delete', {}); renderSettings(); } catch (err) { toast(err.message, true); } };
    document.getElementById('rzt').onclick = async (e) => { try { const r = await SG.busy(e.target, () => api('rz_test', {})); toast(r.message); } catch (err) { toast(err.message, true); } };
    // Connect = save the form first (so a freshly pasted Key/Secret is stored), then go to SmugMug.
    document.getElementById('scon').onclick = async (e) => {
      e.preventDefault();
      const key = f.elements.smug_api_key.value.trim(), secret = f.elements.smug_api_secret.value.trim();
      if (!key) return toast('Paste the SmugMug API Key first.', true);
      if (!secret && !s.smug_api_secret_set) return toast('Paste the SmugMug API Secret first.', true);
      try {
        const r = await SG.busy(e.target, () => api('admin_settings_save', SG.formData(f)));
        if (!r.smug_key_saved || !r.smug_secret_saved) return toast('Server did not store the SmugMug ' + (!r.smug_key_saved ? 'API Key' : 'API Secret') + '. Please send a screenshot of this message.', true);
        location.href = 'api.php?r=smug_connect';
      }
      catch (err) { toast(err.message, true); }
    };
    const sdis = document.getElementById('sdis');
    if (sdis) sdis.onclick = async () => { if (!confirm('Disconnect SmugMug? Uploads will stop until you connect again.')) return; await api('smug_disconnect', {}); renderSettings(); };
  }
})();

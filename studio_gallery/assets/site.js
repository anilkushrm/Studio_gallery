// Public website: mobile menu, the sample client gallery on the home page, and the switches demo.
{
  const $ = (id) => document.getElementById(id);
  const burger = $('burger'), menu = $('menu');
  burger.addEventListener('click', () => { const o = menu.classList.toggle('open'); burger.setAttribute('aria-expanded', o); burger.textContent = o ? 'Close' : 'Menu'; });
  menu.addEventListener('click', (e) => { if (e.target.closest('a')) { menu.classList.remove('open'); burger.setAttribute('aria-expanded', false); burger.textContent = 'Menu'; } });

  // light header text while a dark block is behind it
  const top = document.querySelector('.top'), darks = [...document.querySelectorAll('.dk,.phead,.foot, .ab-team')];
  let tick = false;
  const wa = document.querySelector('.wa');
  const tone = () => { tick = false; if (wa) wa.classList.toggle('show', scrollY > innerHeight * .8); const y = top.getBoundingClientRect().top + 33; top.classList.toggle('ondark', darks.some((d) => { const r = d.getBoundingClientRect(); return r.top < y && r.bottom > y; })); };
  const ask = () => { if (!tick) { tick = true; requestAnimationFrame(tone); } };
  addEventListener('scroll', ask, { passive: true }); addEventListener('resize', ask); tone();

  // Features menu: opens on hover (CSS) and on click / keyboard
  const drop = $('drop'), db = drop.querySelector('button');
  const setDrop = (o) => { drop.classList.toggle('open', o); db.setAttribute('aria-expanded', o); };
  db.addEventListener('click', () => setDrop(!drop.classList.contains('open')));
  document.addEventListener('click', (e) => { if (!drop.contains(e.target) || e.target.closest('.panel a')) setDrop(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && drop.classList.contains('open')) { setDrop(false); db.focus(); } });

  // photo card on the right follows the item under the pointer / focus
  const mc = $('mcard');
  const card = (e) => { const a = e.target.closest('.panel a'); if (!a) return; mc.querySelector('img').src = `assets/img/${a.dataset.img}.webp`; mc.querySelector('b').textContent = a.querySelector('b').firstChild.textContent.trim(); mc.querySelector('p').textContent = a.dataset.tx; };
  drop.addEventListener('pointerover', card); drop.addEventListener('focusin', card);

  const tiles = $('tiles');
  if (tiles) {
    const tabs = [$('t1'), $('t2'), $('t3')];
    const show = (n, focus) => { tabs.forEach((t, i) => { t.setAttribute('aria-selected', i === n); t.tabIndex = i === n ? 0 : -1; $('p' + (i + 1)).hidden = i !== n; }); if (focus) tabs[n].focus(); };
    tabs.forEach((t, i) => { t.addEventListener('click', () => show(i)); t.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowLeft: 2 }[e.key]; if (d) show((i + d) % 3, true); }); });

    const S = { wed: ['Wedding couple under the mandap', 'Varmala ceremony', 'Couple beside the sacred fire'], haldi: ['Couple laughing at the haldi', 'Haldi decoration with marigolds'], mehndi: ['Hands with mehndi', 'Seated bride portrait', 'Bride close-up'], baraat: ['Entry of the couple', 'Groom portrait', 'Dance floor and stage'] };
    const ALL = [['wed', 0], ['mehndi', 2], ['haldi', 0], ['baraat', 1], ['mehndi', 0], ['baraat', 0]];
    const liked = new Set(['wed0', 'mehndi0', 'baraat1']);
    let day = 'all';
    const cnt = $('cnt'), send = $('send');
    const count = () => { cnt.textContent = liked.size + ' selected'; send.textContent = 'Send selection'; send.disabled = !liked.size;
      $('cnt2').textContent = cnt.textContent;
      $('picked').innerHTML = [...liked].map((k) => `<figure><img src="assets/img/${k.slice(0, -1)}${+k.slice(-1) + 1}.webp" alt="${S[k.slice(0, -1)][+k.slice(-1)]}"></figure>`).join('') || '<p>No photos selected yet. Go to “Client selects” and tap a few hearts.</p>'; };
    const draw = () => {
      const list = day === 'all' ? ALL : S[day].map((_, i) => [day, i]);
      tiles.className = 'tiles n' + list.length;
      tiles.innerHTML = list.map(([d, i]) => `<figure><img src="assets/img/${d}${i + 1}.webp" alt="${S[d][i]}"><button data-k="${d}${i}" aria-pressed="${liked.has(d + i)}" aria-label="Select: ${S[d][i]}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21S3 15 3 8.600C3 5.500 5.400 3.500 7.900 3.500c1.800 0 3.300 1 4.100 2.500.8-1.500 2.300-2.500 4.100-2.500 2.500 0 4.900 2 4.900 5.100C21 15 12 21 12 21z"/></svg></button></figure>`).join('');
      document.querySelectorAll('.chips button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.d === day));
      count();
    };
    document.querySelector('.chips').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { day = b.dataset.d; draw(); } });
    tiles.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; const k = b.dataset.k; liked.has(k) ? liked.delete(k) : liked.add(k); b.setAttribute('aria-pressed', liked.has(k)); count(); });
    send.addEventListener('click', () => { show(2); });
    draw();

    const ph = $('phone');
    const sync = () => { ph.classList.toggle('nodl', !$('s1').checked); ph.classList.toggle('novid', !$('s2').checked); ph.classList.toggle('noface', !$('s3').checked); };
    ['s1', 's2', 's3'].forEach((i) => $(i).addEventListener('change', sync)); sync();
  }
}

// Home page: 3D album shelf
{
  const shelf = document.getElementById('shelf'), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  if (shelf) {
    const A = [...shelf.querySelectorAll('.alb')], N = A.length; let at = 4, auto = 0, timer, openT;
    const lay = () => {
      const W = A[0].offsetWidth, small = innerWidth < 760;
      A.forEach((a, i) => {
        let d = i - at; if (d > N / 2) d -= N; if (d < -N / 2) d += N;   // an endless shelf
        const s = Math.sign(d), k = Math.abs(d), gap = W * (small ? .36 : .4), first = W * (s > 0 ? 1.62 : 1.34);
        a.style.setProperty('--x', d ? `${s * (first + (k - 1) * gap)}px` : `${W / 2}px`);
        a.style.setProperty('--z', d ? `${-40 - k * 26}px` : `${small ? 0 : 70}px`);
        a.style.setProperty('--r2', d ? '58deg' : '0deg');
        a.style.visibility = k > 4 ? 'hidden' : '';
        a.classList.toggle('on', !d); a.setAttribute('aria-pressed', !d); a.tabIndex = d ? -1 : 0;
        if (d) a.classList.remove('open');
      });
      clearTimeout(openT); openT = setTimeout(() => A[at].classList.add('open'), calm ? 0 : 480);
    };
    const go = (i) => { at = (i + N) % N; lay(); };
    const stop = () => { clearInterval(timer); timer = 0; };
    let x0 = null, moved = false;
    shelf.addEventListener('pointerdown', (e) => { stop(); x0 = e.clientX; moved = false; });
    addEventListener('pointermove', (e) => { if (x0 === null) return; const d = e.clientX - x0, step = A[0].offsetWidth * .4; if (Math.abs(d) > step) { moved = true; go(at - Math.sign(d)); x0 = e.clientX; } });
    addEventListener('pointerup', () => { x0 = null; }); addEventListener('pointercancel', () => { x0 = null; });
    A.forEach((a, i) => a.addEventListener('click', () => { if (moved) return; if (i === at) a.classList.toggle('open'); else go(i); }));
    document.getElementById('prev').addEventListener('click', () => { stop(); go(at - 1); });
    document.getElementById('next').addEventListener('click', () => { stop(); go(at + 1); });
    shelf.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { stop(); const f = A.includes(document.activeElement); go(at + d); if (f) A[at].focus({ preventScroll: true }); } });
    shelf.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) stop(); });
    addEventListener('resize', lay);
    lay();
    if (!calm) {   // albums rise onto the shelf when they come into view, then turn by themselves for one round
      let seen = false, inView = false;
      shelf.classList.add('wait'); A.forEach((a) => a.classList.remove('open')); clearTimeout(openT);
      new IntersectionObserver(([x]) => {
        inView = x.isIntersecting; if (!inView || seen) return; seen = true;
        void shelf.offsetWidth; A.forEach((a, i) => { a.style.transitionDelay = `${i * 60}ms`; }); shelf.classList.remove('wait'); lay();
        setTimeout(() => A.forEach((a) => { a.style.transitionDelay = ''; }), 1600);
        timer = setInterval(() => { if (document.hidden || !inView) return; go(at + 1); if (++auto >= N) stop(); }, 4200);
      }, { threshold: .25 }).observe(shelf);
    }
  }

  // The phone in the hero: hearts are tapped one by one, then the selection is sent
  const live = document.getElementById('live');
  if (live) {
    const c = [...live.querySelectorAll('.lgrid i')], num = document.getElementById('lnum'), order = [1, 4, 0, 6, 8, 3]; let k = 0, base = 120, on = true;
    const paint = () => { num.textContent = base + k; };
    const step = () => {
      if (document.hidden || !on) return setTimeout(step, 900);
      if (k < order.length) { c[order[k++]].classList.add('on'); paint(); return setTimeout(step, k === order.length ? 900 : 700); }
      if (!live.classList.contains('sent')) { live.classList.add('sent'); return setTimeout(step, 4200); }
      live.classList.remove('sent'); c.forEach((x) => x.classList.remove('on')); k = 0; paint(); setTimeout(step, 1400);
    };
    new IntersectionObserver(([x]) => { on = x.isIntersecting; }).observe(live);
    if (calm) { order.forEach((i) => c[i].classList.add('on')); k = 6; paint(); live.classList.add('sent'); } else { paint(); setTimeout(step, 1200); }
  }

  // Six steps light up while scrolling
  const flow = document.getElementById('flow');
  if (flow) {
    const li = [...flow.children], lit = () => li.forEach((x) => x.classList.toggle('lit', calm || x.getBoundingClientRect().top < innerHeight * .62));
    addEventListener('scroll', () => requestAnimationFrame(lit), { passive: true }); addEventListener('resize', lit); lit();
  }

  // One photo becomes a wall of photos while you scroll
  const cv = document.getElementById('wall');
  if (cv) {
    const sec = cv.closest('.zoom'), stick = cv.parentNode, cx = cv.getContext('2d'), Z = [1, 2, 3].map((i) => sec.querySelector('.z' + i)), seen = document.getElementById('seen');
    const names = ['wed1', 'couple', 'haldi1', 'mehndi2', 'baraat1', 'palace', 'wed3', 'mehndi3', 'baraat3', 'haldi2', 'guests', 'wed2', 'mehndi1', 'baraat2'];
    const pics = []; let w = 0, h = 0, want = false, ready = false;
    const cut = (im, tw) => { const c = document.createElement('canvas'); c.width = tw; c.height = tw * .75; const r = Math.max(tw / im.width, c.height / im.height); c.getContext('2d').drawImage(im, (tw - im.width * r) / 2, (c.height - im.height * r) / 2, im.width * r, im.height * r); return c; };
    const rnd = (x, y) => { let t = Math.imul(x + 971, 374761393) ^ Math.imul(y + 577, 668265263); t = Math.imul(t ^ (t >>> 13), 1274126177); return ((t ^ (t >>> 16)) >>> 0) % names.length; };
    const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), band = (p, a, b, c, d) => clamp((p - a) / (b - a)) * (1 - clamp((p - c) / (d - c)));
    const draw = () => {
      want = false; const r = sec.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) return;
      const p = calm ? 1 : clamp(-r.top / (r.height - innerHeight));
      const from = Math.max(w, h * 4 / 3) * 1.001, to = w < 760 ? w / 14 : w / 34, q = clamp((p - .1) / .7), e = q * q * (3 - 2 * q);
      const tw = from * Math.pow(to / from, e), th = tw * .75, gap = clamp(tw * .025, .5, 8);
      cx.fillStyle = '#1c030e'; cx.fillRect(0, 0, w, h);
      const nc = Math.ceil((w / tw - 1) / 2), nr = Math.ceil((h / th - 1) / 2); let n = 0;
      for (let y = -nr; y <= nr; y++) for (let x = -nc; x <= nc; x++) {
        const k = x || y ? rnd(x, y) : 1, pic = pics[k]; n++;
        if (!pic) continue;
        cx.drawImage(tw > 340 ? pic[0] : tw > 110 ? pic[1] : pic[2], w / 2 + (x - .5) * tw + gap / 2, h / 2 + (y - .5) * th + gap / 2, tw - gap, th - gap);
      }
      Z[0].style.opacity = band(p, -1, -.5, .1, .2); Z[1].style.opacity = band(p, .26, .36, .54, .64); Z[2].style.opacity = band(p, .72, .84, 2, 3);
      Z[2].style.transform = `scale(${1.25 - .25 * clamp((p - .72) / .16)})`;
      stick.style.setProperty('--v', band(p, .24, .36, 2, 3) * .6 + clamp((p - .7) / .15) * .3);
      seen.textContent = `${n.toLocaleString('en-IN')} photo${n > 1 ? 's' : ''} on this screen`;
    };
    const ask = () => { if (!want) { want = true; requestAnimationFrame(draw); } };
    const size = () => { const d = Math.min(devicePixelRatio || 1, 2); w = stick.clientWidth; h = stick.clientHeight; cv.width = w * d; cv.height = h * d; cx.setTransform(d, 0, 0, d, 0, 0); ask(); };
    const load = () => { if (ready) return; ready = true; names.forEach((nm, i) => { const im = new Image(); im.onload = () => { pics[i] = [cut(im, 1200), cut(im, 320), cut(im, 96)]; ask(); }; im.src = `assets/img/${nm}.webp`; }); };
    new IntersectionObserver((x) => { if (x.some((o) => o.isIntersecting)) load(); }, { rootMargin: '1200px' }).observe(sec);
    addEventListener('scroll', ask, { passive: true }); addEventListener('resize', size); size();
  }

  // How much storage a studio needs
  const cw = document.getElementById('cw');
  if (cw) {
    const $ = (i) => document.getElementById(i), cg = $('cg'), box = $('drives');
    const calc = () => {
      const gb = cw.value * cg.value, tb = gb / 1000, n = Math.ceil(tb / 2) * 2;
      $('cwo').textContent = cw.value; $('cgo').textContent = (+cg.value).toLocaleString('en-IN');
      $('tb').textContent = tb < 1 ? `${gb} GB` : `${+tb.toFixed(tb < 10 ? 1 : 0)} TB`; $('dn').textContent = `${n} hard drives`;
      const show = Math.min(n, 150); while (box.children.length > show) box.lastChild.remove(); while (box.children.length < show) box.append(document.createElement('i'));
    };
    cw.addEventListener('input', calc); cg.addEventListener('input', calc); calc();
  }

  // Function names change the photo
  const days = document.getElementById('days');
  if (days) {
    const box = document.getElementById('dayp');
    const pick = (b) => {
      if (!b || b.getAttribute('aria-pressed') === 'true') return;
      days.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b));
      const im = new Image(); im.alt = b.dataset.alt; im.className = 'in2'; im.onload = () => { box.append(im); setTimeout(() => { while (box.children.length > 1 && box.lastChild !== box.firstChild) box.firstChild.remove(); }, 650); }; im.src = `assets/img/${b.dataset.img}.webp`;
    };
    days.addEventListener('click', (e) => pick(e.target.closest('button'))); days.addEventListener('focusin', (e) => pick(e.target.closest('button')));
    if (matchMedia('(hover:hover)').matches) days.addEventListener('pointerover', (e) => pick(e.target.closest('button')));
  }

  // Contact page: the message opens in the visitor's own WhatsApp or email app
  const ask = document.getElementById('ask');
  if (ask) {
    const $ = (i) => document.getElementById(i);
    $('aTopic').addEventListener('change', (e) => { $('aTip').textContent = e.target.selectedOptions[0].dataset.tip; });
    ask.addEventListener('submit', (e) => {
      e.preventDefault();
      const mail = !ask.action.startsWith('https:') || (e.submitter && e.submitter.value === 'mail'), topic = $('aTopic').value, studio = $('aStudio').value.trim();
      const text = `${$('aMsg').value.trim()}\n\n${$('aName').value.trim()}${studio ? ', ' + studio : ''}`;
      if (mail) location.href = `mailto:${ask.dataset.mail}?subject=${encodeURIComponent(`${topic} – ${ask.dataset.site}`)}&body=${encodeURIComponent(text)}`;
      else window.open(`${ask.action}?text=${encodeURIComponent(`${ask.dataset.site}: ${topic}\n\n${text}`)}`, '_blank', 'noopener');
    });
  }
}

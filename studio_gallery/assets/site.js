// Public website: mobile menu, the sample client gallery on the home page, and the switches demo.
{
  const $ = (id) => document.getElementById(id);
  const burger = $('burger'), menu = $('menu');
  burger.addEventListener('click', () => { const o = menu.classList.toggle('open'); burger.setAttribute('aria-expanded', o); burger.textContent = o ? 'Close' : 'Menu'; });
  menu.addEventListener('click', (e) => { if (e.target.closest('a')) { menu.classList.remove('open'); burger.setAttribute('aria-expanded', false); burger.textContent = 'Menu'; } });

  // light header text while a dark block is behind it
  const top = document.querySelector('.top'), darks = [...document.querySelectorAll('.ubox,.cta,.foot')];
  let tick = false;
  const tone = () => { tick = false; const y = top.getBoundingClientRect().top + 33; top.classList.toggle('ondark', darks.some((d) => { const r = d.getBoundingClientRect(); return r.top < y && r.bottom > y; })); };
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

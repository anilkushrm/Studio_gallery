// Photographer's website: portfolio filter, big photo view, enquiry form
(() => {
  const all = [...document.querySelectorAll('.pf a')], box = document.getElementById('lb'), big = box.querySelector('img');
  let at = 0;
  const shown = () => all.filter((a) => !a.hidden);
  document.querySelectorAll('.f button').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('.f button').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
    all.forEach((a) => (a.hidden = b.dataset.cat !== '' && a.dataset.cat !== b.dataset.cat));
  }));
  const show = (i) => { const l = shown(); at = (i + l.length) % l.length; big.src = l[at].href; big.alt = l[at].firstElementChild.alt; };
  all.forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); show(shown().indexOf(a)); box.showModal(); }));
  box.addEventListener('click', (e) => { const g = e.target.closest('[data-go]'); if (g) show(at + Number(g.dataset.go)); else if (e.target !== big) box.close(); });
  box.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') show(at - 1); if (e.key === 'ArrowRight') show(at + 1); });
  box.addEventListener('close', () => big.removeAttribute('src'));
  let x0 = null;
  box.addEventListener('touchstart', (e) => { x0 = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
  box.addEventListener('touchend', (e) => { if (x0 === null) return; const d = e.changedTouches[0].clientX - x0; if (Math.abs(d) > 50) show(at + (d < 0 ? 1 : -1)); x0 = null; });

  const f = document.getElementById('enq');
  if (f) f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const b = f.querySelector('button'), m = f.querySelector('.msg'); b.disabled = true; m.className = 'msg'; m.textContent = 'Sending…';
    try {
      const r = await fetch(f.dataset.api, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ s: f.dataset.s, ...Object.fromEntries(new FormData(f)) }) });
      const j = await r.json(); if (!j.ok) throw new Error(j.error);
      f.reset(); m.textContent = 'Thank you. Your enquiry was sent to the studio.';
    } catch (err) { m.classList.add('err'); m.textContent = err instanceof TypeError || err instanceof SyntaxError ? 'Could not send. Please check your internet and try again.' : err.message; }
    b.disabled = false;
  });
})();

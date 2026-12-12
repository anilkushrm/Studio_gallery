// Client selection page: tap heart to select, filter, submit.
(() => {
  const bar = document.getElementById('cbar');
  const grid = document.getElementById('cgrid');
  const cnt = document.getElementById('cnt');
  if (!bar || !grid) return;
  const token = encodeURIComponent(bar.dataset.token);
  const locked = bar.dataset.locked === '1';

  grid.addEventListener('click', async (e) => {
    const btn = e.target.closest('button.heart');
    if (!btn || locked) return;
    const tile = btn.closest('.tile');
    const was = btn.classList.contains('on');
    btn.classList.toggle('on', !was); tile.classList.toggle('selring', !was); // instant feedback
    try {
      const r = await fetch(`/s/${token}/toggle/${tile.dataset.id}`, { method: 'POST' });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Error');
      btn.classList.toggle('on', j.selected); tile.classList.toggle('selring', j.selected);
      cnt.textContent = j.count;
    } catch (err) {
      btn.classList.toggle('on', was); tile.classList.toggle('selring', was);
      alert(err.message === 'Selection already submitted' ? 'Your selection was already submitted.' : 'Could not save, please check your internet and try again.');
    }
  });

  bar.querySelectorAll('[data-f]').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    bar.querySelectorAll('[data-f]').forEach((x) => x.classList.toggle('on', x === a));
    grid.classList.toggle('mine', a.dataset.f === 'mine');
  }));

  const sb = document.getElementById('submitBtn');
  if (sb) sb.onclick = () => {
    if (cnt.textContent === '0' && !confirm('You have not selected any photo. Submit anyway?')) return;
    document.getElementById('cnt2').textContent = cnt.textContent;
    document.getElementById('submitDlg').showModal();
  };
})();

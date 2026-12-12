// Gallery page: copy share link + upload files one by one with progress.
(() => {
  const copy = document.getElementById('copy');
  if (copy) copy.onclick = async () => {
    const inp = document.getElementById('share');
    try { await navigator.clipboard.writeText(inp.value); } catch { inp.select(); document.execCommand('copy'); }
    copy.textContent = 'Copied ✓'; setTimeout(() => (copy.textContent = 'Copy'), 1500);
  };

  const drop = document.getElementById('drop');
  const input = document.getElementById('files');
  const prog = document.getElementById('prog');
  if (!drop || !input || !prog) return;

  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  let queue = [], running = 0, done = 0;
  const PARALLEL = 2;

  function addFiles(files) {
    for (const f of files) {
      const row = document.createElement('div');
      row.className = 'pi';
      row.innerHTML = `<span title="${esc(f.name)}">${esc(f.name)}</span><div class="bar"><i></i></div><span class="st">Waiting</span>`;
      prog.appendChild(row);
      queue.push({ f, row });
    }
    window.onbeforeunload = () => 'Uploads are still running';
    pump();
  }

  function pump() {
    while (running < PARALLEL && queue.length) send(queue.shift());
    if (!running && !queue.length) {
      window.onbeforeunload = null;
      if (done) setTimeout(() => location.reload(), 900);
    }
  }

  function send({ f, row }) {
    running++;
    const bar = row.querySelector('i'), st = row.querySelector('.st');
    const fd = new FormData();
    fd.append('file', f, f.name);
    const xhr = new XMLHttpRequest();
    xhr.open('POST', prog.dataset.url);
    xhr.upload.onprogress = (e) => {
      if (!e.lengthComputable) return;
      const p = Math.round((e.loaded / e.total) * 100);
      bar.style.width = p + '%';
      st.textContent = p < 100 ? p + '%' : 'Saving…';
    };
    xhr.onload = () => {
      let j = {};
      try { j = JSON.parse(xhr.responseText); } catch {}
      if (xhr.status === 200 && j.ok) { bar.style.width = '100%'; bar.className = 'ok'; st.textContent = '✓ Done'; st.className = 'st ok'; done++; }
      else fail(j.error || `Error ${xhr.status}`);
      running--; pump();
    };
    xhr.onerror = () => { fail('Network error'); running--; pump(); };
    function fail(msg) { bar.style.width = '100%'; bar.className = 'bad'; st.textContent = '✗ Failed'; st.className = 'st bad'; st.title = msg; row.title = msg; }
    xhr.send(fd);
  }

  input.onchange = () => { addFiles([...input.files]); input.value = ''; };
  ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', (e) => addFiles([...e.dataTransfer.files]));
})();

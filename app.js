(() => {
  const G = window.GLOSSARY || {};
  const Q = window.QUESTIONS || [];
  const BY_ID = Object.fromEntries(Q.map(q => [q.id, q]));
  const KEY = 'pv.progress.v1';
  const LETTERS = ['a', 'b', 'c', 'd'];

  const $ = sel => document.querySelector(sel);
  const view = $('#view');
  const dock = $('#dock');

  let progress = load();
  let mode = 'new';
  let queue = [];
  let current = null;   // { q, order: [índices de opción en el orden mostrado], answered: bool, picked }

  // ---------- almacenamiento ----------

  function load() {
    try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(progress)); } catch (e) { /* sin almacenamiento */ }
  }

  // ---------- utilidades ----------

  function esc(s) {
    return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }
  // **negrita** y *cursiva*
  function md(s) {
    return esc(s || '')
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>');
  }
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  const newIds = () => Q.filter(q => !progress[q.id]).map(q => q.id);
  const reviewIds = () => Q.filter(q => progress[q.id] && progress[q.id].r === 0).map(q => q.id);

  // ---------- cabecera ----------

  function refreshCounts() {
    const done = Q.filter(q => progress[q.id]).length;
    $('#c-new').textContent = newIds().length;
    $('#c-review').textContent = reviewIds().length;
    $('#meter span').style.width = (Q.length ? 100 * done / Q.length : 0) + '%';
    document.querySelectorAll('.modes button').forEach(b => b.classList.toggle('on', b.dataset.mode === mode));
  }

  function setMode(m) {
    mode = m;
    queue = shuffle(m === 'new' ? newIds() : reviewIds());
    refreshCounts();
    show();
  }

  // ---------- pregunta ----------

  function sentenceHTML(q, filled) {
    const [before, after] = q.s.split('___');
    const slot = filled
      ? `<span class="slot filled">${esc(q.o[q.a])}</span>`
      : `<span class="slot" aria-label="espacio en blanco">&nbsp;</span>`;
    return `${md(before)}${slot}${md(after || '')}`;
  }

  function show() {
    window.scrollTo(0, 0);
    if (!queue.length) return showEmpty();
    const q = BY_ID[queue[0]];
    current = { q, order: shuffle([0, 1, 2, 3]), answered: false, picked: null };
    view.innerHTML = `
      <p class="sentence" id="sentence">${sentenceHTML(q, false)}</p>
      <ul class="options">
        ${current.order.map((oi, pos) => `
          <li><button class="opt" type="button" data-oi="${oi}">
            <span class="key">${LETTERS[pos]}</span><span>${esc(q.o[oi])}</span>
          </button></li>`).join('')}
      </ul>
      <div id="feedback"></div>`;
    view.querySelectorAll('.opt').forEach(b => b.addEventListener('click', () => answer(+b.dataset.oi)));
    dockBefore();
  }

  function showEmpty() {
    current = null;
    const total = Q.length;
    view.innerHTML = mode === 'new'
      ? `<div class="empty"><h2>Hiciste las ${total} preguntas</h2>
           <p>${reviewIds().length ? 'Las que fallaste te esperan en Para repasar.' : 'Y no te quedó ninguna para repasar.'}</p></div>`
      : `<div class="empty"><h2>No tenés nada para repasar</h2>
           <p>Las preguntas que falles aparecen acá hasta que las respondas bien.</p></div>`;
    dock.innerHTML = '';
  }

  function dockBefore() {
    const only = queue.length === 1;
    dock.innerHTML = `<div class="dock-inner">
      <button class="ghost" id="skip" type="button" ${only ? 'disabled title="Es la única que queda"' : ''}>Saltar<kbd>S</kbd></button>
    </div>`;
    $('#skip').addEventListener('click', skip);
  }

  function dockAfter() {
    dock.innerHTML = `<div class="dock-inner">
      <button class="primary wide" id="next" type="button">Siguiente<kbd>Enter</kbd></button>
    </div>`;
    $('#next').addEventListener('click', next);
    $('#next').focus({ preventScroll: true });
  }

  function skip() {
    if (!current || current.answered || queue.length < 2) return;
    queue.push(queue.shift());
    show();
  }

  function next() {
    if (!current || !current.answered) return;
    queue.shift();
    show();
  }

  // ---------- respuesta ----------

  function label(q, i) {
    return q.k[i] || q.o[i];
  }

  function groupTag(entry) {
    if (!entry) return '';
    if (entry.g === 'u') return `<span class="tag">Para usar</span>`;
    if (entry.g === 'r') return `<span class="tag">Reemplazable por ${md(entry.alt)}</span>`;
    return `<span class="tag">Para reconocer</span>`;
  }

  function answer(oi) {
    if (!current || current.answered) return;
    const q = current.q;
    const ok = oi === q.a;
    current.answered = true;
    current.picked = oi;

    const prev = progress[q.id];
    progress[q.id] = { r: ok ? 1 : 0, n: (prev ? prev.n : 0) + 1, at: Date.now() };
    save();
    refreshCounts();

    view.querySelectorAll('.opt').forEach(b => {
      const i = +b.dataset.oi;
      b.disabled = true;
      if (i === q.a) b.classList.add('right');
      else if (i === oi) b.classList.add('wrong');
      else b.classList.add('dim');
    });
    $('#sentence').innerHTML = sentenceHTML(q, true);

    const entry = G[q.k[q.a]];
    const others = current.order.filter(i => i !== q.a).map(i => {
      const e = G[q.k[i]];
      const parts = [];
      if (e) parts.push((q.k[i] !== q.o[i] ? `<em>${esc(q.k[i])}</em>: ` : '') + md(e.m) + '.');
      if (q.n && q.n[i]) parts.push(md(q.n[i]));
      return `<li>
        <span class="pv">${esc(q.o[i])}</span>${i === oi ? '<span class="mine">tu respuesta</span>' : ''}
        <p>${parts.join(' ')}</p>
      </li>`;
    }).join('');

    $('#feedback').innerHTML = `
      <section class="feedback" id="fb" aria-live="polite">
        <p class="verdict ${ok ? 'ok' : 'bad'}">${ok ? 'Bien.' : `No, era <em>${esc(q.o[q.a])}</em>.`}</p>
        <p class="def"><span class="pv">${esc(label(q, q.a))}</span>${groupTag(entry)}</p>
        <p class="why">${md(q.w)}</p>
        ${entry && entry.ex ? `<p class="example">${md(entry.ex)}</p>` : ''}
        <div class="others">
          <h3>Las otras opciones</h3>
          <ul>${others}</ul>
        </div>
        <p class="meta">Nivel ${esc(q.lvl)}, ${q.t === 'trabajo' ? 'trabajo' : 'vida cotidiana'}.</p>
      </section>`;

    dockAfter();
    const fb = $('#fb');
    const top = fb.getBoundingClientRect().top;
    if (top > window.innerHeight * 0.6) {
      window.scrollBy({ top: top - window.innerHeight * 0.35, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
  }

  // ---------- progreso ----------

  function openStats() {
    const answered = Q.filter(q => progress[q.id]);
    const right = answered.filter(q => progress[q.id].r === 1).length;
    $('#figures').innerHTML = `
      <div><dt>Hechas</dt><dd>${answered.length}<small style="font-size:.6em;color:var(--muted)">/${Q.length}</small></dd></div>
      <div><dt>Bien</dt><dd>${answered.length ? Math.round(100 * right / answered.length) : 0}%</dd></div>
      <div><dt>Para repasar</dt><dd>${reviewIds().length}</dd></div>`;
    const groups = [['u', 'Para usar'], ['r', 'Reemplazables'], ['c', 'Para reconocer']];
    $('#by-group').innerHTML = groups.map(([g, name]) => {
      const qs = answered.filter(q => (G[q.k[q.a]] || {}).g === g);
      const ok = qs.filter(q => progress[q.id].r === 1).length;
      return `<div class="group-row"><span>${name}</span><span>${qs.length ? `${ok} de ${qs.length} bien` : 'sin hacer'}</span></div>`;
    }).join('');
    const reset = $('#reset');
    reset.textContent = 'Borrar progreso';
    reset.dataset.armed = '';
    $('#stats').showModal();
  }

  $('#reset').addEventListener('click', e => {
    const b = e.currentTarget;
    if (!b.dataset.armed) {
      b.dataset.armed = '1';
      b.textContent = 'Tocá de nuevo para borrar';
      return;
    }
    progress = {};
    save();
    $('#stats').close();
    setMode('new');
  });

  $('#open-stats').addEventListener('click', openStats);
  $('#home').addEventListener('click', () => setMode('new'));
  document.querySelectorAll('.modes button').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));

  document.addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey || $('#stats').open) return;
    const k = e.key.toLowerCase();
    if (current && !current.answered) {
      const pos = LETTERS.indexOf(k) >= 0 ? LETTERS.indexOf(k) : ['1', '2', '3', '4'].indexOf(k);
      if (pos >= 0) { e.preventDefault(); answer(current.order[pos]); return; }
      if (k === 's') { e.preventDefault(); skip(); }
    } else if (current && current.answered && (k === 'enter' || k === 'arrowright')) {
      e.preventDefault();
      next();
    }
  });

  setMode('new');
})();

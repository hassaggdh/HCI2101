/* =========================================================
   panel.js — اللوحة اللي على يسار الدرس:
   أقلام تحديد المهم (كل لون له معنى)، وتحتها المهم، وكلماتي، والفهرس
   ========================================================= */
'use strict';
{
  const { $, $$, h } = M, T = M.store;
  let el, pens, body, tab = M.pref.get('ptab', 'hi'), wide = false;

  const P = (M.panel = {
    pen: null,
    setup() {
      el = $('#w-panel'); pens = $('#w-pens'); body = $('#w-pbody'); const url = (n) => new URL(`art/${n}.webp`, document.baseURI).href;
      for (const [k, [t, c]] of Object.entries(M.MARKS)) pens.append(h('button.pen', { type: 'button', data: { k }, 'aria-pressed': 'false', title: `حدّد الكلام بـ«${t}»` }, h('span.pen-i', h('img', { src: 'art/t-marker.webp', alt: '', draggable: false }), h('i', { style: { '--m': `url(${url('t-marker-m')})`, '--mk': c } })), h('span.pen-t', t), h('b.pen-n')));
      $('#w-tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { tab = b.dataset.t; M.pref.set('ptab', tab); P.draw(); } });
      for (const n of ['pointerdown', 'mousedown']) el.addEventListener(n, (x) => { if (!x.target.closest('input')) x.preventDefault(); });
      /* قلم وفيه كلام محدد: يتلوّن على طول. بدون تحديد: القلم يبقى بيدك، وكل ما حددت شي تلوّن */
      pens.addEventListener('click', (e) => { const b = e.target.closest('.pen'); if (!b) return; const k = b.dataset.k, s = getSelection(), ed = M.ws.ed; if (ed && !s.isCollapsed && ed.contains(s.anchorNode)) { M.editor.run('hl', 'h-' + k); return; } P.arm(P.pen === k ? null : k); });
      addEventListener('pointerup', () => { if (!P.pen) return; setTimeout(() => { const s = getSelection(), ed = M.ws.ed; if (ed && P.pen && !s.isCollapsed && ed.contains(s.anchorNode) && s.toString().trim()) { M.editor.run('hl', 'h-' + P.pen, true); getSelection().collapseToEnd(); } }, 0); });
      M.ws.doc.addEventListener('keydown', (e) => { if (e.key === 'Escape' && P.pen) { e.preventDefault(); e.stopPropagation(); P.arm(null); } }, true);
      const g = h('i.grip', { 'aria-hidden': 'true' }); el.prepend(g); M.pull(el, g, P.close);
      $('#w-side').addEventListener('click', () => (M.ws.el.classList.contains('paneled') ? P.close() : P.open())); $('#w-shade').addEventListener('click', P.close);
      const later = M.debounce(P.draw, 120); M.on('doc', later); M.on('lesson', () => { P.arm(null); P.draw(); }); M.on('words', later); M.on('ws-closing', () => { P.arm(null); P.close(); });
    },
    /* اللوحة تطلع فوق الدرس بالشاشات الأضيق، وزر الرجوع يقفلها */
    open() { M.screen.hide(); M.ws.el.classList.add('paneled'); P.off(); P.off = M.onBack(P.close); }, off() {},
    close() { M.ws.el.classList.remove('paneled'); P.off(); P.off = () => {}; },
    arm(k) { P.pen = k; for (const b of $$('.pen', pens)) b.setAttribute('aria-pressed', String(b.dataset.k === k)); M.ws.el.classList.toggle('marking', !!k); if (k) { M.ws.el.style.setProperty('--mk', M.MARKS[k][1]); P.close(); M.toast(`حدّد أي كلام ويتلوّن «${M.MARKS[k][0]}»`, 2600); } },
    show(t) { tab = t; M.pref.set('ptab', t); P.open(); P.draw(); },
    draw() {
      if (!M.ws.book) return; const b = M.ws.book, ed = M.ws.ed, L = marks(ed), W = b.lessons.flatMap((l) => (wide || l.id === M.ws.id ? (l.w || []).map((w) => ({ w, l, b })) : [])), H = $$('h1,h2', ed).filter((x) => x.textContent.trim());
      const n = {}; for (const m of L) n[m.k] = (n[m.k] || 0) + 1; for (const x of $$('.pen', pens)) $('.pen-n', x).textContent = n[x.dataset.k] ? M.ar(n[x.dataset.k]) : '';
      const all = wide ? b.lessons.map((l) => [l, l.id === M.ws.id ? L : marks(parse(T.read(b, l.id)))]).filter(([, x]) => x.length) : [[M.ws.lesson, L]], tot = all.reduce((a, [, x]) => a + x.length, 0);
      $('#w-tabs').replaceChildren(...[['hi', 'المهم', tot], ['wd', 'كلماتي', W.length], ['oc', 'الفهرس', 0]].map(([t, l, c]) => h('button', { type: 'button', data: { t }, 'aria-pressed': String(tab === t) }, l, c ? h('small', M.ar(c)) : null)));
      const sw = h('div.pw', h('button', { type: 'button', 'aria-pressed': String(!wide), onclick: () => { wide = false; P.draw(); } }, 'هذا الدرس'), h('button', { type: 'button', 'aria-pressed': String(wide), onclick: () => { wide = true; P.draw(); } }, 'الكتاب كله')), y = body.scrollTop; body.replaceChildren();
      if (tab === 'hi') {
        body.append(sw); if (!tot) body.append(h('p.pe', 'حدّد أي جملة بقلم من فوق، وتتجمع هنا مهما كان الدرس طويل.'));
        for (const [l, x] of all) { if (wide) body.append(h('h3', l.t || 'بدون عنوان')); for (const m of x) body.append(h('button.hi', { type: 'button', dir: 'auto', title: M.MARKS[m.k][0], style: { '--h': `var(--h-${m.k})` }, onclick: () => go(l, m) }, h('span', m.t))); }
        if (tot) body.append(h('div.pa', h('button.btn', { type: 'button', onclick: () => digest(all) }, h('i', { html: M.ic('pagep', 18) }), 'اعمل منها درس ملخص')));
      } else if (tab === 'wd') {
        const inp = h('input.in', { type: 'text', id: 'w-new', placeholder: 'اكتب كلمة وتترجم لحالها', 'aria-label': 'كلمة جديدة', dir: 'auto', maxLength: 80, autocomplete: 'off' });
        body.append(sw, h('form.wf', { onsubmit: async (e) => { e.preventDefault(); const q = inp.value.trim(); if (!q) return; if (M.words.has(q)) return M.toast('موجودة بكلماتي'); inp.disabled = true; let t = ''; try { t = (await M.tr.one(q)).t; } catch { M.toast('ما وصلت الترجمة. اكتب معناها بنفسك', 4000); } inp.disabled = false; inp.value = ''; M.words.add(q, t, ''); setTimeout(() => { const f = $('#w-new'); if (f) f.focus(); }, 160); } }, inp, h('button.icb', { type: 'submit', 'aria-label': 'أضفها', html: M.ic('plus', 22) })));
        if (!W.length) body.append(h('p.pe', 'أو حدّد كلمة بالدرس واضغط «كلماتي». كل كلمة تطلع لك بطاقة تراجعها.'));
        for (const x of W) { const m = h('input.wm', { type: 'text', value: x.w.b, dir: 'auto', placeholder: 'اكتب معناها', 'aria-label': 'معنى ' + x.w.a, maxLength: 160, onchange: () => { x.w.b = m.value.trim(); x.w.u = Date.now(); T.setLesson(b, x.l, {}); } }); body.append(h('div.wr', h('button.wa', { type: 'button', dir: 'auto', title: 'وريني مكانها', onclick: () => go(x.l, { t: x.w.a }) }, x.w.a), h('button.icb', { type: 'button', 'aria-label': 'انطق ' + x.w.a, html: M.ic('speak', 18), onclick: () => M.say(x.w.a) }), h('button.icb', { type: 'button', 'aria-label': 'شيل ' + x.w.a, html: M.ic('x', 16), onclick: () => M.words.del(x) }), m)); }
      } else {
        if (!H.length) body.append(h('p.pe', 'عناوين الدرس تطلع هنا. اكتب # ومسافة بأول السطر ويصير عنوان.'));
        for (const x of H) body.append(h('button.oc' + (x.tagName === 'H2' ? '.sub' : ''), { type: 'button', dir: 'auto', onclick: () => { M.ws.reveal(x); P.close(); } }, x.textContent.trim()));
      }
      body.scrollTop = y; const c = M.cards.count(b, wide ? null : M.ws.id), f = $('#w-cards'); f.hidden = !c; $('span', f).textContent = `راجع ${M.n(c, ['بطاقة وحدة', 'بطاقتين', 'بطاقات', 'بطاقة'])}`; f.onclick = () => M.cards.open(b, wide ? null : M.ws.id);
    },
  });
  const parse = (x) => { const d = h('div'); d.innerHTML = x; return d; };
  /* التحديدات بترتيبها، والمتلاصقة من نفس اللون نعدها وحدة */
  function marks(root) {
    const out = []; let last = null;
    for (const m of $$('mark', root)) { const t = m.textContent.replace(/\s+/g, ' ').trim(), k = (/\bh-(\w)\b/.exec(m.className) || [])[1]; if (!t || !M.MARKS[k]) continue; if (last && last.k === k && last.e.nextSibling === m) { last.t += ' ' + t; last.e = m; } else out.push((last = { t, k, n: m, e: m })); }
    return out;
  }
  function go(l, m) {
    P.close(); if (l.id !== M.ws.id) M.ws.show(l.id); const find = () => { const L = marks(M.ws.ed); return (m.k && L.find((x) => x.n === m.n || (x.t === m.t && x.k === m.k)) || {}).n; }, n = find(); if (n) return M.ws.reveal(n); M.find.flash(m.t);
  }
  /* درس جديد فيه المهم بس، مرتب حسب معنى اللون */
  function digest(all) {
    const by = {}; for (const [, L] of all) for (const m of L) (by[m.k] ||= []).push(m.t); const l = M.ws.lesson, html = Object.keys(M.MARKS).filter((k) => by[k]).map((k) => `<h2>${M.MARKS[k][0]}</h2><ul>${[...new Set(by[k])].map((t) => `<li>${M.esc(t)}</li>`).join('')}</ul>`).join('');
    M.ws.add({ t: wide ? 'ملخص ' + M.ws.book.title : 'ملخص ' + (l.t || 'الدرس'), html, ...(wide ? {} : { after: l.id }) }); M.toast('صار عندك درس فيه المهم بس', 4000);
  }
}

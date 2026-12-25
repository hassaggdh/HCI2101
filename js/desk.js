/* =========================================================
   desk.js — المكتب: كتاب لكل مادة، مرتبة في مجلدات، ومعها مهامك
   ========================================================= */
'use strict';
{
  const { h, $, $$, clamp } = M;
  let main, side, drag = null, quiet = 0;
  const lastOf = (b) => M.pref.get('les.' + b.id, null);
  const gone = () => M.store.books().flatMap((b) => (b.bin || []).map((l) => [b, l])).sort((a, b) => b[1].trash - a[1].trash), bins = () => M.store.trashed().length + gone().length;

  function item(b) {
    const n = b.lessons.length, ok = b.lessons.filter((l) => l.st === 2).length;
    const e = h('div.nb', { data: { id: b.id }, tabIndex: 0, role: 'button', 'aria-label': `افتح ${b.title}، ${M.lessons(n)}`, style: { '--r': (M.tilt(b.id) * 1.1).toFixed(2) + 'deg' } },
      h('div.nb-a', h('div.nb-k', M.cover(b))),
      h('div.nb-t', h('span', M.lessons(n)), h('span', ok ? (ok === n ? 'أتقنته' : `متقن ${M.ar(ok)}`) : M.ago(b.up))),
      M.store.written(b) ? h('button.nb-o', { type: 'button', 'aria-label': 'اعرض دفتر ' + b.title }, h('i', { html: M.ic('bookf', 18) }), 'اعرض الدفتر') : null,
      h('button.nb-m', { type: 'button', 'aria-label': 'خيارات ' + b.title, 'aria-haspopup': 'menu', html: M.ic('dots', 22) }));
    return e;
  }
  const add = (shelf) => h('button.nb.new', { type: 'button', data: { shelf: shelf || '' }, onclick: () => M.app.newBook(shelf) }, h('span.nb-a', h('span.nw', h('i', { html: M.ic('plus', 30) }), 'كتاب جديد')));

  function shelf(s, books, alone) {
    const open = !s || s.open !== false;
    const row = h('div.row', { data: { shelf: s ? s.id : '' }, hidden: !open }, books.map(item), add(s && s.id));
    if (!s && alone) return h('section.shelf', row);
    return h('section.shelf' + (open ? '' : '.shut'), h('header.sf-h',
      s ? h('button.sf-t', { type: 'button', 'aria-expanded': String(open), onclick: () => { s.open = !open; M.store.shelf(s); D.draw(); } }, h('i.dot', { style: { background: s.color || M.LOOK.marks[0] } }), h('h2', s.title), h('span.sf-n', M.ar(books.length)), h('i.sf-v', { html: M.ic('chevron', 18) })) : h('div.sf-t', h('h2', 'بقية الكتب'), h('span.sf-n', M.ar(books.length))),
      h('i.sf-l'),
      s ? h('button.icb', { type: 'button', 'aria-label': 'خيارات مجلد ' + s.title, html: M.ic('dots', 20), onclick: (e) => M.menu(e.currentTarget, [
        { ic: 'edit', label: 'غيّر الاسم', fn: async () => { const t = await M.dialog({ title: 'اسم المجلد', input: s.title, ok: 'احفظ' }); if (t) { s.title = t; M.store.shelf(s); D.draw(); } } },
        { el: h('div.mn-c', M.LOOK.marks.map((c) => h('button', { type: 'button', style: { '--c': c }, 'aria-label': 'لون المجلد', onclick: () => { M.menuClose(); s.color = c; M.store.shelf(s); D.draw(); } }))) }, '-',
        { ic: 'trash', danger: true, label: 'احذف المجلد والكتب تبقى', fn: () => { const ids = M.store.books(s.id).map((b) => b.id), keep = { ...s }; M.store.dropShelf(s); D.draw(); M.toast('انحذف المجلد، والكتب باقية', 6000, { label: 'تراجع', fn: () => { M.S.shelves[keep.id] = keep; delete M.S.gone[keep.id]; M.store.shelf(keep); for (const id of ids) if (M.S.books[id]) { M.S.books[id].shelf = keep.id; M.store.book(M.S.books[id]); } D.draw(); } }); } },
      ]) }) : null), row);
  }

  /* المهام من كل الكتب: كل li داخل ul.todo ما عليه صح */
  function todos() {
    const out = [];
    for (const b of M.store.books()) b.pages.forEach((id, i) => { const p = M.S.pages[id]; if (!p || !p.html.includes('todo')) return; const d = h('div'); d.innerHTML = p.html; $$('ul.todo > li', d).forEach((li, k) => { const t = [...li.childNodes].filter((x) => !/^(UL|OL)$/.test(x.nodeName)).map((x) => x.textContent).join('').trim(); if (t) out.push({ b, id, i, k, t, l: p.l, done: li.classList.contains('done') }); }); });
    return out;
  }
  function tick(t) {
    const p = M.S.pages[t.id], d = h('div'); d.innerHTML = p.html; const li = $$('ul.todo > li', d)[t.k]; if (!li) return; li.classList.toggle('done'); if (!li.className) li.removeAttribute('class'); p.html = d.innerHTML; M.store.page(p);
  }

  /* ورقة المهام: على طرف المكتب، وبالجوال تطلع من تحت */
  function paper(max, after = D.side, go = () => {}) {
    const L = todos(), left = L.filter((t) => !t.done), done = L.length - left.length, note = h('section.stk', { 'aria-label': 'المهام' }, h('i.tape', { data: { c: 'b' } }), h('h2', 'مهامي'));
    if (!left.length) note.append(h('p', L.length ? 'خلصتها كلها.' : 'اكتب [] ومسافة بأي درس، وتطلع المهمة هنا.'));
    else {
      const u = h('ul'); for (const t of left.slice(0, max)) { const li = h('li', h('button.ck', { type: 'button', role: 'checkbox', 'aria-checked': 'false', 'aria-label': 'خلصت: ' + t.t, onclick: () => { li.classList.add('ok'); tick(t); setTimeout(after, 520); } }), h('button.tt', { type: 'button', dir: 'auto', title: `${t.b.title}، ${(M.store.lesson(t.b, t.l) || {}).t || ''}`, onclick: () => { go(); M.app.openBook(t.b, { lesson: t.l, q: t.t }); } }, t.t), h('i.dot', { style: { background: t.b.color } })); u.append(li); }
      note.append(u); if (left.length > max) note.append(h('p.mr', `وباقي ${M.n(left.length - max, ['مهمة وحدة', 'مهمتين', 'مهام', 'مهمة'])}`));
    }
    if (done && left.length) note.append(h('p.mr', `خلصت ${M.ar(done)} من ${M.ar(L.length)}`));
    return note;
  }
  /* الجوال: مهامك والمؤقت بأول الشاشة، بدل ما تنزل لهم تحت الكتب */
  function quick() {
    const n = todos().filter((t) => !t.done).length, X = M.timer, off = X.state.ph === 'off';
    return h('div.qk', h('button', { type: 'button', onclick: tasks }, h('i', { html: M.ic('check', 21) }), 'مهامي', n ? h('b', M.ar(n)) : null), h('button' + (off ? '' : '.on'), { type: 'button', onclick: () => { const d = M.sheet(h('div.tms', X.dial(), week()), { cls: 'time', title: 'جلسة مذاكرة' }); d.classList.add('small'); } }, h('i', { html: M.ic('timer', 21) }), h('span', off ? 'جلسة مذاكرة' : M.clock(X.left()))));
  }
  function tasks() { const d = M.sheet(h('div'), { cls: 'tasks', label: 'مهامي', onclose: () => D.side() }), box = $('.sh-b', d), fill = () => box.replaceChildren(paper(60, fill, () => d.close())); fill(); }
  function week() { const wk = M.timer.week(), tot = wk.reduce((a, [, m]) => a + m, 0), mx = Math.max(60, ...wk.map(([, m]) => m)); return tot ? h('div.wk', h('p', 'هذا الأسبوع ', h('b', M.minutes(tot))), h('div.wb', wk.map(([d, m]) => h('span', { title: `${M.day(d)}: ${M.minutes(m)}` }, h('i', { style: { height: Math.max(m ? 8 : 3, (m / mx) * 100) + '%' } }), h('small', 'حنثرخجس'[new Date(d).getDay()]))))) : null; }

  const D = (M.desk = {
    todos,
    draw() {
      if (!main) return; const st = M.store, shelves = st.shelves(), loose = st.books(null), all = st.books();
      const rec = all.map((b) => [b, lastOf(b)]).filter(([b, l]) => l && st.lesson(b, l.id)).sort((a, b) => b[1].t - a[1].t)[0], y = scrollY;
      const out = [];
      out.push(quick());
      if (M.cloud.waiting && !all.length) out.push(h('p.desk-w', h('i.spin'), 'نجيب كتبك من حسابك'));
      if (rec) { const [b, l] = rec, x = st.lesson(b, l.id); out.push(h('button.cont', { type: 'button', onclick: () => M.app.openBook(b, { lesson: x.id }) }, h('i.ct-b', { style: { '--cover': b.color } }), h('span', 'كمّل ', h('b', x.t || 'آخر درس'), ' من ', h('b', b.title)), h('i', { html: M.ic('next', 18) }))); }
      if (all.some((b) => b.demo)) out.push(h('div.demo', h('span', 'الكتب هذي أمثلة عشان تشوف كيف يشتغل المكان.'), h('button', { type: 'button', onclick: () => { for (const b of all.filter((x) => x.demo)) st.erase(b); D.draw(); } }, 'شيلها وابدأ من جديد')));
      for (const s of shelves) out.push(shelf(s, st.books(s.id)));
      if (loose.length || !shelves.length) out.push(shelf(null, loose, !shelves.length));
      if (!loose.length && shelves.length) out.push(h('section.shelf.none', h('div.row', { data: { shelf: '' } })));
      out.push(h('div.desk-f', h('button.lnk', { type: 'button', onclick: D.addShelf }, h('i', { html: M.ic('folderplus', 20) }), 'مجلد جديد'), bins() ? h('button.lnk', { type: 'button', onclick: D.trash }, h('i', { html: M.ic('trash', 20) }), `المحذوفات (${M.ar(bins())})`) : null));
      main.replaceChildren(...out); D.size(); scrollTo(0, y); D.side();
    },
    side() {
      const q = $('.qk', main); if (q) q.replaceWith(quick()); if (M.screen.phone()) return; const note = paper(7);
      let tm = $('.tmr', side); if (!tm) { tm = h('section.tmr', { 'aria-label': 'جلسة المذاكرة' }, M.timer.dial()); }
      let bars = $('.wk', tm); if (bars) bars.remove(); bars = week(); if (bars) tm.append(bars);
      if (!tm.isConnected) side.replaceChildren(note, tm); else { const o = $('.stk', side); o ? o.replaceWith(note) : side.prepend(note); }
    },
    /* كل الكتب بنفس العرض، فنحسب التصغير مرة وحدة */
    size() { const a = $('.nb .nb-a', main); if (a && a.clientWidth) document.documentElement.style.setProperty('--nk', (a.clientWidth / 545).toFixed(4)); },
    rectOf(id) {
      const e = $(`.nb[data-id="${id}"] .nb-k`, main); if (!e) return null; const p = e.parentElement; if (!p.clientWidth) return null; const nb = p.closest('.nb'); let r = p.getBoundingClientRect();
      if (r.bottom < 60 || r.top > innerHeight - 60) { nb.scrollIntoView({ block: 'center' }); r = p.getBoundingClientRect(); }
      const k = p.clientWidth / 545; return { x: r.left + 13 * k, y: r.top + 2 * k, w: 529 * k, r: parseFloat(getComputedStyle(nb).getPropertyValue('--r')) || 0 };
    },
    async addShelf() { const t = await M.dialog({ title: 'مجلد جديد', text: 'مثلاً: الفصل الثاني، أو اسم المستوى.', input: '', ok: 'أضف المجلد' }); if (t) { M.store.newShelf(t); D.draw(); } },
    menu(b, at, xy) {
      const S = M.store.shelves(), to = (id) => () => { b.shelf = id; b.o = M.store.lastOrder() + 1; M.store.book(b); D.draw(); };
      M.menu(at, [
        { ic: 'book', label: 'اعرض الدفتر', fn: () => M.app.openNote(b) }, M.cards.count(b) ? { ic: 'cards', label: 'راجع بطاقاته', fn: () => M.cards.open(b) } : null, { ic: 'edit', label: 'الاسم والشكل', fn: () => M.app.editBook(b) },
        ...(S.length ? ['-', ...S.filter((s) => s.id !== b.shelf).map((s) => ({ dot: s.color, label: 'انقله إلى ' + s.title, fn: to(s.id) })), b.shelf ? { ic: 'x', label: 'طلّعه من المجلد', fn: to(null) } : null, '-'] : []),
        { ic: 'copy', label: 'انسخه', fn: () => { M.store.copyBook(b); D.draw(); } },
        { ic: 'print', label: 'اطبعه أو احفظه PDF', fn: () => M.print$.open(b) }, '-',
        { ic: 'trash', danger: true, label: 'احذفه', fn: () => D.del(b) },
      ].filter(Boolean), { ...xy, title: b.title });
    },
    del(b) { M.store.trash(b); D.draw(); M.toast(`انحذف «${b.title}»، ويبقى بالمحذوفات ٣٠ يوم`, 7000, { label: 'تراجع', fn: () => { M.store.restore(b); D.draw(); } }); },
    trash() {
      const list = h('div.tr-l'), fill = () => { const L = M.store.trashed(); const X = gone(); if (!L.length && !X.length) { d.close(); D.draw(); return; } list.replaceChildren(...X.map(([b, l]) => h('div.tr-r', h('i.ls-n', { html: M.ic('pagep', 18) }), h('span', h('b', l.t || 'بدون عنوان'), h('small', `درس من «${b.title}»، انحذف ${M.ago(l.trash)}`)), h('button.btn', { type: 'button', onclick: () => { M.store.backLesson(b, l.id); fill(); D.draw(); } }, 'رجّعه'), h('button.icb', { type: 'button', 'aria-label': 'حذف نهائي', html: M.ic('trash', 20), onclick: async () => { if (await M.dialog({ title: `حذف «${l.t || 'بدون عنوان'}» نهائياً؟`, text: 'ما راح تقدر ترجعه بعدها.', ok: 'احذف نهائياً', danger: true })) { M.store.eraseLesson(b, l.id); fill(); } } }))), ...L.map((b) => h('div.tr-r', h('i.fd-b', { style: { '--cover': b.color } }), h('span', h('b', b.title), h('small', `${M.lessons(b.lessons.length)}، انحذف ${M.ago(b.trash)}`)), h('button.btn', { type: 'button', onclick: () => { M.store.restore(b); fill(); D.draw(); } }, 'رجّعه'), h('button.icb', { type: 'button', 'aria-label': 'حذف نهائي', html: M.ic('trash', 20), onclick: async () => { if (await M.dialog({ title: `حذف «${b.title}» نهائياً؟`, text: 'ما راح تقدر ترجعه بعدها.', ok: 'احذف نهائياً', danger: true })) { M.store.erase(b); fill(); } } })))); };
      const d = M.sheet(list, { title: 'المحذوفات' }); fill();
    },

    setup() {
      main = $('#shelves'); side = $('#side');
      addEventListener('resize', () => { D.size(); if (!M.screen.phone() && !side.firstChild) D.side(); }); M.on('unlock', D.size);
      M.on('ws-closed', D.draw); M.on('tick', () => { const b = $('.qk button:last-child', main); if (!b || M.screen.locked) return; const X = M.timer, off = X.state.ph === 'off'; b.classList.toggle('on', !off); const t = off ? 'جلسة مذاكرة' : M.clock(X.left()); if (b.lastChild.textContent !== t) b.lastChild.textContent = t; }); M.on('remote', () => { if (!M.stage.book && !M.ws.book) D.draw(); }); M.on('book-look', () => {});
      const find = (e) => { const n = e.target.closest('.nb[data-id]'); return n && [n, M.S.books[n.dataset.id]]; };
      const open = (b) => M.app.openBook(b);
      main.addEventListener('click', (e) => { const f = find(e); if (!f || performance.now() < quiet) return; if (e.target.closest('.nb-o')) return M.app.openNote(f[1]); if (e.target.closest('.nb-m')) return D.menu(f[1], e.target.closest('.nb-m')); open(f[1]); });
      main.addEventListener('keydown', (e) => { const f = find(e); if (!f || e.target.closest('.nb-m,.nb-o')) return; if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(f[1]); } if (e.key === 'Delete') D.del(f[1]); });
      main.addEventListener('contextmenu', (e) => { const f = find(e); if (f && !drag) { e.preventDefault(); D.menu(f[1], null, { x: e.clientX, y: e.clientY }); } });
      /* ميلان خفيف مع الماوس */
      main.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' || drag || M.still()) return; const n = e.target.closest('.nb[data-id]'); if (!n) return; const r = n.firstChild.getBoundingClientRect(); n.style.setProperty('--ry', (((e.clientX - r.left) / r.width - 0.5) * 13).toFixed(1) + 'deg'); n.style.setProperty('--rx', ((0.5 - (e.clientY - r.top) / r.height) * 10).toFixed(1) + 'deg'); });
      /* سحب الدفتر بين المجلدات: بالماوس مباشرة، وباللمس بعد ضغطة مطوّلة */
      main.addEventListener('pointerdown', (e) => {
        const f = find(e); if (!f || e.button || e.target.closest('.nb-m,.nb-o')) return; const d = { n: f[0], b: f[1], x: e.clientX, y: e.clientY, id: e.pointerId, touch: e.pointerType !== 'mouse' };
        const start = () => { const r = d.n.firstChild.getBoundingClientRect(); d.g = d.n.cloneNode(true); d.g.classList.add('ghost'); Object.assign(d.g.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px' }); document.body.append(d.g); d.n.classList.add('held'); document.body.classList.add('grabbing', 'sorting'); d.on = true; if (d.touch && navigator.vibrate) navigator.vibrate(12); };
        const move = (x) => {
          if (x.pointerId !== d.id) return; const dx = x.clientX - d.x, dy = x.clientY - d.y;
          if (!d.on) { if (d.touch) { if (Math.hypot(dx, dy) > 9) end(); return; } if (Math.hypot(dx, dy) < 7) return; start(); }
          d.g.style.transform = `translate(${dx}px,${dy}px) scale(1.05)`; const rows = $$('.row:not([hidden])', main); let best = null, bd = 1e9; for (const r of rows) { const q = r.getBoundingClientRect(), v = x.clientY < q.top ? q.top - x.clientY : x.clientY > q.bottom ? x.clientY - q.bottom : 0; if (v < bd) { bd = v; best = r; } }
          if (best) { const L = $$('.nb[data-id]:not(.held)', best), at = L.find((o) => { const q = o.getBoundingClientRect(); return x.clientY < q.bottom && x.clientX > q.left + q.width / 2; }) || $('.new', best); if (at ? d.n.nextElementSibling !== at || d.n.parentElement !== best : d.n.parentElement !== best) at ? at.before(d.n) : best.append(d.n); }
          const v = x.clientY < 90 ? -9 : x.clientY > innerHeight - 70 ? 9 : 0; if (v) scrollBy(0, v);
        };
        const stop = (x) => { if (d.on) x.preventDefault(); };
        const end = () => {
          clearTimeout(d.t); removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); removeEventListener('touchmove', stop); drag = null; if (!d.on) return;
          quiet = performance.now() + 120; d.g.remove(); d.n.classList.remove('held'); document.body.classList.remove('grabbing', 'sorting');
          const row = d.n.parentElement, L = $$('.nb[data-id]', row), i = L.indexOf(d.n), a = L[i - 1] && M.S.books[L[i - 1].dataset.id].o, z = L[i + 1] && M.S.books[L[i + 1].dataset.id].o;
          const o = a != null && z != null ? (a + z) / 2 : a != null ? a + 1 : z != null ? z - 1 : 1, s = row.dataset.shelf || null; if (o !== d.b.o || s !== d.b.shelf) { d.b.o = o; d.b.shelf = s; M.store.book(d.b); } D.draw();
        };
        drag = d; if (d.touch) d.t = setTimeout(start, 380);
        addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end); addEventListener('touchmove', stop, { passive: false });
      });
      /* صورة تنرمي على كتاب: ينفتح آخر درس وتنزل بآخره */
      main.addEventListener('dragover', (e) => { if (![...(e.dataTransfer.types || [])].includes('Files')) return; e.preventDefault(); const n = e.target.closest('.nb[data-id]'); $$('.nb.over', main).forEach((x) => x !== n && x.classList.remove('over')); if (n) n.classList.add('over'); });
      main.addEventListener('drop', async (e) => { const n = e.target.closest('.nb[data-id]'), fs = [...e.dataTransfer.files].filter((f) => /^image\//.test(f.type)); $$('.nb.over', main).forEach((x) => x.classList.remove('over')); if (!fs.length) return; e.preventDefault(); if (!n) return M.toast('ارمِ الصورة فوق الكتاب نفسه'); const b = M.S.books[n.dataset.id]; await M.app.openBook(b); if (M.ws.ed) { M.caret.edge(M.ws.ed, true); for (const x of fs) await M.editor.picture(x); } });
    },
  });
}

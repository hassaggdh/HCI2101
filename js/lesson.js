/* =========================================================
   lesson.js — واجهة الدروس: قائمة دروس الكتاب، والمحرر الطويل
   الدرس هنا قطعة وحدة. الحفظ يوزعه على صفحات الدفتر (M.store.write)،
   فأي شي تكتبه هنا تلقاه مباشرة على الورق لما تعرض الدفتر.
   أوامر التنسيق نفسها من editor.js، والشريط واللوحة من bar.js وpanel.js
   ========================================================= */
'use strict';
{
  const { $, $$, h, clamp } = M, T = M.store, STAT = ['ما ذاكرته', 'أذاكره', 'متقنه'];
  let el, list, scr, title, ed, doc, last = '', cost = 0, tt = 0, pen = false, back$ = () => {};   // pen: بوضع الكتابة

  const W = (M.ws = {
    book: null, id: null, state: 'shut', STAT,
    get el() { return el; }, get ed() { return W.book ? ed : null; }, get doc() { return doc; }, get scr() { return scr; },
    get lesson() { return W.book ? T.lesson(W.book, W.id) : null; },

    /* ---------- المحرر يسأل، وهنا الجواب ---------- */
    pids: () => T.pagesIn(W.book, W.id),
    own() { const ids = W.pids(); return ids.length ? M.S.pages[ids[0]] : T.newPage(W.book, W.book.pages.length, { l: W.id }); },
    /* الدرس الطويل ياخذ وقت بالتوزيع، فنخفف الحفظ وأنت تكتب بسرعة */
    pace: () => clamp(cost * 9, 420, 1500),
    html() { const x = M.page.dry(ed).replaceAll(M.caret.CAR, ''); return /^<p><\/p>$|^<p><br><\/p>$/.test(x) ? '' : x; },
    save(force) {
      if (!W.book) return; const x = W.html(); if (x === last && !force) return; const t0 = performance.now(); last = x;
      if (T.write(W.book, W.id, x)) { T.book(W.book); W.row(); }
      cost = performance.now() - t0;
    },
    touched(e) {
      clearTimeout(tt); tt = setTimeout(() => { if (!W.book) return; W.meta(); M.emit('doc', e); }, 160);
      hint(); M.emit('doc-now', e);
    },
    /* السطر اللي تكتب فيه يبقى ظاهر. ما ننزّل الدرس إلا لو طلع المؤشر برا الورقة، وبأقل مسافة. open: لوحة المفاتيح توها انفتحت */
    view(open) {
      if (W.state !== 'open' || document.activeElement !== ed) return; const q = M.caret.rect(); if (!q) return; const r = scr.getBoundingClientRect(), low = r.bottom - 10, top = r.top + 6;
      if (q.bottom > low) scr.scrollTop += q.bottom - low + (open ? r.height * 0.3 : 6); else if (q.top < top) scr.scrollTop -= top - q.top + (open ? r.height * 0.15 : 6);
    },
    /* باللمس الدرس للقراءة لين تضغط على سطر أو على «اكتب». فالتحديد والتلوين ما يفتح لوحة المفاتيح */
    write(on = true) { pen = on; if (on || !M.screen.finger) ed.removeAttribute('inputmode'); else ed.inputMode = 'none'; el.classList.toggle('typing', on && document.activeElement === ed); },

    /* ---------- فتح الكتاب ---------- */
    async open(b, o = {}) {
      if (W.state !== 'shut') { if (W.book === b) { if (o.lesson) W.show(o.lesson, o); return; } await W.close({ quiet: true }); }
      W.book = b; W.state = 'moving'; if (M.hist.of !== b.id) M.hist.clear(b.id);
      const p = M.pref.get('les.' + b.id, {}), id = (o.lesson && T.lesson(b, o.lesson) ? o.lesson : null) || (T.lesson(b, p.id) ? p.id : null) || (b.lessons[0] && b.lessons[0].id);
      el.hidden = false; document.body.classList.add('in-ws'); M.screen.lock(true); look(); W.pick(!o.lesson && b.lessons.length > 1);
      if (id) W.show(id, { ...o, y: o.lesson || o.q ? 0 : p.y || 0, quiet: true }); else W.none();
      M.emit('ws-open', b); if (!o.still) M.route.go(1, b, W.at()); else M.route.set(1, b, W.at());
      if (o.from && !M.still()) await grow(o.from);
      W.state = 'open'; M.emit('ws-ready', b);
      if (!b.lessons.length && !o.still) W.add();
    },
    async close(o = {}) {
      if (W.state !== 'open') return; W.keep(); M.emit('settle'); if (document.activeElement && el.contains(document.activeElement)) document.activeElement.blur();
      const b = W.book; W.state = 'moving'; M.emit('ws-closing', b); M.menuClose();
      if (!o.quiet && !M.still()) { el.classList.add('out'); await M.wait(190); }
      W.book = null; W.id = null; last = ''; ed.replaceChildren(); el.hidden = true; el.classList.remove('out', 'focus', 'pick'); document.body.classList.remove('in-ws'); W.state = 'shut'; back$(); if (!o.keep) M.screen.lock(false);
      M.emit('ws-closed', b);
    },
    keep() { if (W.book && W.id) M.pref.set('les.' + W.book.id, { id: W.id, y: Math.round(scr.scrollTop), t: Date.now() }); },
    at: () => Math.max(0, W.book.lessons.findIndex((l) => l.id === W.id)),

    /* ---------- درس واحد ---------- */
    show(id, o = {}) {
      const b = W.book, l = b && T.lesson(b, id); if (!l) return;
      if (W.id && W.id !== id) { W.keep(); M.emit('settle'); M.hist.close(); }
      el.classList.remove('empty'); if (!o.quiet) W.pick(false); if (W.id !== id && !o.focus && M.screen.finger && document.activeElement === ed) ed.blur(); if (W.id !== id || o.force) { W.id = id; fill(); scr.scrollTop = o.y || 0; }
      if (!o.quiet) M.route.set(1, b, W.at());
      W.draw(); W.meta(); M.emit('lesson', l);
      if (o.q) setTimeout(() => M.find.flash(o.q), 80); if (o.focus) { if (l.t) { W.write(); M.caret.edge(ed, true); } else title.focus({ preventScroll: true }); }
    },
    /* الجوال: القائمة والدرس كل واحد شاشة. وزر الرجوع يطلعك من الدرس للقائمة أول */
    pick(on) { el.classList.toggle('pick', on); back$(); back$ = () => {}; if (!on && M.screen.phone() && W.book && W.book.lessons.length > 1) back$ = M.onBack(() => { if (W.state === 'open' && !el.classList.contains('pick')) W.leave(); }); },
    leave() { M.screen.hide(); W.keep(); W.pick(true); W.draw(); },
    none() { W.id = null; last = ''; title.value = ''; ed.replaceChildren(); el.classList.add('empty'); W.draw(); M.emit('lesson', null); },
    add(o = {}) {
      const b = W.book; if (!b) return; M.emit('settle'); let l;
      M.hist.run(b, [], () => { l = T.newLesson(b, o, o.after === undefined ? null : o.after); });
      W.show(l.id, { focus: !o.html }); const r = $(`.ls[data-id="${l.id}"]`, list); if (r) { r.scrollIntoView({ block: 'nearest' }); if (!M.still()) r.animate([{ opacity: 0, translate: '24px 0' }, { opacity: 1, translate: '0 0' }], { duration: 260, easing: 'cubic-bezier(.22,.8,.24,1)' }); }
      return l;
    },
    remove(id) {
      const b = W.book, i = b.lessons.findIndex((l) => l.id === id), l = b.lessons[i]; if (!l) return; M.emit('settle');
      M.hist.run(b, T.pagesIn(b, id), () => T.dropLesson(b, id));
      const n = b.lessons[Math.min(i, b.lessons.length - 1)]; if (W.id === id) { W.id = null; n ? W.show(n.id, { quiet: true }) : W.none(); } else W.draw();
      M.toast(`انحذف «${l.t || 'بدون عنوان'}»، ويبقى بالمحذوفات ٣٠ يوم`, 7000, { label: 'تراجع', fn: () => { if (T.lesson(b, id)) return; T.backLesson(b, id); if (W.book === b) W.show(id, { quiet: true }); } });
    },
    /* يقص الدرس لدروس: كل عنوان كبير (أو فرعي لو ما فيه كبير) يبدأ درس */
    split(id) {
      const b = W.book; M.emit('settle'); const box = h('div'); box.innerHTML = T.read(b, id); const tag = $$(':scope > h1', box).length > 1 || ($(':scope > h1', box) && !$(':scope > h2', box)) ? 'H1' : 'H2', parts = [{ t: null, k: [] }];
      for (const n of [...box.children]) n.tagName === tag && n.textContent.trim() ? parts.push({ t: n.textContent.trim(), k: [] }) : parts.at(-1).k.push(n);
      if (parts.length < 2) return M.toast('ما فيه عناوين نقسم عليها. حط عنوان قبل كل درس وجرّب');
      const text = (L) => L.map((n) => n.outerHTML).join(''); let n = 0;
      M.hist.run(b, T.pagesIn(b, id), () => {
        const l = T.lesson(b, id), head = parts.shift(), has = head.k.some((x) => x.textContent.trim() || x.matches('figure,.vo')); let after = id;
        if (has) T.write(b, id, text(head.k)); else { const f = parts.shift(); l.t = f.t; T.write(b, id, text(f.k)); n++; }
        for (const p of parts) { after = T.newLesson(b, { t: p.t, html: text(p.k) }, after).id; n++; } T.book(b);
      });
      W.show(W.id, { force: true, quiet: true }); M.toast(`صار ${M.lessons(n)}`, 5000, { label: 'تراجع', fn: () => M.app.undo() });
    },
    status(id, st) { T.setLesson(W.book, T.lesson(W.book, id), { st }); W.draw(); W.meta(); },

    /* ---------- الرسم ---------- */
    draw() {
      const b = W.book; if (!b) return;
      $('#w-n').textContent = b.lessons.length ? M.ar(b.lessons.length) : ''; if (M.screen.phone() && el.classList.contains('pick')) { const c = M.cards.count(b), r = $('#w-rvw'); r.hidden = !c; $('span', r).textContent = `راجع ${M.n(c, ['بطاقة', 'بطاقتين', 'بطاقات', 'بطاقة'])}`; }
      list.replaceChildren(...b.lessons.map((l, i) => row(l, i)));
      const n = W.at(), nx = $('#w-nx'), go = (l, t, cls) => l && h('button' + cls, { type: 'button', onclick: () => { W.show(l.id); scr.scrollTop = 0; } }, h('small', t), h('b', { dir: 'auto' }, l.t || 'بدون عنوان')); nx.replaceChildren(...[go(b.lessons[n + 1], 'الدرس الجاي', '.nx-n'), go(b.lessons[n - 1], 'اللي قبله', '.nx-p')].filter(Boolean));
      const on = $('.ls[aria-current=true]', list); if (on) { const r = on.getBoundingClientRect(), q = list.getBoundingClientRect(); if (r.top < q.top || r.bottom > q.bottom) on.scrollIntoView({ block: 'nearest' }); }
    },
    row() { const l = W.lesson, e = l && $(`.ls[data-id="${l.id}"]`, list); if (e) e.replaceWith(row(l, W.at())); },
    meta() {
      const l = W.lesson; if (!l) return; const n = (ed.innerText.match(/[\p{L}\p{N}]+/gu) || []).length, p = W.own();
      $('#w-day').textContent = M.day(p.at); $('#w-words').textContent = n ? M.n(n, ['كلمة وحدة', 'كلمتين', 'كلمات', 'كلمة']) : 'ما فيه كلام للحين'; $('#w-read').textContent = n > 60 ? `تنقرا بـ${M.n(Math.max(1, Math.round(n / 170)), ['دقيقة', 'دقيقتين', 'دقايق', 'دقيقة'])}` : '';
      const s = $('#w-st'); s.dataset.st = l.st || 0; $('span', s).textContent = STAT[l.st || 0];
    },
    refresh() { if (!W.book) return; if (!M.S.books[W.book.id]) return void W.close(); W.book = M.S.books[W.book.id]; look(); if (W.lesson) W.show(W.id, { force: true, quiet: true, y: scr.scrollTop }); else if (W.book.lessons[0]) W.show(W.book.lessons[0].id, { quiet: true }); else W.none(); },

    /* ينزل لأول مكان فيه العنصر ويومض عليه */
    reveal(n) { if (!n) return; const r = n.getBoundingClientRect(), q = scr.getBoundingClientRect(); scr.scrollTo({ top: scr.scrollTop + r.top - q.top - q.height * 0.3, behavior: M.still() ? 'auto' : 'smooth' }); n.classList.remove('blink'); void n.offsetWidth; n.classList.add('blink'); setTimeout(() => n.classList.remove('blink'), 1500); },
    /* رقم صفحة الدفتر اللي فيها السطر اللي أنت عليه */
    pageNow() {
      const ids = W.pids(); if (!ids.length) return 0; const first = W.book.pages.indexOf(ids[0]), top = scr.getBoundingClientRect().top + 90, L = [...ed.children], at = L.findIndex((c) => c.getBoundingClientRect().bottom > top); if (at <= 0 || scr.scrollTop < 40) return first;
      const key = L[at].textContent.trim().slice(0, 24), k = key ? ids.findIndex((id) => { const d = h('div'); d.innerHTML = M.S.pages[id].html; return d.textContent.includes(key); }) : -1; return first + Math.max(0, k);
    },

    setup() {
      el = $('#ws'); list = $('#w-list'); scr = $('#w-scr'); doc = $('#w-doc'); title = $('#w-title'); ed = $('.ed', doc);
      M.editor.bind(doc); M.voice.bind(doc);
      $('#w-back').addEventListener('click', () => (M.screen.phone() && !el.classList.contains('pick') && W.book.lessons.length ? W.leave() : M.app.desk()));
      $('#w-open').addEventListener('click', () => M.app.openNote(W.book)); $('#w-add').addEventListener('click', () => W.add()); $('#w-rvw').addEventListener('click', () => M.cards.open(W.book, null)); $('#w-add2').addEventListener('click', () => W.add());
      $('#w-book').addEventListener('click', () => M.app.editBook(W.book));
      $('#w-st').addEventListener('click', (e) => { const l = W.lesson; M.menu(e.currentTarget, STAT.map((t, i) => ({ ic: ['dash', 'half', 'ok'][i], label: t, on: (l.st || 0) === i, fn: () => W.status(l.id, i) }))); });
      $('#w-focus').addEventListener('click', () => { const on = el.classList.toggle('focus'); $('#w-focus').innerHTML = M.ic(on ? 'unfocus' : 'focus', 20); });

      /* العنوان */
      title.addEventListener('input', () => { const l = W.lesson; if (!l) return; const v = title.value.replace(/\s*\n\s*/g, ' '); if (v !== title.value) title.value = v; fit(); if (M.hist.fresh('T' + l.id)) M.emit('settle'); M.hist.type(W.book, 'T' + l.id, W.pids()); l.t = v.trim(); l.up = Date.now(); T.book(W.book); W.row(); rename(); });
      title.addEventListener('keydown', (e) => { if (e.key === 'Enter' || (e.key === 'ArrowDown' && title.selectionStart >= title.value.length)) { e.preventDefault(); W.write(); M.caret.edge(ed, false); } });
      title.addEventListener('blur', () => { rename.now(); M.hist.close(); });
      doc.addEventListener('keydown', (e) => { if (e.target !== ed || (e.key !== 'Backspace' && e.key !== 'ArrowUp')) return; const f = ed.firstElementChild, s = getSelection(); if (!s.isCollapsed || !f || !f.contains(s.focusNode)) return; const r = document.createRange(); r.selectNodeContents(ed); r.setEnd(s.focusNode, s.focusOffset); if (r.toString() || (e.key === 'Backspace' && !f.matches('p'))) return; e.preventDefault(); title.focus(); title.setSelectionRange(title.value.length, title.value.length); });

      /* القائمة: فتح، خيارات، وسحب للترتيب */
      list.addEventListener('click', (e) => { const r = e.target.closest('.ls'); if (!r || W.quiet > performance.now()) return; if (e.target.closest('.ls-m')) return menu(r.dataset.id, e.target.closest('.ls-m')); W.show(r.dataset.id); });
      list.addEventListener('contextmenu', (e) => { const r = e.target.closest('.ls'); if (r) { e.preventDefault(); menu(r.dataset.id, null, { x: e.clientX, y: e.clientY }); } });
      sort();

      /* الضغط تحت آخر سطر يحط المؤشر بآخر الدرس. باللمس ننتظر لمسة كاملة، عشان ما ينفتح الكيبورد وأنت تنزل بالدرس */
      const under = (e) => e.target === scr || e.target === doc || e.target.closest('.tail'), end = () => { const z = ed.lastElementChild; if (z && !z.matches('p')) M.editor.edit(() => ed.append(h('p', h('br'))), ed); M.caret.edge(ed, true); };
      scr.addEventListener('pointerdown', (e) => { if (e.button || e.pointerType === 'touch' || !under(e)) return; e.preventDefault(); end(); });
      scr.addEventListener('click', (e) => { if (!M.screen.finger || !under(e) || !W.lesson) return; W.write(); end(); });
      /* لمسة قصيرة على سطر = اكتب هنا. وضغطة مطوّلة = حدّد، وتبقى لوحة المفاتيح مقفولة */
      let tap = null; const far = (t) => Math.hypot(t.clientX - tap.x, t.clientY - tap.y) > 10;
      doc.addEventListener('touchstart', (e) => { const t = e.touches[0]; tap = e.touches.length === 1 ? { x: t.clientX, y: t.clientY, at: performance.now(), some: !getSelection().isCollapsed } : null; }, { passive: true });
      doc.addEventListener('touchmove', (e) => { if (tap && far(e.touches[0])) tap = null; }, { passive: true });
      doc.addEventListener('touchend', (e) => { const k = tap; tap = null; if (k && performance.now() - (M.tr.shut || 0) < 600) return e.preventDefault(); if (!k || pen || k.some || e.defaultPrevented || performance.now() - k.at > 420 || !e.target.closest('.ed') || e.target.closest('figure,.vo,a')) return; if (M.words.tap({ clientX: k.x, clientY: k.y })) return e.preventDefault(); W.write(); });
      /* دخل المؤشر أو طلع: شريط التنسيق يطلع مع الكتابة بس */
      const mode = () => { const on = document.activeElement === ed; if (!on && pen) W.write(false); else el.classList.toggle('typing', on && (pen || !M.screen.finger)); };
      doc.addEventListener('focusin', mode); doc.addEventListener('focusout', () => setTimeout(mode, 90)); ed.addEventListener('input', () => { if (!pen && M.screen.finger && !M.editor.busy && !M.dictate.on) W.write(); }); M.on('hand', () => { if (document.activeElement !== ed) W.write(false); });
      /* صورة تنرمي على الدرس تنزل مكان المؤشر */
      scr.addEventListener('dragover', (e) => { if ([...(e.dataTransfer.types || [])].includes('Files')) { e.preventDefault(); const c = document.caretRangeFromPoint && document.caretRangeFromPoint(e.clientX, e.clientY); if (c && ed.contains(c.startContainer)) { ed.focus({ preventScroll: true }); getSelection().removeAllRanges(); getSelection().addRange(c); } } });
      scr.addEventListener('drop', async (e) => { const fs = [...(e.dataTransfer.files || [])].filter((f) => /^image\//.test(f.type)); if (!fs.length) return; e.preventDefault(); for (const f of fs) await M.editor.picture(f); });
      let raf = 0; scr.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; el.classList.toggle('down', scr.scrollTop > 6); M.emit('ws-scroll'); }); }, { passive: true });

      M.on('hist-applied', ({ e }) => { if (!W.book || W.book.id !== e.b || M.stage.book) return; back(); });
      M.on('book-look', (b) => { if (W.book && W.book.id === b.id) look(); }); M.on('lessons', () => { if (W.book) W.draw(); });
      M.on('settle', () => rename.flush && rename.flush());
      addEventListener('pagehide', () => W.keep());
    },
  });

  /* العنوان جزء من أول صفحة، فتغييره يعيد توزيع الدرس */
  let named = 0; const rename = () => { clearTimeout(named); named = setTimeout(rename.now, 500); }; rename.now = () => { if (!named) return; clearTimeout(named); named = 0; if (W.book && W.lesson) { last = W.html(); T.write(W.book, W.id, last); T.book(W.book); } }; rename.flush = rename.now;

  /* ارتفاع العنوان من نسخة مخفية وراه، فما ينكمش ويتمدد مع كل حرف */
  const fit = () => { $('#w-ttl').dataset.v = title.value; };
  function look() { const b = W.book; el.dataset.skin = b.skin; el.style.setProperty('--cover', b.color); $('#w-book b').textContent = b.title; document.title = b.title + ' | مذكرتي'; }
  function fill() { const b = W.book, l = W.lesson; M.editor.drop(); title.value = l.t; ed.innerHTML = T.read(b, l.id) || '<p><br></p>'; M.page.wet(ed); fit(); if (document.activeElement !== ed) W.write(false); last = W.html(); hint(); }
  function hint() { const e = !/\S/.test(ed.textContent) && !$('figure,.vo,table,li,pre', ed); doc.classList.toggle('blank', e); }

  /* بعد التراجع: نعيد رسم الدرس والمؤشر يرجع لمكان التغيير */
  function back() {
    const b = W.book; if (!T.lesson(b, W.id)) { const n = b.lessons[0]; W.id = null; return n ? W.show(n.id, { quiet: true }) : W.none(); }
    const was = ed.textContent, y = scr.scrollTop, on = document.activeElement === ed; W.draw(); fill(); scr.scrollTop = y; W.meta(); M.emit('lesson', W.lesson);
    if (!on) return; const now = ed.textContent; let i = 0; while (i < was.length && i < now.length && was[i] === now[i]) i++; let a = was.length, z = now.length; while (a > i && z > i && was[a - 1] === now[z - 1]) { a--; z--; }
    const w = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT); let n, u = 0; while ((n = w.nextNode())) { if (u + n.data.length >= z) { const r = document.createRange(); r.setStart(n, z - u); r.collapse(true); ed.focus({ preventScroll: true }); getSelection().removeAllRanges(); getSelection().addRange(r); const q = r.getBoundingClientRect(), v = scr.getBoundingClientRect(); if (q.top < v.top + 60 || q.bottom > v.bottom - 30) scr.scrollTop += q.top - v.top - v.height * 0.4; return; } u += n.data.length; }
    M.caret.edge(ed, true);
  }

  /* ---------- سطر بالقائمة ---------- */
  function row(l, i) {
    const n = T.pagesIn(W.book, l.id).filter((id) => !T.blank(M.S.pages[id])).length, on = l.id === W.id;
    return h('div.ls', { data: { id: l.id, st: l.st || 0 }, 'aria-current': on ? 'true' : null, style: { '--c': T.tint(i) } },
      h('button.ls-b', { type: 'button' }, h('i.ls-n', l.st === 2 ? { html: M.ic('ok', 16), 'aria-label': STAT[2] } : {}, l.st === 2 ? null : M.ar(i + 1)), h('span.ls-t', h('b', { dir: 'auto', class: l.t ? '' : 'no' }, l.t || 'بدون عنوان'), h('small', n > 1 ? `${M.pages(n)}، ${M.ago(l.up)}` : n ? M.ago(l.up) : 'فاضي'))),
      h('button.ls-m', { type: 'button', 'aria-label': 'خيارات ' + (l.t || 'الدرس'), 'aria-haspopup': 'menu', html: M.ic('dots', 20) }));
  }
  function menu(id, at, xy) {
    const b = W.book, l = T.lesson(b, id), others = T.books().filter((x) => x.id !== b.id && !x.demo).slice(0, 8);
    M.menu(at, [
      { el: h('div.sg.st3', { role: 'group', 'aria-label': 'حالة الدرس' }, STAT.map((t, i) => h('button', { type: 'button', 'aria-pressed': String((l.st || 0) === i), onclick: () => { M.menuClose(); W.status(id, i); } }, t))) }, '-',
      { ic: 'book', label: 'افتحه بالدفتر', fn: () => M.app.openNote(b, Math.max(0, T.firstOf(b, id))) },
      { ic: 'split', label: 'قسّمه لدروس حسب العناوين', fn: () => W.split(id) },
      { ic: 'copy', label: 'انسخه', fn: () => { M.emit('settle'); let n; M.hist.run(b, [], () => { n = T.copyLesson(b, id); }); W.show(n.id); } },
      others.length ? { ic: 'books', label: 'انقله لكتاب ثاني', fn: () => M.menu(at, others.map((x) => ({ dot: x.color, label: x.title, fn: () => { M.emit('settle'); T.copyLesson(b, id, x); W.remove(id); M.toast(`انتقل إلى «${x.title}»`); } })), xy) } : null,
      { ic: 'print', label: 'اطبعه أو احفظه PDF', fn: () => M.print$.open(b, null, id) }, '-',
      { ic: 'trash', danger: true, label: 'احذفه', fn: () => W.remove(id) },
    ], { ...xy, title: l.t || 'بدون عنوان' });
  }

  /* سحب الدروس: بالماوس مباشرة، وباللمس بعد ضغطة مطوّلة */
  function sort() {
    list.addEventListener('pointerdown', (e) => {
      const r = e.target.closest('.ls'); if (!r || e.button || e.target.closest('.ls-m')) return; const touch = e.pointerType !== 'mouse', y0 = e.clientY, x0 = e.clientX; let on = false, t = 0;
      const start = () => { on = true; r.classList.add('held'); document.body.classList.add('grabbing'); if (touch && navigator.vibrate) navigator.vibrate(12); };
      const move = (x) => {
        if (x.pointerId !== e.pointerId) return; const dy = x.clientY - y0;
        if (!on) { if (touch) { if (Math.hypot(dy, x.clientX - x0) > 9) end(); return; } if (Math.abs(dy) < 6) return; start(); }
        const L = $$('.ls', list).filter((o) => o !== r), at = L.find((o) => { const q = o.getBoundingClientRect(); return x.clientY < q.top + q.height / 2; }); if (at ? r.nextElementSibling !== at : list.lastElementChild !== r) at ? at.before(r) : list.append(r);
        const q = list.getBoundingClientRect(); if (x.clientY < q.top + 30) list.scrollTop -= 8; else if (x.clientY > q.bottom - 30) list.scrollTop += 8;
      };
      const stop = (x) => { if (on) x.preventDefault(); };
      const end = () => {
        clearTimeout(t); for (const [n, f] of [['pointermove', move], ['pointerup', end], ['pointercancel', end], ['touchmove', stop]]) removeEventListener(n, f); if (!on) return;
        W.quiet = performance.now() + 120; document.body.classList.remove('grabbing'); const to = $$('.ls', list).indexOf(r), id = r.dataset.id; M.emit('settle'); if (T.lesson(W.book, id) && W.book.lessons[to].id !== id) M.hist.run(W.book, [], () => T.moveLesson(W.book, id, to)); W.draw();
      };
      if (touch) t = setTimeout(start, 380);
      addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end); addEventListener('touchmove', stop, { passive: false });
    });
  }

  /* الكتاب يكبر من مكانه بالمكتب لين يصير الورقة اللي تكتب عليها */
  async function grow(from) {
    const f = $('.ws-m', el).getBoundingClientRect(), cv = M.cover(W.book, { flat: true }), box = h('div.grow', cv), s0 = from.w / 529, s1 = f.width / 529, over = [$('.cv-label', cv), $('.cv-band', cv)];
    $('.cv-rib', cv).remove(); document.body.append(box); el.style.setProperty('--in', 0);
    await M.tween(470, (t) => {
      const k = M.ease(t); box.style.transform = `translate(${M.lerp(from.x, f.left, k)}px,${M.lerp(from.y, f.top, k)}px) rotate(${(from.r || 0) * (1 - k)}deg) scale(${M.lerp(s0, s1, k)})`;
      for (const o of over) o.style.opacity = clamp(1 - (t - 0.1) / 0.3); box.style.opacity = clamp((1 - t) / 0.3); el.style.setProperty('--in', clamp((t - 0.55) / 0.4).toFixed(3));
    });
    box.remove(); el.style.removeProperty('--in');
  }
}

/* =========================================================
   store.js — الدفاتر والصفحات بالذاكرة، وحفظها، والتراجع
   الدفتر:  { id, title, color, skin, rule, tone, font, shelf, o, at, up, lessons:[…], pages:[id…], bin?, trash?, demo? }
   الدرس:   { id, t العنوان, st حالته 0|1|2, w:[كلماته], at, up }   داخل الدفتر
   الصفحة: { id, b, l رقم الدرس, html, objs:[], ink:[], at, up, mark?, rule? }
   نص الدرس = صفحاته ورا بعض. واجهة الدروس تكتبه كقطعة وحدة، والدفتر يوزعه على الورق.
   up = وقت آخر تعديل، وعليه يعتمد الدمج بين الأجهزة
   ========================================================= */
'use strict';
{
  const S = (M.S = { space: 'guest', books: {}, pages: {}, shelves: {}, gone: {}, legacy: 0 });
  const dirty = new Map();                                // مفتاح السطر -> دالة تجيب قيمته الحالية
  const tick = (t) => Math.max(Date.now(), (t || 0) + 1);
  const KINDS = { b: 'books', p: 'pages', s: 'shelves' };
  const key = (k, id) => `${S.space}|${k}|${id}`;

  M.LOOK = {
    colors: ['#23262b', '#1f3a6e', '#8aa7ff', '#38bdf8', '#1d7a68', '#72d391', '#d8b36b', '#e8893a', '#ef6262', '#8e2433', '#c084fc', '#e9e2d3'],
    skins: { leather: 'جلد', linen: 'كتّان' },
    rules: { lines: 'مسطّر', grid: 'مربعات', dots: 'نقط', plain: 'سادة' },
    tones: { cream: 'كريمي', white: 'أبيض', black: 'أسود' },
    fonts: { hand: 'خط يد', ruqaa: 'رقعة', naskh: 'نسخ', sans: 'واضح' },
    marks: ['#ef4b4b', '#f59b23', '#f4d03a', '#3fb56b', '#3b82f6', '#a663e8'],
  };

  /* أقلام تحديد المهم: كل لون له معنى. الترتيب هو ترتيب الأقلام باللوحة */
  M.MARKS = { y: ['مهم', '#ffe13a'], g: ['تعريف', '#8ce880'], b: ['مثال', '#80d4ff'], p: ['يجي بالاختبار', '#ffa4ce'], o: ['ما فهمته', '#ffbe60'] };

  const flush = async () => {
    if (!dirty.size) return;
    const list = [...dirty].map(([k, f]) => [k, f()]);
    dirty.clear();
    try { await M.db.write(list); M.emit('saved'); }
    catch (e) { console.error(e); M.emit('save-failed', e); }
  };
  const later = M.debounce(flush, 220);
  const put = (k, id) => { dirty.set(key(k, id), ((kind) => () => { const v = S[KINDS[kind]][id]; return v || null; })(k)); later(); };
  const meta = () => { dirty.set(key('m', 'meta'), () => ({ gone: S.gone, legacy: S.legacy })); later(); };
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { M.emit('settle'); later.cancel(); flush(); } });
  addEventListener('pagehide', () => { M.emit('settle'); later.cancel(); flush(); });

  const T = (M.store = {
    flush: async () => { later.cancel(); await flush(); },
    /* يحمّل مساحة: guest أو رقم المستخدم */
    async load(space) {
      await T.flush();
      Object.assign(S, { space, books: {}, pages: {}, shelves: {}, gone: {}, legacy: 0 });
      M.hist.clear();
      for (const [k, v] of await M.db.all(space + '|')) {
        const [, kind, id] = k.split('|');
        if (kind === 'm') { S.gone = v.gone || {}; S.legacy = v.legacy || 0; }
        else if (KINDS[kind]) S[KINDS[kind]][id] = v;
      }
      T.repair();
    },
    /* صفحة بدون دفتر، أو دفتر يشير لصفحة ناقصة: نصلحها بدل ما تختفي */
    repair() {
      for (const b of Object.values(S.books)) { b.pages = (b.pages || []).filter((id) => S.pages[id]); b.lessons ||= []; }
      for (const p of Object.values(S.pages)) { p.objs ||= []; p.ink ||= []; p.html ||= ''; const b = S.books[p.b]; if (b && !b.pages.includes(p.id) && !(b.bin || []).some((x) => x.id === p.l)) b.pages.push(p.id); }
      for (const b of Object.values(S.books)) T.group(b);
    },
    /* صفحات كل درس ورا بعض، وما فيه صفحة بدون درس */
    group(b) {
      const ok = new Set(b.lessons.map((l) => l.id)); let last = b.lessons.length ? b.lessons[0].id : null;
      for (const id of b.pages) { const p = S.pages[id]; if (ok.has(p.l)) { last = p.l; continue; } if (!last) { const l = lesson({ at: p.at, up: p.up }); b.lessons.push(l); ok.add(l.id); last = l.id; } p.l = last; }
      const by = {}; for (const id of b.pages) (by[S.pages[id].l] ||= []).push(id); b.pages = b.lessons.flatMap((l) => by[l.id] || []);
    },
    /* الوقت دايم يزيد حتى لو ساعة الجهاز متأخرة، وإلا ضاع التعديل بالدمج */
    book: (b, touch = true) => { if (touch) b.up = tick(b.up); put('b', b.id); if (touch) M.emit('changed', { book: b.id }); return b; },
    page: (p, touch = true) => { if (touch) p.up = tick(p.up); put('p', p.id); if (touch) M.emit('changed', { page: p.id, book: p.b }); return p; },
    shelf: (s, touch = true) => { if (touch) s.up = tick(s.up); put('s', s.id); if (touch) M.emit('changed', { shelf: s.id }); return s; },
    meta,
    put,

    newBook(o = {}) {
      const b = { id: o.id || M.uid(), title: 'كتاب جديد', color: T.freeColor(), skin: 'leather', rule: 'lines', tone: 'cream', font: 'hand', shelf: null, o: T.lastOrder() + 1, at: Date.now(), lessons: [], pages: [], ...o };
      S.books[b.id] = b; delete S.gone[b.id];
      return T.book(b);
    },
    newPage(b, at = b.pages.length, o = {}) {
      if (!o.l) { const near = S.pages[b.pages[at - 1]] || S.pages[b.pages[at]]; o = { ...o, l: near ? near.l : (b.lessons.at(-1) || (b.lessons.push(lesson()), b.lessons.at(-1))).id }; }
      const p = { id: M.uid(), b: b.id, html: '', objs: [], ink: [], at: Date.now(), ...o };
      S.pages[p.id] = p; b.pages.splice(at, 0, p.id);
      T.page(p); T.book(b);
      return p;
    },
    /* يضمن وجود الصفحة رقم i (الدفتر الحقيقي فيه ورق فاضي قدّام) */
    ensurePage(b, i) { while (b.pages.length <= i) T.newPage(b); return S.pages[b.pages[i]]; },
    dropPage(b, id) { b.pages = b.pages.filter((x) => x !== id); delete S.pages[id]; put('p', id); T.book(b); },

    /* ---------- الدروس ---------- */
    tint: (n) => M.LOOK.marks[((n % 6) + 6) % 6],
    lesson: (b, id) => b.lessons.find((l) => l.id === id) || null,
    /* صفحات الدرس، بترتيبها */
    pagesIn: (b, lid) => b.pages.filter((id) => S.pages[id] && S.pages[id].l === lid),
    firstOf: (b, lid) => b.pages.findIndex((id) => S.pages[id].l === lid),
    lessonAt(b, i) { const p = S.pages[b.pages[Math.min(i, b.pages.length - 1)]]; return p ? T.lesson(b, p.l) : b.lessons.at(-1) || null; },
    newLesson(b, o = {}, after) {
      const l = lesson(o), k = after ? b.lessons.findIndex((x) => x.id === after) + 1 : b.lessons.length, next = b.lessons[k], html = o.html || '';
      const at = next && T.firstOf(b, next.id) >= 0 ? T.firstOf(b, next.id) : b.pages.length; b.lessons.splice(k, 0, l);
      T.newPage(b, at, { l: l.id }); if (html || l.t) T.write(b, l.id, html); return l;
    },
    /* نص الدرس كقطعة وحدة بدون عنوانه */
    read(b, lid) { const d = document.createElement('div'); d.innerHTML = M.flow.join(T.pagesIn(b, lid).map((id) => S.pages[id].html)); const t = d.querySelector('h1.ttl'); if (t && t === d.firstElementChild) t.remove(); return d.innerHTML; },
    /* يوزع نص الدرس على صفحاته: اللي ما تغيّرت ما تنلمس، ويزيد أو ينقص صفحات حسب الحاجة */
    write(b, lid, html) {
      const l = T.lesson(b, lid); if (!l) return; let ids = T.pagesIn(b, lid);
      const full = (l.t ? `<h1 class="ttl">${M.esc(l.t)}</h1>` : '') + html, parts = M.flow.pages(full || '', { font: b.font }, ids.map((id) => S.pages[id].html)); let hit = false;
      if (!ids.length) { T.newPage(b, b.pages.length, { l: lid }); ids = T.pagesIn(b, lid); }
      parts.forEach((x, k) => {
        if (k < ids.length) { const p = S.pages[ids[k]]; if (p.html !== x) { M.hist.touch(p.id); if (T.blank(p)) p.at = Date.now(); p.html = x; T.page(p); hit = true; } }
        else { T.newPage(b, b.pages.indexOf(ids.at(-1)) + 1, { l: lid, html: x }); ids = T.pagesIn(b, lid); hit = true; }
      });
      /* صفحات زادت عن النص: تنشال، إلا اللي عليها رسم أو صور */
      for (const id of ids.slice(parts.length)) { const p = S.pages[id]; if (p.ink.length || p.objs.length) { if (p.html) { M.hist.touch(id); p.html = ''; T.page(p); } } else { M.hist.touch(id); T.dropPage(b, id); hit = true; } }
      if (hit) l.up = tick(l.up); return hit;
    },
    /* عنوان الدرس تغيّر من داخل الدفتر */
    retitle(b, lid) { const l = T.lesson(b, lid), id = T.pagesIn(b, lid)[0]; if (!l || !id) return; const d = document.createElement('div'); d.innerHTML = S.pages[id].html; const f = d.firstElementChild, t = f && f.matches('h1.ttl') ? f.textContent.trim() : ''; if (t !== l.t && (t || /\S/.test(d.textContent))) { l.t = t; l.up = tick(l.up); T.book(b); M.emit('lessons', b); } },
    setLesson(b, l, o) { Object.assign(l, o); l.up = tick(l.up); T.book(b); },
    dropLesson(b, lid) { const i = b.lessons.findIndex((l) => l.id === lid), l = b.lessons[i], ids = T.pagesIn(b, lid); if (!l) return; b.lessons.splice(i, 1); b.pages = b.pages.filter((id) => !ids.includes(id)); (b.bin ||= []).push({ ...l, pages: ids, i, trash: Date.now() }); T.book(b); },
    backLesson(b, lid) { const x = (b.bin || []).find((l) => l.id === lid); if (!x) return; const { pages, i, trash, ...l } = x; void trash; b.bin = b.bin.filter((y) => y !== x); if (!b.bin.length) delete b.bin; l.up = tick(l.up); b.lessons.splice(Math.min(i, b.lessons.length), 0, l); b.pages.push(...pages.filter((id) => S.pages[id])); T.group(b); T.book(b); },
    eraseLesson(b, lid) { const x = (b.bin || []).find((l) => l.id === lid); if (!x) return; b.bin = b.bin.filter((y) => y !== x); if (!b.bin.length) delete b.bin; for (const id of x.pages) { delete S.pages[id]; put('p', id); } S.gone[lid] = Date.now(); meta(); T.book(b); },
    moveLesson(b, lid, to) { const i = b.lessons.findIndex((l) => l.id === lid); if (i < 0 || i === to) return; const [l] = b.lessons.splice(i, 1); b.lessons.splice(to, 0, l); l.up = tick(l.up); T.group(b); T.book(b); },
    /* نسخة من الدرس بنفس الدفتر، أو نقله لدفتر ثاني */
    copyLesson(b, lid, dst = b) {
      const l = T.lesson(b, lid), ids = T.pagesIn(b, lid), n = lesson({ ...M.copy(l), id: undefined, t: dst === b ? (l.t || 'بدون عنوان') + ' (نسخة)' : l.t });
      const k = dst === b ? dst.lessons.findIndex((x) => x.id === lid) + 1 : dst.lessons.length; dst.lessons.splice(k, 0, n);
      for (const id of ids) { const p = S.pages[id]; T.newPage(dst, dst.pages.length, { l: n.id, html: p.html, objs: M.copy(p.objs), ink: M.copy(p.ink), rule: p.rule, at: p.at }); }
      T.group(dst); if (dst === b) { const p = S.pages[T.pagesIn(b, n.id)[0]]; if (p) { p.html = p.html.replace(/^<h1 class="ttl">.*?<\/h1>/, `<h1 class="ttl">${M.esc(n.t)}</h1>`); T.page(p); } }
      T.book(dst); return n;
    },
    trash(b) { b.trash = Date.now(); T.book(b); },
    restore(b) { delete b.trash; if (b.shelf && !S.shelves[b.shelf]) b.shelf = null; T.book(b); },
    erase(b) {
      const t = Date.now();
      for (const id of [...b.pages, ...(b.bin || []).flatMap((x) => x.pages)]) { delete S.pages[id]; put('p', id); }
      delete S.books[b.id]; S.gone[b.id] = t; put('b', b.id); meta(); M.emit('changed', {});
    },
    copyBook(b) {
      const { bin, demo, trash, ...o } = M.copy(b); void bin; void demo; void trash; const to = {};
      const n = T.newBook({ ...o, id: undefined, title: b.title + ' (نسخة)', lessons: o.lessons.map((l) => ({ ...l, id: (to[l.id] = M.uid()) })), pages: [], o: b.o + 0.01, at: Date.now() });
      for (const id of b.pages) { const p = S.pages[id]; T.newPage(n, n.pages.length, { l: to[p.l], html: p.html, objs: M.copy(p.objs), ink: M.copy(p.ink), mark: M.copy(p.mark), rule: p.rule }); }
      return n;
    },
    newShelf(title) { const s = { id: M.uid(), title, color: M.LOOK.marks[Object.keys(S.shelves).length % 6], open: true, o: Date.now() }; S.shelves[s.id] = s; return T.shelf(s); },
    dropShelf(s) { for (const b of Object.values(S.books)) if (b.shelf === s.id) { b.shelf = null; T.book(b); } delete S.shelves[s.id]; S.gone[s.id] = Date.now(); put('s', s.id); meta(); M.emit('changed', {}); },

    /* لون الكتاب الجديد: أول لون ما استخدمته، وآخر شي الأخضر لأنه يضيع على اللوح */
    freeColor() { const used = new Set(T.books().map((b) => b.color)), L = [1, 7, 9, 5, 6, 10, 0, 3, 8, 2, 11].map((i) => M.LOOK.colors[i]); return L.find((c) => !used.has(c)) || L[Object.keys(S.books).length % L.length]; },
    lastOrder: () => Math.max(0, ...Object.values(S.books).map((b) => b.o || 0)),
    books: (shelf) => Object.values(S.books).filter((b) => !b.trash && (shelf === undefined || (b.shelf && S.shelves[b.shelf] ? b.shelf : null) === shelf)).sort((a, b) => (a.o || 0) - (b.o || 0)),
    shelves: () => Object.values(S.shelves).sort((a, b) => (a.o || 0) - (b.o || 0)),
    trashed: () => Object.values(S.books).filter((b) => b.trash).sort((a, b) => b.trash - a.trash),
    pagesOf: (b) => b.pages.map((id) => S.pages[id]).filter(Boolean),
    blank: (p) => !p || (!p.objs.length && !p.ink.length && !/<(figure|div|table)|[^\s]/.test(p.html.replace(/<br>|<\/?(p|h1|h2|ul|ol|li|blockquote|b|u|i|s|span|mark)\b[^>]*>|&nbsp;/g, ''))),
    /* آخر صفحة مكتوب فيها، من 1 */
    written(b) { let n = 0; b.pages.forEach((id, i) => { if (!T.blank(S.pages[id])) n = i + 1; }); return n; },
    text: (p) => { const d = document.createElement('div'); d.innerHTML = p.html.replace(/<\/(p|h1|h2|li|blockquote|t[dhr]|pre|div)>/g, '$& ').replace(/<br>/g, ' '); return (d.textContent + ' ' + p.objs.map((o) => [o.x$, o.cap].filter(Boolean).join(' ')).join(' ')).replace(/\s+/g, ' ').trim(); },
    /* الصور والتسجيلات المستخدمة فعلاً */
    mediaIds() {
      const ids = new Set();
      for (const p of Object.values(S.pages)) { for (const m of p.html.matchAll(/data-m="([^"]+)"/g)) ids.add(m[1]); for (const o of p.objs) if (o.m) ids.add(o.m); }
      return ids;
    },
    /* دفاتر المحذوفات تنمسح نهائي بعد 30 يوم */
    sweep() { const old = (t) => Date.now() - t > 30 * 864e5; for (const b of T.trashed()) if (old(b.trash)) T.erase(b); for (const b of Object.values(S.books)) for (const x of [...(b.bin || [])]) if (old(x.trash)) T.eraseLesson(b, x.id); },
  });
  function lesson(o = {}) { return { id: o.id || M.uid(), t: o.t || '', st: o.st || 0, w: o.w || [], at: o.at || Date.now(), up: o.up || Date.now() }; }
}

/* ---------- تراجع وإعادة: للكتابة والرسم والصور كلها بنفس الزر ---------- */
{
  let past = [], future = [], live = null;                // live: الخطوة المفتوحة الحين (دفعة كتابة أو أمر)
  const shot = (id) => { const p = M.S.pages[id]; return p ? { l: p.l, html: p.html, objs: M.copy(p.objs), ink: p.ink.slice(), mark: M.copy(p.mark) || null, rule: p.rule || null } : null; };
  const plan = (b) => JSON.stringify([b.lessons, b.bin || null]);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  /* يقفل الخطوة: ياخذ صورة «بعد» لنفس الصفحات، والصفحات الجديدة قبلها = لا شي */
  function seal(e) {
    const b = M.S.books[e.b]; if (!b) return;
    e.order1 = b.pages.slice(); e.plan1 = plan(b);
    for (const id of e.order1) if (!e.order0.includes(id) && !(id in e.before)) e.before[id] = null;
    e.after = Object.fromEntries(Object.keys(e.before).map((id) => [id, shot(id)]));
    if (same(e.before, e.after) && same(e.order0, e.order1) && same(...[e.plan0, e.plan1].map((x) => x.replace(/"up":\d+/g, '')))) return;
    past.push(e); if (past.length > 120) past.shift(); future = []; M.emit('hist');
  }
  const begin = (book, ids) => ({ b: book.id, before: Object.fromEntries(ids.map((id) => [id, shot(id)])), order0: book.pages.slice(), plan0: plan(book) });

  M.hist = {
    of: null,
    clear(id = null) { past = []; future = []; live = null; M.hist.of = id; M.emit('hist'); },
    can: () => ({ undo: !!(past.length || live), redo: !!future.length }),
    /* أمر واحد = خطوة وحدة */
    run(book, ids, fn) {
      if (live && !live.typing) return fn();                // أمر داخل أمر
      M.hist.close(); const e = (live = begin(book, ids));
      try { return fn(); } finally { live = null; seal(e); }
    },
    /* الكتابة: كل توقف أطول من ثانية يبدأ خطوة جديدة */
    fresh: (pid) => !live || live.pid !== pid || Date.now() - live.t > 1000,
    type(book, pid, ids = [pid]) {
      if (!M.hist.fresh(pid)) { live.t = Date.now(); return; }
      M.hist.close(); live = Object.assign(begin(book, ids), { typing: true, pid, t: Date.now() }); M.emit('hist');
    },
    /* صفحة ثانية بتتغير ضمن نفس الخطوة: نادها قبل التغيير */
    touch(id) { if (live && !(id in live.before)) live.before[id] = shot(id); },
    close() { if (live && live.typing) { const e = live; live = null; seal(e); M.emit('hist'); } },
    undo() { M.emit('settle'); M.hist.close(); const e = past.pop(); if (!e) return null; future.push(e); apply(e, e.before, e.order0, e.plan0); return e; },
    redo() { M.emit('settle'); M.hist.close(); const e = future.pop(); if (!e) return null; past.push(e); apply(e, e.after, e.order1, e.plan1); return e; },
  };
  function apply(e, state, order, pl) {
    const b = M.S.books[e.b]; if (!b) return; const [ls, bin] = JSON.parse(pl); b.lessons = ls; if (bin) b.bin = bin; else delete b.bin;
    for (const id in state) {
      const v = state[id];
      if (!v) { if (M.S.pages[id]) { delete M.S.pages[id]; M.store.put('p', id); } continue; }
      const p = M.S.pages[id] || (M.S.pages[id] = { id, b: b.id, at: Date.now() });
      Object.assign(p, { l: v.l, html: v.html, objs: M.copy(v.objs), ink: v.ink.slice(), mark: M.copy(v.mark), rule: v.rule });
      M.store.page(p);
    }
    b.pages = order.filter((id) => M.S.pages[id]);
    M.store.book(b);
    M.emit('hist'); M.emit('hist-applied', { e, ids: Object.keys(state) });
  }
}

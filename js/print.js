/* =========================================================
   print.js — الطباعة وPDF، والنسخة الاحتياطية
   ========================================================= */
'use strict';
{
  const { h, $, $$ } = M;
  /* M.print محجوزة للصورة المطبوعة، فالطباعة هنا print$ */
  M.print$ = {
    /* i صفحة وحدة · lid درس واحد · بدونها الدفتر كله */
    open(b, i = null, lid = null) {
      M.emit('settle'); let all = i == null, two = true; const L = lid && M.store.pagesIn(b, lid).map((id) => b.pages.indexOf(id)).filter((k) => !M.store.blank(M.S.pages[b.pages[k]])), n = L ? Math.max(1, L.length) : Math.max(1, M.store.written(b)); if (n < 2) two = false;
      const seg = (L, get, set) => { const r = h('div.op', L.map(([v, t]) => h('button', { type: 'button', onclick: () => { set(v); [...r.children].forEach((c, k) => c.setAttribute('aria-pressed', String(L[k][0] === v))); }, 'aria-pressed': String(get() === v) }, t))); return r; };
      const d = M.sheet(h('div.pr', i == null ? null : h('div.fl', h('span', 'وش نطبع؟'), seg([[true, `الدفتر كله (${M.pages(n)})`], [false, 'صفحة ' + M.ar(i + 1)]], () => all, (v) => (all = v))), h('div.fl', h('span', 'بالورقة'), seg([[true, 'صفحتين جنب بعض'], [false, 'صفحة وحدة']], () => two, (v) => (two = v))), h('p.sm', 'للـPDF اختر «حفظ بتنسيق PDF» من نافذة الطباعة.'), h('div.acts', h('button.btn.p', { type: 'button', onclick: async () => { d.close(); await run(b, L ? (L.length ? L : [M.store.firstOf(b, lid)]) : all ? null : [i], two && all); } }, 'اطبع'))), { title: 'طباعة ' + (lid ? (M.store.lesson(b, lid) || {}).t || 'الدرس' : b.title) });
    },
  };
  async function run(b, i, two) {
    const list = i == null ? b.pages.slice(0, Math.max(1, M.store.written(b))).map((_, k) => k) : i, root = h('div', { id: 'print' }), css = h('style', `@page{size:A4 ${two ? 'landscape' : 'portrait'};margin:0}`);
    root.className = two ? 'two' : 'one'; document.body.append(root); document.head.append(css);
    const els = list.map((k) => M.page.build(b, k, { still: true })); if (two && els.length % 2) els.push(h('div.pg.blank'));
    for (let k = 0; k < els.length; k += two ? 2 : 1) root.append(h('div.sheet-p', els.slice(k, k + (two ? 2 : 1)).map((e) => h('div.pw', e))));
    for (const e of els) if (e.dataset.i) M.ink.fit(e, 2);
    await Promise.race([Promise.all($$('img', root).map((im) => new Promise((r) => { if (im.complete && im.src) return r(); im.addEventListener('load', r); im.addEventListener('error', r); }))), M.wait(4000)]); await M.wait(60);
    const done = () => { root.remove(); css.remove(); removeEventListener('afterprint', done); }; addEventListener('afterprint', done); window.print(); setTimeout(() => { if (root.isConnected && !matchMedia('print').matches) done(); }, 60000);
  }

  /* ---------- النسخة الاحتياطية: ملف واحد فيه كل شي ومعه الصور والتسجيلات ---------- */
  M.backup = {
    async save() {
      M.emit('settle'); await M.store.flush(); M.toast('نجمع كتبك…', 60000);
      const S = M.S, out = { app: 'mothakerati', v: 2, at: Date.now(), books: S.books, pages: S.pages, shelves: S.shelves, media: {} };
      for (const id of M.store.mediaIds()) { const r = await M.media.rec(id).catch(() => null); if (r) out.media[id] = { t: r.t, w: r.w, h: r.h, d: r.d, at: r.at, u: await M.media.toData(r.blob) }; }
      const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(out)], { type: 'application/json' })), download: `mothakerati-${M.ymd()}.json` }); document.body.append(a); a.click(); a.remove(); M.pref.set('backup', Date.now());
      M.toast(`انحفظت نسخة فيها ${M.n(Object.values(S.books).filter((b) => !b.trash).length, ['كتاب واحد', 'كتابين', 'كتب', 'كتاب'])}`);
    },
    load() {
      const f = $('#pick-json'); f.value = ''; f.onchange = async () => {
        const file = f.files[0]; if (!file) return;
        try {
          const d = JSON.parse(await file.text());
          if (Array.isArray(d.subjects)) { const n = await M.migrate(d); M.desk.draw(); return M.toast(`رجعت ${M.n(n, ['مادة وحدة', 'مادتين', 'مواد', 'مادة'])} من النسخة القديمة`); }
          if (d.app !== 'mothakerati' || !d.books) throw 0; let n = 0;
          for (const id in d.media || {}) if (!(await M.db.media.get(id))) { const m = d.media[id], blob = M.media.fromData(m.u); if (blob) await M.media.add(blob, { id, t: m.t, w: m.w, h: m.h, d: m.d, at: m.at }); }
          for (const id in d.books) { const b = d.books[id], old = M.S.books[id]; if (old && old.up >= b.up && !old.trash) continue; delete b.trash; if (b.shelf && d.shelves && d.shelves[b.shelf] && !M.S.shelves[b.shelf]) { M.S.shelves[b.shelf] = d.shelves[b.shelf]; M.store.shelf(d.shelves[b.shelf]); }
            for (const p of [...b.pages, ...(b.bin || []).flatMap((x) => x.pages)]) { const q = d.pages[p]; if (q && !(M.S.pages[p] && M.S.pages[p].up > q.up)) { q.html = M.clean(q.html || '', { own: true }); M.S.pages[p] = q; delete M.S.gone[p]; M.store.page(q); } } M.S.books[id] = b; delete M.S.gone[id]; M.store.book(b); n++; }
          M.store.meta(); M.store.repair(); M.desk.draw(); M.toast(n ? `رجع ${M.n(n, ['كتاب واحد', 'كتابين', 'كتب', 'كتاب'])}` : 'كل اللي بالنسخة موجود عندك');
        } catch { M.toast('هذا مو ملف نسخة احتياطية من مذكرتي', 5000); }
      }; f.click();
    },
  };
}

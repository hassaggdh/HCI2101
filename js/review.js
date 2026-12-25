/* =========================================================
   review.js — المراجعة بالشريط
   الكلمات اللي غطّيتها (span.hid) تختفي تحت الشريط. تتذكرها، تشيل الشريط،
   وتقول عرفتها أو لا. بالآخر تطلع نتيجتك، وتعيد اللي ما عرفتها بس.
   ========================================================= */
'use strict';
{
  const { $, $$, h } = M;
  let on = false, R = {}, bar = null, ask = null;
  const S = () => M.stage, count = (html) => (html.match(/class="[^"]*\bhid\b/g) || []).length;
  const total = () => M.store.pagesOf(S().book).reduce((n, p) => n + count(p.html), 0);
  const tally = () => { let good = 0, bad = 0; for (const p in R) for (const i in R[p]) R[p][i] === 'good' ? good++ : R[p][i] === 'bad' && bad++; return { good, bad }; };

  const V = (M.review = {
    get on() { return on; }, total,
    async start() {
      const s = S(); if (on || !s.book) return; M.emit('settle'); if (document.activeElement) document.activeElement.blur(); M.obj.pick(null);
      if (!total()) { M.tools.set('tape'); return M.toast('ما غطّيت كلمات للحين. مرّر الشريط على أي كلمة تبي تحفظها، وبعدها ارجع لهنا', 6000); }
      on = true; R = {}; s.el.classList.add('reviewing'); M.tools.set('type');
      bar = h('div.rv', { role: 'region', 'aria-label': 'المراجعة' }, h('b.rv-n'), h('div.rv-p', h('i.g'), h('i.b')), h('span.rv-h'), h('button.btn.q', { type: 'button', onclick: V.next }, 'اكشف اللي بعدها'), h('button.btn', { type: 'button', onclick: V.stop }, 'خلصت'));
      s.el.append(bar);
      const vis = s.shown().some((e) => $('.hid', e)); if (!vis) { const i = s.book.pages.findIndex((id) => count(M.S.pages[id].html)); if (i >= 0) await s.goPage(i); }
      dress(); draw();
    },
    stop() {
      if (!on) return; const { good, bad } = tally(), n = total(); on = false; S().el.classList.remove('reviewing'); closeAsk(); if (bar) bar.remove(); bar = null; undress();
      if (good + bad) { M.pref.set('rev.' + S().book.id, { ok: good, n: good + bad, t: Date.now() }); M.toast(`عرفت ${M.ar(good)} من ${M.ar(good + bad)}${good + bad < n ? `، وباقي ${M.ar(n - good - bad)} ما كشفتها` : ''}`, 5000); }
    },
    /* مسطرة المسافة: تكشف اللي بعدها، وإذا خلصت الصفحة تقلب */
    async next() {
      if (!on) return; if (ask) return; const s = S(), w = s.shown().filter((e) => !s.single || +e.dataset.i % 2 === s.side).flatMap((e) => $$('.hid:not(.open)', e))[0];
      if (w) return open(w);
      const left = s.book.pages.findIndex((id, i) => (S().single ? i > s.at(s.spread, s.side) : i > s.at(s.spread, 1)) && pend(id)); const any = left >= 0 ? left : s.book.pages.findIndex((id) => pend(id));
      if (any >= 0) { await s.goPage(any); dress(); } else finish();
    },
    key(e) { if (!on) return false; if (e.key === ' ' || e.key === 'Enter') { if (e.target.closest('button')) return false; e.preventDefault(); V.next(); return true; } if (ask && (e.key === '1' || e.key === '١')) { judge('good'); return true; } if (ask && (e.key === '2' || e.key === '٢')) { judge('bad'); return true; } if (e.key === 'Escape') { V.stop(); return true; } return false; },
    setup() {
      const root = S().bk;
      root.addEventListener('pointerdown', (e) => { if (!on) return; const w = e.target.closest('.hid'); if (w && !w.classList.contains('open')) { e.preventDefault(); e.stopPropagation(); open(w); } else if (w) { e.preventDefault(); askFor(w); } }, true);
      M.on('spread', () => { if (on) { closeAsk(); setTimeout(dress, 0); } });
      M.on('book-closing', V.stop);
    },
  });
  const pend = (id) => { const n = count(M.S.pages[id].html), r = R[id] || {}; return n > Object.keys(r).length; };
  const idx = (w) => { const pg = w.closest('.pg'); return [pg.dataset.pid, $$('.hid', pg).indexOf(w)]; };
  function dress() { for (const e of S().shown()) { const ed = $('.ed', e); if (ed) ed.contentEditable = 'false'; const r = R[e.dataset.pid] || {}; $$('.hid', e).forEach((w, i) => { w.classList.toggle('open', i in r); w.classList.toggle('good', r[i] === 'good'); w.classList.toggle('bad', r[i] === 'bad'); }); } }
  function undress() { for (const e of S().shown()) { const ed = $('.ed', e); if (ed) ed.contentEditable = 'true'; $$('.hid', e).forEach((w) => w.classList.remove('open', 'good', 'bad')); if (!M.S.pages[e.dataset.pid]) continue; } S().refresh(); }

  /* الشريط يتقشّر ويطير */
  function peel(w) {
    if (M.still()) return;
    for (const r of w.getClientRects()) { const t = h('i.peel', { style: { left: r.left - 3 + 'px', top: r.top + 'px', width: r.width + 6 + 'px', height: r.height + 'px' } }); document.body.append(t); t.animate([{ transform: 'none', opacity: 1 }, { transform: 'translate(-12px,-14px) rotate(-7deg) scaleX(.96)', opacity: 1, offset: 0.4 }, { transform: 'translate(-54px,56px) rotate(-32deg) scaleX(.8)', opacity: 0 }], { duration: 520, easing: 'cubic-bezier(.4,0,.7,1)' }).onfinish = () => t.remove(); }
  }
  function open(w) { closeAsk(); peel(w); w.classList.add('open'); const [p, i] = idx(w); (R[p] ||= {})[i] = 'open'; draw(); askFor(w); }
  function askFor(w) {
    closeAsk(); const r = w.getBoundingClientRect();
    ask = h('div.ask', { role: 'group', 'aria-label': 'عرفتها؟' }, h('button.y', { type: 'button', onclick: () => judge('good') }, h('i', { html: M.ic('ok', 18) }), 'عرفتها'), h('button.n', { type: 'button', onclick: () => judge('bad') }, h('i', { html: M.ic('x', 18) }), 'لا')); ask.w = w;
    document.body.append(ask); const b = ask.getBoundingClientRect(); ask.style.left = M.clamp(r.left + r.width / 2 - b.width / 2, 8, innerWidth - b.width - 8) + 'px'; ask.style.top = (r.top - b.height - 10 > 60 ? r.top - b.height - 10 : r.bottom + 10) + 'px';
  }
  const closeAsk = () => { if (ask) ask.remove(); ask = null; };
  function judge(v) { if (!ask) return; const w = ask.w, [p, i] = idx(w); R[p][i] = v; w.classList.toggle('good', v === 'good'); w.classList.toggle('bad', v === 'bad'); closeAsk(); draw(); if (!S().book.pages.some(pend) && !Object.values(R).some((r) => Object.values(r).includes('open'))) setTimeout(finish, 350); }
  function draw() { if (!bar) return; const n = total(), { good, bad } = tally(); $('.rv-n', bar).textContent = `${M.ar(good + bad)} من ${M.ar(n)}`; $('.g', bar).style.width = (good / n) * 100 + '%'; $('.b', bar).style.width = (bad / n) * 100 + '%'; $('.rv-h', bar).textContent = good + bad ? '' : 'تذكّر الكلمة، بعدها اضغط على الشريط'; }
  function finish() {
    const { good, bad } = tally(); if (!on) return;
    if (!bad) { V.stop(); return; }
    M.dialog({ title: `عرفت ${M.ar(good)} من ${M.ar(good + bad)}`, text: `باقي لك ${M.n(bad, ['كلمة وحدة', 'كلمتين', 'كلمات', 'كلمة'])} ما ثبتت.`, ok: 'أعد اللي ما عرفتها', no: 'خلصت' }).then(async (yes) => { if (!yes) return V.stop(); for (const p in R) for (const i in R[p]) if (R[p][i] !== 'good') delete R[p][i]; const f = S().book.pages.findIndex(pend); draw(); if (f >= 0) await S().goPage(f); dress(); });
  }
}

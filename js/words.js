/* =========================================================
   words.js — كلماتي: قاموس لكل درس، ينحفظ معه وتراجعه ببطاقات
   الكلمة: { id, a الكلمة, b معناها, x الجملة اللي جات فيها, k صندوقها 0-4, d موعدها الجاي, at }
   كل ما عرفتها تبعد عنك: يوم، ٣، أسبوع، أسبوعين. وإذا نسيتها ترجع لليوم.
   ========================================================= */
'use strict';
{
  const { $, $$, h } = M, T = M.store, DAY = 864e5, GAP = [0, 1, 3, 7, 16];
  /* وين أنت الحين: الكتاب والدرس، سواء بالكتابة أو بالدفتر */
  M.cur = () => { const S = M.stage; if (S.book) { const l = S.active >= 0 ? T.lessonAt(S.book, S.active) : S.book.lessons[0]; return l ? { b: S.book, l } : null; } const l = M.ws.lesson; return l ? { b: M.ws.book, l } : null; };
  const all = (b) => b.lessons.flatMap((l) => (l.w || []).map((w) => ({ w, l, b }))), key = (s) => M.norm(s).trim();

  const W = (M.words = {
    all, due: (L) => L.filter(({ w }) => (w.d || 0) <= Date.now()),
    has: (q) => { const c = M.cur(), k = key(q); return !!c && all(c.b).some(({ w }) => key(w.a) === k); },
    find: (q) => { const c = M.cur(), k = key(q); return c ? (all(c.b).find(({ w }) => key(w.a) === k) || {}).w : null; },
    add(a, b, x) {
      const c = M.cur(); a = a.trim().replace(/^[\s"'«(]+|[\s"'»).,:;،؛!?؟]+$/g, ''); if (!c || !a) return; if (W.has(a)) return M.toast('موجودة بكلماتي');
      (c.l.w ||= []).push({ id: M.uid(), a, b: (b || '').trim(), x: x ?? sentence(), k: 0, d: 0, at: Date.now() }); T.setLesson(c.b, c.l, {}); M.emit('words'); M.toast(`انضافت «${a}» لكلماتي`, 2200);
    },
    del({ b, l, w }) { l.w = l.w.filter((x) => x !== w); M.S.gone[w.id] = Date.now(); T.meta(); T.setLesson(b, l, {}); M.emit('words'); M.toast(`انشالت «${w.a}»`, 5000, { label: 'تراجع', fn: () => { delete M.S.gone[w.id]; T.meta(); l.w.push(w); T.setLesson(b, l, {}); M.emit('words'); } }); },
    /* الكلمة المحددة: نترجمها ونضيفها بضغطة */
    async fromSel() { const q = getSelection().toString().trim(); if (!q) return M.toast('حدّد كلمة أول'); if (q.length > 80) return M.toast('حدّد كلمة أو جملة قصيرة'); const x = sentence(); let t = ''; try { t = (await M.tr.one(q)).t; } catch { M.toast('ما قدرنا نترجمها الحين. اكتب معناها بنفسك من لوحة كلماتي', 4500); } W.add(q, t, x); },

    /* خط منقّط تحت كلماتي بالنص. ما يلمس الكلام نفسه */
    paint() {
      if (!window.CSS || !CSS.highlights) return; CSS.highlights.delete('mz-word'); W.marks = []; const c = M.cur(); if (!c || (!M.stage.book && !M.ws.ed)) return; const L = all(c.b).map(({ w }) => w); if (!L.length) return;
      const by = new Map(L.map((w) => [w.a.toLowerCase(), w])), re = new RegExp('(?<![\\p{L}\\p{N}])(' + [...by.keys()].sort((a, b) => b.length - a.length).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')(?![\\p{L}\\p{N}])', 'giu'), hl = new Highlight();
      for (const root of M.stage.book ? M.stage.shown().map((e) => $('.ed', e)).filter(Boolean) : [M.ws.ed]) { const t = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n; while ((n = t.nextNode())) { if (n.parentElement.closest('.hid,.tr,pre')) continue; for (const m of n.data.matchAll(re)) { const r = new StaticRange({ startContainer: n, startOffset: m.index, endContainer: n, endOffset: m.index + m[0].length }); hl.add(r); W.marks.push([r, by.get(m[0].toLowerCase())]); } } }
      CSS.highlights.set('mz-word', hl);
    },
    marks: [],
    /* ضغطة على كلمة من كلماتي: يطلع معناها */
    tap(e) {
      if (!W.marks.length || !getSelection().isCollapsed) return false;
      for (const [s, w] of W.marks) { if (!s.startContainer.isConnected || s.endOffset > s.startContainer.data.length) continue; const r = document.createRange(); r.setStart(s.startContainer, s.startOffset); r.setEnd(s.endContainer, s.endOffset); for (const q of r.getClientRects()) if (e.clientX >= q.left - 2 && e.clientX <= q.right + 2 && e.clientY >= q.top && e.clientY <= q.bottom) { M.tr.card(w.a, q, w.b || 'ما كتبت معناها'); return true; } }
      return false;
    },
    setup() {
      const later = M.debounce(W.paint, 220); for (const n of ['lesson', 'doc', 'words', 'spread', 'ws-ready', 'book-ready', 'hist-applied']) M.on(n, later);
      M.stage.bk.addEventListener('click', (e) => { if (e.target.closest('.ed') && !M.review.on) W.tap(e); }); M.ws.doc.addEventListener('click', (e) => { if (e.target.closest('.ed')) W.tap(e); });
    },
  });
  function sentence() { const s = getSelection(), n = s.rangeCount && s.anchorNode, l = n && (n.nodeType === 1 ? n : n.parentElement).closest('p,li,h1,h2,blockquote,td,th'); if (!l || !l.closest('.ed')) return ''; const t = M.plain(l); if (t.length < 130) return t; const i = t.indexOf(s.toString().trim()), a = Math.max(0, i - 50); return (a ? '…' : '') + t.slice(a, a + 120) + '…'; }

  /* ---------- البطاقات: كلماتي، ومعها اللي غطّيته بالشريط ---------- */
  const line = (c) => { $$('br', c).forEach((x) => x.replaceWith(' ')); return c.textContent.replace(/[ \n]+/g, ' ').trim(); };
  function deck(b, lid) {
    const L = b.lessons.filter((l) => !lid || l.id === lid), out = [];
    for (const l of L) {
      for (const w of l.w || []) if (w.b) out.push({ w, l, b, front: w.a, back: w.b, x: w.x });
      const d = h('div'); d.innerHTML = T.read(b, l.id);
      for (const s of $$('.hid', d)) { const a = s.textContent.trim(), p = s.closest('p,li,td,th,h1,h2,blockquote'); if (!a || !p) continue; const c = p.cloneNode(true), i = $$('.hid', p).indexOf(s); $$('.hid', c)[i].replaceWith('\u2003……\u2003'); $$('.tr', c).forEach((x) => x.remove()); out.push({ gap: true, front: line(c).slice(0, 220), back: a }); }
    }
    return out;
  }
  M.cards = {
    count: (b, lid) => deck(b, lid).length,
    open(b, lid) {
      M.emit('settle'); const L = deck(b, lid); if (!L.length) return M.toast('ما فيه بطاقات. أضف كلمات من الترجمة، أو غطِّ كلمات بالشريط', 5000);
      const due = L.filter((c) => c.gap || (c.w.d || 0) <= Date.now()); play(due.length ? due : L, b, !due.length);
    },
  };
  function play(L, b, early) {
    L = L.map((x) => [Math.random(), x]).sort((a, c) => a[0] - c[0]).map((x) => x[1]); let i = 0, good = 0, bad = [], flip = false, lock = false;
    const n = h('b.cd-n'), bar = h('i'), card = h('div.cd'), foot = h('div.cd-f'), d = M.sheet(h('div.cds', h('div.cd-h', n, h('div.cd-p', bar), h('button.icb', { type: 'button', 'aria-label': 'إغلاق', html: M.ic('x', 20), onclick: () => d.close() })), h('div.cd-w', card), foot), { cls: 'cards', label: 'بطاقات المراجعة', onclose: () => { removeEventListener('keydown', key, true); M.emit('words'); } });
    const show = () => {
      const c = L[i]; flip = false; lock = false; card.style.translate = card.style.rotate = ''; delete foot.dataset.go; n.textContent = `${M.ar(i + 1)} من ${M.ar(L.length)}`; bar.style.width = (i / L.length) * 100 + '%'; card.className = 'cd';
      const say = (t) => h('button.icb.cd-s', { type: 'button', 'aria-label': 'انطقها', html: M.ic('speak', 22), onclick: (e) => { e.stopPropagation(); M.say(t); } });
      card.replaceChildren(h('div.cd-a', h('small', c.gap ? 'وش الكلمة الناقصة؟' : 'وش معناها؟'), h('p' + (c.front.length > 40 ? '.lg' : ''), { dir: 'auto' }, c.front), c.gap ? null : say(c.front)), h('div.cd-b', h('small', c.gap ? 'الكلمة' : 'معناها'), h('p', { dir: 'auto' }, c.back), c.x && !c.gap ? h('em', { dir: 'auto' }, c.x) : null, say(c.back)));
      foot.replaceChildren(h('button.btn.p.big', { type: 'button', onclick: turn }, 'اقلب البطاقة'));
      if (!M.still()) card.animate([{ transform: 'translate(-60px,18px) rotate(-5deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 230, easing: 'cubic-bezier(.22,.8,.24,1)' });
    };
    const turn = () => { flip = !flip; card.classList.toggle('on', flip); /* «عرفتها» يمين، نفس جهة السحب ونفس سهم الكيبورد */ foot.replaceChildren(h('button.btn.yes', { type: 'button', onclick: () => judge(true) }, h('i', { html: M.ic('ok', 20) }), 'عرفتها'), h('button.btn.no', { type: 'button', onclick: () => judge(false) }, h('i', { html: M.ic('x', 20) }), 'ما عرفتها')); };
    const judge = async (ok) => {
      if (lock) return; lock = true; card.focus(); const c = L[i]; ok ? good++ : bad.push(c); if (c.w) { const w = (c.l.w || []).find((x) => x.id === c.w.id); if (w) { w.u = Date.now(); w.k = ok ? Math.min(4, (w.k || 0) + 1) : 0; w.d = Date.now() + GAP[w.k] * DAY - (w.k ? 36e5 * 6 : 0); T.setLesson(b, c.l, {}); } }
      if (!M.still()) await card.animate([{ opacity: 1 }, { translate: (ok ? 130 : -130) + 'px 20px', rotate: (ok ? 9 : -9) + 'deg', opacity: 0 }], { duration: 210, easing: 'ease-in', fill: 'forwards' }).finished; card.getAnimations().forEach((a) => a.cancel());
      if (++i < L.length) show(); else end();
    };
    const end = () => {
      n.textContent = 'خلصت'; bar.style.width = '100%'; card.className = 'cd done'; card.replaceChildren(h('div.cd-a', h('b', `${M.ar(good)} من ${M.ar(L.length)}`), h('p.lg', bad.length ? `باقي لك ${M.n(bad.length, ['بطاقة وحدة', 'بطاقتين', 'بطاقات', 'بطاقة'])} ما ثبتت.` : early ? 'كلها ثابتة، وموعدها الجاي ما جا للحين.' : 'عرفتها كلها. نرجعها لك بعد كم يوم.')));
      foot.replaceChildren(...[bad.length ? h('button.btn.p.big', { type: 'button', onclick: () => { L = bad; bad = []; i = good = 0; show(); } }, 'أعد اللي ما عرفتها') : null, h('button.btn' + (bad.length ? '.q' : '.p.big'), { type: 'button', onclick: () => d.close() }, 'تم')].filter(Boolean));
    };
    const key = (e) => { if (!d.open || card.classList.contains('done')) return; if (e.key === ' ' || e.key === 'Enter') { if (e.target.closest && e.target.closest('.icb')) return; e.preventDefault(); e.stopPropagation(); if (!flip) turn(); else if (e.key === 'Enter') judge(true); else turn(); } else if (flip && (e.key === '1' || e.key === '١' || e.key === 'ArrowRight')) { e.preventDefault(); judge(true); } else if (flip && (e.key === '2' || e.key === '٢' || e.key === 'ArrowLeft')) { e.preventDefault(); judge(false); } };
    /* الجوال: اقلبها، وبعدها ادفها يمين لو عرفتها، ويسار لو لا */
    let g = null, moved = 0; const back = () => { card.style.transition = ''; card.style.translate = card.style.rotate = ''; delete foot.dataset.go; };
    card.addEventListener('pointerdown', (e) => { g = e.pointerType === 'touch' && flip && !lock && !card.classList.contains('done') ? { id: e.pointerId, x: e.clientX, y: e.clientY, d: 0 } : null; });
    card.addEventListener('pointermove', (e) => {
      if (!g || e.pointerId !== g.id) return; const dx = e.clientX - g.x; if (!g.on) { if (Math.abs(dx) < 10) return; if (Math.abs(e.clientY - g.y) > Math.abs(dx)) { g = null; return; } g.on = true; try { card.setPointerCapture(e.pointerId); } catch { /* */ } card.style.transition = 'none'; }
      g.d = dx; card.style.translate = dx + 'px 0'; card.style.rotate = (dx / 22).toFixed(1) + 'deg'; if (Math.abs(dx) > 80) foot.dataset.go = dx > 0 ? 'yes' : 'no'; else delete foot.dataset.go;
    });
    const drop = (e) => { if (!g || e.pointerId !== g.id) return; const { on, d } = g; g = null; if (!on) return; moved = performance.now(); if (e.type === 'pointerup' && Math.abs(d) > 80) return void judge(d > 0); back(); }; card.addEventListener('pointerup', drop); card.addEventListener('pointercancel', drop);
    addEventListener('keydown', key, true); card.addEventListener('click', () => { if (performance.now() - moved < 350) return; if (!card.classList.contains('done')) turn(); }); card.tabIndex = -1; show(); card.focus();
  }
}

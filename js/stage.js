/* =========================================================
   stage.js — الدفتر المفتوح: فتح الغلاف، الصفحتين، الفواصل، التنقل
   ترتيب الصفحات عربي: اليمين تنقرا أول، والتالي يقلب الورقة اليسار لليمين.
   spread 0 = البطانة (يمين) والفهرس (يسار) · spread 1 = صفحة 1 و2 …
   ========================================================= */
'use strict';
{
  const { $, $$, h, G, clamp } = M;
  let el, view, pad, bk, slotR, slotL, tabsL, tabsR;
  const cache = new Map();                                // رقم الصفحة -> عنصرها الجاهز

  const spreadOf = (i) => (i < 0 ? 0 : Math.floor(i / 2) + 1);
  const at = (s, side) => 2 * (s - 1) + (side ? 1 : 0);   // side: 0 يمين، 1 يسار

  const St = (M.stage = {
    book: null, spread: 0, side: 0, active: 0, state: 'shut', s: 1, zoom: 1, single: false, pan: 0,
    spreadOf, at,
    get el() { return el; }, get bk() { return bk; }, get view() { return view; },
    slot: (side) => (side ? slotL : slotR),
    shown: () => [slotR.firstElementChild, slotL.firstElementChild].filter(Boolean),
    total: () => { const n = St.book ? St.book.pages.length : 0; return Math.ceil(Math.max(60, n + 20) / 2) * 2; },
    max: () => St.total() / 2,

    init() {
      el = $('#stage');
      bk = h('div.bk',
        h('div.board.l'), h('div.board.r'),
        (tabsL = h('div.tabs.l')), (tabsR = h('div.tabs.r')),
        h('button.rib-tail', { type: 'button', title: 'آخر صفحة كتبتها', 'aria-label': 'روح لآخر صفحة كتبتها', onclick: () => St.goPage(Math.max(0, M.store.written(St.book) - 1)) }),
        h('div.blk.l'), h('div.blk.r'),
        (slotR = h('div.slot.r')), (slotL = h('div.slot.l')),
        h('div.gut'), h('i.rib-in'),
        h('div.grab.l', { data: { d: 1 } }), h('div.grab.r', { data: { d: -1 } }), h('div.corner.l', { data: { d: 1 } }), h('div.corner.r', { data: { d: -1 } }));
      pad = h('div.st-pad', bk); view = h('div.st-view', { id: 'view' }, pad);
      el.prepend(view);
      /* لوحة المفاتيح ما تصغّر الدفتر، بس ترفعه (editor.js) */
      addEventListener('resize', () => { if (St.state === 'open' && !M.screen.kb) St.fit(); });
      const click = (e) => { const t = e.target.closest('[data-go]'); if (t) St.goPage(+t.dataset.go); };
      bk.addEventListener('click', click);
      for (const s of [slotR, slotL]) s.addEventListener('pointerdown', () => { const p = s.firstElementChild; if (p && p.dataset.i != null) St.focusPage(+p.dataset.i); }, true);
    },

    focusPage(i) { if (St.active !== i) { St.active = i; M.emit('active', i); } },
    activePage() { return St.book && St.active >= 0 ? M.S.pages[St.book.pages[St.active]] || null : null; },
    elOf: (i) => (cache.has(i) ? cache.get(i) : null),
    elOfPid: (pid) => [...cache.values()].find((e) => e.dataset.pid === pid) || null,

    /* ---------- المقاس ---------- */
    fit() {
      if (!St.book) return;
      const vw = innerWidth, vh = innerHeight;
      St.single = vw < 760 || vw / vh < 0.98;
      el.classList.toggle('single', St.single); el.classList.toggle('side', !St.single && vw >= 1180);
      /* المقاس يتحسب من مساحة الدفتر العادية، والتكبير يضرب فيه */
      const keep = [view.scrollLeft, view.scrollTop]; el.classList.remove('zoomed');
      const r = view.getBoundingClientRect(), base = Math.min(r.width / (St.single ? 529 : 1058 + 60), r.height / 778, 1.35);
      el.classList.toggle('zoomed', St.zoom > 1);
      /* السطر لازم يطلع عدد صحيح من البكسلات، وإلا تطلع خطوط الصفحة متفاوتة */
      const dp = devicePixelRatio || 1, n = Math.floor(32 * (St.zoom > 1 ? Math.min(base * St.zoom, 2) : base) * dp), s = n / (32 * dp), was = St.s;
      el.style.setProperty('--px', (1 / (s * dp)).toFixed(4) + 'px');
      St.s = s; el.style.setProperty('--s', s.toFixed(4));
      St.lay(); if (St.zoom > 1) view.scrollTo(...keep);
      if (Math.abs(was - s) > 0.002) for (const p of St.shown()) M.ink.fit(p);
    },
    lay() {
      const s = St.s, r = { w: view.clientWidth, h: view.clientHeight };
      if (St.zoom > 1) {
        /* هوامش تخلي كل طرف من الدفتر يطلع من تحت الأدوات */
        const wide = el.classList.contains('side'), L = wide ? 232 : 16, R = wide ? 176 : 16, T = 22, B = wide ? 84 : 156;
        pad.style.width = Math.max(1058 * s + L + R, r.w) + 'px'; pad.style.height = Math.max(754 * s + T + B, r.h) + 'px';
        St.x = Math.max(L, (r.w - 1058 * s) / 2); St.y = T;
      } else {
        pad.style.width = pad.style.height = '';
        St.y = (r.h - 772 * s) / 2;
        St.x = St.single ? r.w / 2 - M.lerp(789, 269, St.pan) * s : r.w / 2 - 529 * s;
      }
      St.move(St.x, St.y, s);
    },
    move(x, y, s, rot = 0) { bk.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) scale(${s.toFixed(5)})${rot ? ` rotate(${rot}deg)` : ''}`; },
    async panTo(side, ms = 380) {
      St.side = side; const a = St.pan; St.focusPage(at(St.spread, side)); St.nav();
      if (St.zoom > 1) { St.pan = side; return St.aim(!M.still()); }
      if (!St.single || a === side) { St.pan = side; return; }
      const run = (St.panRun = (St.panRun || 0) + 1);
      await M.tween(ms, (k) => { if (run === St.panRun) { St.pan = M.lerp(a, side, k); St.lay(); } }, M.ease);
    },
    /* at: قرصة بالأصابع. النقطة b من الدفتر تبقى تحت الإصبعين c */
    setZoom(z, at) {
      z = clamp(z, 1, 2.6); if (Math.abs(z - 1) < 0.08) z = 1;
      St.zoom = z; St.fit();
      if (z > 1 && at) { const r = view.getBoundingClientRect(); view.scrollTo(St.x + at.b[0] * St.s - (at.c.x - r.left), St.y + at.b[1] * St.s - (at.c.y - r.top)); if (St.single) { const i = St.at(St.spread, at.b[0] < 529 ? 1 : 0); St.side = i % 2 ? 1 : 0; St.focusPage(i); St.nav(); } }
      else if (z > 1) St.aim(); else { view.scrollLeft = view.scrollTop = 0; if (St.single) { St.pan = St.side; St.lay(); } }
      M.emit('zoom', z);
    },
    /* وهو مكبّر: نجيب الصفحة اللي أنت عليها، ومن الجهة اللي تبدأ منها سطورها */
    aim(soft) {
      if (St.zoom <= 1) return;
      const v = view.getBoundingClientRect(), slot = slotFor(St.active), q = slot.getBoundingClientRect(), B = $$('.ed>*', slot), en = B.filter((n) => n.dir === 'ltr').length > B.length / 2;
      const dx = q.width < v.width - 30 ? q.left + q.width / 2 - v.left - v.width / 2 : en ? q.left - v.left - 12 : q.right - v.right + 12;
      view.scrollBy({ left: dx, top: q.top - v.top - 14, behavior: soft ? 'smooth' : 'auto' });
    },

    /* ---------- وضع الصفحات في أماكنها ---------- */
    pageEl(i) {
      if (cache.has(i)) return cache.get(i);
      const b = St.book;
      const e = i === -2 ? M.endpaper(b, St.onLook) : i === -1 ? M.page.index(b) : M.page.build(b, i);
      cache.set(i, e); if (i >= 0) M.ink.fit(e); return e;
    },
    /* صفحتين جاهزتين لقلبة، بدون ما نحطها بمكانها */
    pair(s) { if (s === 0) { cache.delete(-1); cache.delete(-2); } return [St.pageEl(at(s, 0)), St.pageEl(at(s, 1))]; },
    place(s) {
      St.spread = clamp(s, 0, St.max());
      if (St.spread === 0) { cache.delete(-1); cache.delete(-2); }
      for (const [side, slot] of [[0, slotR], [1, slotL]]) {
        const p = St.pageEl(at(St.spread, side));
        if (slot.firstElementChild !== p) slot.replaceChildren(p);
        M.ink.fit(p);
      }
      if (![at(St.spread, 0), at(St.spread, 1)].includes(St.active)) St.focusPage(at(St.spread, St.single ? St.side : 0));
      for (const k of [...cache.keys()]) if (Math.abs(spreadOf(k) - St.spread) > 1) cache.delete(k);
      St.dress();
      /* نجهّز الورقة اللي قبل واللي بعد عشان القلبة تطلع فورية وصورها محمّلة */
      clearTimeout(St.pre); St.pre = setTimeout(() => { if (St.book && St.state !== 'shut') for (const n of [St.spread + 1, St.spread - 1]) if (n > 0 && n <= St.max()) St.pair(n); }, 260);
    },
    /* كل شي حول الورق يتبع مكانك بالدفتر */
    dress() {
      const b = St.book, k = St.spread / St.max();
      bk.dataset.skin = b.skin; bk.dataset.tone = b.tone; bk.style.setProperty('--cover', b.color);
      bk.style.setProperty('--el', (2 + 6 * (1 - k)).toFixed(1) + 'px'); bk.style.setProperty('--er', (1.5 + 6 * k).toFixed(1) + 'px');
      const last = M.store.written(b);
      bk.classList.toggle('marked', St.spread > 0 && St.spread === spreadOf(Math.max(0, last - 1)));
      /* فاصل لكل درس بلونه ورقمه، ومعها الفواصل اللي أضفتها بنفسك */
      const L = [], R = [], put = (i, c, n, t) => (spreadOf(i) > St.spread || (spreadOf(i) === St.spread && i % 2) ? L : R).push(h('button.tab', { type: 'button', data: { go: i }, style: { '--c': c }, 'aria-label': `${t}، صفحة ${i + 1}` }, h('b', n), h('span', t)));
      const first = new Map(b.lessons.map((l, n) => [M.store.firstOf(b, l.id), [l, n]]));
      M.store.pagesOf(b).forEach((p, i) => { const f = first.get(i); if (f && b.lessons.length > 1) put(i, M.store.tint(f[1]), M.ar(f[1] + 1), f[0].t || 'درس ' + M.ar(f[1] + 1)); if (p.mark) put(i, p.mark.c, '•', p.mark.t || 'صفحة ' + M.ar(i + 1)); });
      tabsL.replaceChildren(...L.slice(0, 11)); tabsR.replaceChildren(...R.slice(-11));
      St.nav();
    },
    nav() {
      const t = $('#pg-now'); if (!t || !St.book) return;
      const a = at(St.spread, 0) + 1;
      t.textContent = St.spread === 0 ? (St.single && St.side === 0 ? 'شكل الدفتر' : 'الفهرس') : St.single ? `صفحة ${M.ar(at(St.spread, St.side) + 1)}` : `${M.ar(a)} – ${M.ar(a + 1)}`;
      $('#pg-of').textContent = `من ${M.ar(Math.max(M.store.written(St.book), 1))}`;
      if (St.state === 'open') { M.pref.set('last.' + St.book.id, { s: St.spread, side: St.side, t: Date.now() }); M.route.set(2, St.book, St.single ? at(St.spread, St.side) : a - 1); }
      M.emit('spread');
    },
    /* إعادة بناء صفحات تغيّرت من برا المحرر */
    refresh(pids) {
      if (!St.book) return; M.editor.drop();
      for (const [i, e] of [...cache]) { const id = St.book.pages[i]; if (!pids || pids.includes(e.dataset.pid) || pids.includes(id) || (i >= 0 && (e.dataset.pid || '') !== (id || ''))) cache.delete(i); }
      cache.delete(-1);
      St.place(St.spread);
    },
    onLook(k) {
      const b = St.book; M.store.book(b); St.dress();
      if (k !== 'title') for (const i of [...cache.keys()]) if (i !== -2) cache.delete(i);
      if (k !== 'title' && k !== 'color' && k !== 'skin' && St.state === 'open') { const p = St.pageEl(at(St.spread, 1)); slotL.replaceChildren(p); M.ink.fit(p); }
      M.emit('book-look', b);
    },

    /* ---------- التنقل ---------- */
    async step(d) {
      if (St.state !== 'open') return;
      if (St.single) {
        if (d > 0) { if (St.side === 0) return St.panTo(1); if (St.spread < St.max()) { M.flip.go(1); return St.panTo(0, 560); } }
        else { if (St.side === 1) return St.panTo(0); if (St.spread > 0) { M.flip.go(-1); return St.panTo(1, 560); } return; }
        return;
      }
      if (d > 0 ? St.spread < St.max() : St.spread > 0) { const f = M.flip.go(d > 0 ? 1 : -1); if (St.zoom > 1) St.aim(!M.still()); return f; }
    },
    async goPage(i) {
      if (St.state !== 'open') return;
      i = clamp(i, -2, St.total() - 1);
      const s = spreadOf(i), side = Math.abs(i) % 2 ? 1 : 0;
      St.side = side;
      const p = s !== St.spread ? M.flip.go(s > St.spread ? 1 : -1, s) : null;
      St.focusPage(i);
      await Promise.all([p, St.panTo(side, s === St.spread ? 380 : 560)]);
    },

    /* ---------- فتح وإغلاق ---------- */
    async open(b, o = {}) {
      if (St.state !== 'shut') return;
      St.state = 'moving'; St.book = b; cache.clear(); if (M.hist.of !== b.id) M.hist.clear(b.id);
      const last = M.pref.get('last.' + b.id, null);
      const i = o.page != null ? o.page : last ? at(last.s, last.side || 0) : M.store.written(b) ? -1 : 0;
      St.spread = clamp(spreadOf(i), 0, St.max()); St.side = Math.abs(i) % 2 ? 1 : 0; St.pan = St.side; St.active = i; St.zoom = 1;
      document.body.classList.add('in-book'); el.hidden = false; el.classList.add('opening');
      St.fit(); St.place(St.spread);
      M.emit('book-open', b);
      M.route.go(2, b, i);
      await swing(1, o.from);
      St.state = 'open'; el.classList.remove('opening'); M.screen.lock(true);
      St.fit(); St.nav();
      M.emit('book-ready', b);
    },
    async close(o = {}) {
      if (St.state !== 'open') return;
      M.emit('settle'); if (document.activeElement && el.contains(document.activeElement)) document.activeElement.blur();
      if (M.flip.busy) await M.flip.idle();
      St.state = 'moving'; if (St.zoom > 1) St.setZoom(1);
      el.classList.add('closing');
      M.emit('book-closing', St.book);
      const b = St.book; if (o.to !== 'ws') M.screen.lock(false);
      /* للدروس: يطيح مكان الورقة. للمكتب: يرجع مكانه */
      const r = view.getBoundingClientRect(), k = (r.height / 754) * 0.9, to = o.to === 'ws' ? { x: r.left + r.width / 2 - 264 * k, y: r.top + 24, w: 529 * k, r: 0 } : M.desk.rectOf(b.id);
      await swing(0, to);
      St.state = 'shut'; el.hidden = true; el.classList.remove('closing'); document.body.classList.remove('in-book');
      St.book = null; cache.clear(); slotL.replaceChildren(); slotR.replaceChildren();
      M.emit('book-closed', b);
    },
  });

  const slotFor = (i) => (i % 2 ? slotL : slotR);

  /* حركة الفتح: يطير من مكانه بالمكتب، ينفك الرباط، ينفتح الغلاف. والإغلاق عكسها */
  async function swing(open, rect) {
    const b = St.book, s = St.s, vr = view.getBoundingClientRect();
    const xo = St.x, y = St.y, xc = vr.width / 2 - 264.5 * s;
    const f0 = rect ? { x: rect.x - vr.left, y: rect.y - vr.top, s: rect.w / 529, r: rect.r || 0 } : { x: xc, y: y + 60, s: s * 0.94, r: 0 };
    const cover = M.cover(b, { flat: true }); $('.cv-rib', cover).remove();
    const band = $('.cv-band', cover), sf = h('i.sd'), sb = h('i.sd');
    const leaf = h('div.leaf', h('div.leaf-f', cover, sf), h('div.leaf-b', h('div.board.r'), M.flip.clone(slotR.firstElementChild), sb));
    const base = M.cover(b); base.style.zIndex = '-1'; $('.cv-label', base).remove(); $('.cv-band', base).remove();
    const sh = h('div.fold-sh');
    bk.append(sh, leaf); bk.prepend(base); bk.classList.add('shut');
    $('.board.l', bk).style.visibility = 'hidden';
    const T = open ? { fly: 600, band: [440, 230], turn: [610, 800] } : { turn: [0, 640], band: [560, 190], fly: 560, fly0: 690 };
    const total = open ? 1410 : 1250;
    const pose = (f, fly, bd) => {
      const e = M.ease(fly), arc = Math.sin(Math.PI * e) * -26, x1 = M.lerp(xc, xo, M.ease(f));
      St.move(M.lerp(f0.x, x1, e), M.lerp(f0.y, y, e) + arc, M.lerp(f0.s, s, e), f0.r * (1 - e));
      const a = 180 * M.ease(f);
      leaf.style.transform = `perspective(2400px) rotateY(${a.toFixed(2)}deg)`; leaf.classList.toggle('back', a > 90);
      sf.style.opacity = (Math.sin(Math.PI * clamp(a / 180)) * 0.5).toFixed(3); sb.style.opacity = (0.55 * (1 - clamp((a - 90) / 90))).toFixed(3);
      sh.style.opacity = (a < 2 ? 0 : 0.95 * (1 - a / 180)).toFixed(3);
      band.style.transform = `translateX(${-92 * bd}px) scaleX(${1 - 0.5 * bd}) skewY(${-7 * bd}deg)`; band.style.opacity = clamp(1.5 * (1 - bd));
      base.style.opacity = clamp(1 - (a - 30) / 90); $('.board.l', bk).style.visibility = a > 40 ? '' : 'hidden';
    };
    if (open) { pose(0, 0, 0); await M.tween(total, (k) => { const t = k * total; pose(clamp((t - T.turn[0]) / T.turn[1]), clamp(t / T.fly), clamp((t - T.band[0]) / T.band[1])); }); pose(1, 1, 1); }
    else { pose(1, 1, 1); await M.tween(total, (k) => { const t = k * total; pose(1 - clamp((t - T.turn[0]) / T.turn[1]), 1 - clamp((t - T.fly0) / T.fly), 1 - clamp((t - T.band[0]) / T.band[1])); }); }
    leaf.remove(); base.remove(); sh.remove(); $('.board.l', bk).style.visibility = ''; bk.classList.remove('shut');
  }
}

/* =========================================================
   ink.js — القلم والفسفوري والممحاة
   كل خط محفوظ نقاط، مو صورة، فيبقى حاد بأي مقاس ويتلون مع لون الورق:
   { t:'p' قلم | 'm' فسفوري, c: اسم اللون, w: السُمك, d:[س×10, ص×10, الضغط 0-10, …] }
   ========================================================= */
'use strict';
{
  const { $, G, clamp } = M;
  const VAR = { ink: '--ink', red: '--c-red', org: '--c-org', grn: '--c-grn', blu: '--c-blu', pur: '--c-pur' };
  const dpr = () => Math.min(2.5, Math.max(1, devicePixelRatio || 1));
  let seenPen = false;

  const colorOf = (el, s) => { const cs = getComputedStyle(el); return s.t === 'm' ? `rgb(${cs.getPropertyValue('--h-' + s.c).trim() || '255,226,58'})` : cs.getPropertyValue(VAR[s.c] || '--ink').trim() || '#1b2a63'; };

  function stroke(g, s, color) {
    const d = s.d, n = d.length / 3; if (!n) return;
    g.lineCap = g.lineJoin = 'round'; g.strokeStyle = g.fillStyle = color;
    const X = (i) => d[i * 3] / 10, Y = (i) => d[i * 3 + 1] / 10, P = (i) => d[i * 3 + 2] / 10;
    if (s.t === 'm') { g.globalAlpha = 0.62; g.lineWidth = s.w; g.beginPath(); g.moveTo(X(0), Y(0)); if (n === 1) g.lineTo(X(0) + 0.1, Y(0)); for (let i = 1; i < n - 1; i++) g.quadraticCurveTo(X(i), Y(i), (X(i) + X(i + 1)) / 2, (Y(i) + Y(i + 1)) / 2); if (n > 1) g.lineTo(X(n - 1), Y(n - 1)); g.stroke(); g.globalAlpha = 1; return; }
    const w = (p) => s.w * (0.45 + 1.1 * p);
    if (n < 3) { g.beginPath(); g.arc(X(0), Y(0), w(P(0)) * 0.62, 0, 7); g.fill(); if (n === 2) { g.lineWidth = w(P(1)); g.beginPath(); g.moveTo(X(0), Y(0)); g.lineTo(X(1), Y(1)); g.stroke(); } return; }
    let ax = X(0), ay = Y(0);
    for (let i = 1; i < n; i++) {
      const last = i === n - 1, bx = last ? X(i) : (X(i) + X(i + 1)) / 2, by = last ? Y(i) : (Y(i) + Y(i + 1)) / 2;
      g.lineWidth = w((P(i - 1) + P(i)) / 2); g.beginPath(); g.moveTo(ax, ay); g.quadraticCurveTo(X(i), Y(i), bx, by); g.stroke(); ax = bx; ay = by;
    }
  }

  const I = (M.ink = {
    draw(g, el, list) { const memo = {}; for (const s of list) if (s.t === 'm') stroke(g, s, (memo[s.t + s.c] ||= colorOf(el, s))); for (const s of list) if (s.t !== 'm') stroke(g, s, (memo[s.t + s.c] ||= colorOf(el, s))); },
    /* يرسم خطوط الصفحة بدقة الشاشة الحالية */
    fit(el, k = M.stage.s * dpr()) {
      const c = $('.ink', el); if (!c) return; const p = M.S.pages[el.dataset.pid], w = Math.round(G.W * k), hh = Math.round(G.H * k), n = p ? p.ink.length : 0;
      if (!n) { if (c.width !== 1) c.width = c.height = 1; return; }
      if (c.width !== w || c.height !== hh) { c.width = w; c.height = hh; }
      const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, hh); g.setTransform(w / G.W, 0, 0, hh / G.H, 0, 0);
      /* قبل ما تدخل الصفحة بالموقع ما نعرف ألوانها، فنأجل */
      if (el.isConnected) I.draw(g, el, p.ink); else { const h = M.page.probe({ font: 'hand' }); h.dataset.tone = el.dataset.tone; I.draw(g, h, p.ink); h.remove(); }
    },
    setup() {
      const root = M.stage.bk; let cur = null, raf = 0;
      const tool = () => M.tools.now, kind = () => (tool() === 'pen' || tool() === 'marker' || tool() === 'eraser' ? tool() : null);
      const local = (el, e) => { const r = el.getBoundingClientRect(), k = r.width / G.W; return [(e.clientX - r.left) / k, (e.clientY - r.top) / k]; };
      const paint = () => { raf = 0; if (!cur || cur.k === 'eraser') return; const { g, c, base, s, color } = cur; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.drawImage(base, 0, 0); g.setTransform(c.width / G.W, 0, 0, c.height / G.H, 0, 0); stroke(g, s, color); };
      const add = (e) => {
        for (const q of e.getCoalescedEvents ? (e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e]) : [e]) {
          const [x, y] = local(cur.el, q), d = cur.s.d, n = d.length, dx = n ? x - cur.x : 9, dy = n ? y - cur.y : 9, L = Math.hypot(dx, dy);
          if (n && L < 0.7) continue;
          const t = q.timeStamp || performance.now(), v = n ? L / Math.max(1, t - cur.t) : 0, pr = q.pointerType === 'pen' && q.pressure ? q.pressure : clamp(0.62 - v * 0.16, 0.3, 0.62);
          cur.p = n ? cur.p * 0.7 + pr * 0.3 : pr; cur.x = x; cur.y = y; cur.t = t;
          d.push(Math.round(x * 10), Math.round(y * 10), Math.round(cur.p * 10));
        }
      };
      const rub = (e) => {
        const [x, y] = local(cur.el, e), p = cur.page, R = 10;
        const hit = (s) => { const d = s.d, r = R + s.w / 2; for (let i = 0; i < d.length; i += 3) { const ax = d[i] / 10, ay = d[i + 1] / 10; if (Math.hypot(ax - x, ay - y) < r) return true; if (i) { const bx = d[i - 3] / 10, by = d[i - 2] / 10, l2 = (ax - bx) ** 2 + (ay - by) ** 2, t = l2 ? clamp(((x - bx) * (ax - bx) + (y - by) * (ay - by)) / l2) : 0; if (Math.hypot(bx + t * (ax - bx) - x, by + t * (ay - by) - y) < r) return true; } } return false; };
        const left = p.ink.filter((s) => !hit(s)); if (left.length !== p.ink.length) { p.ink = left; cur.did = true; I.fit(cur.el); }
        cur.path.push([e.clientX, e.clientY]);
      };
      root.addEventListener('pointerdown', (e) => {
        const c = e.target.closest('canvas.ink'), k = kind(); if (!c || !k || e.button > 0 || M.stage.state !== 'open') return;
        if (e.pointerType === 'pen') seenPen = true; if (e.pointerType === 'touch' && seenPen) return;
        if (cur) return; e.preventDefault(); if (document.activeElement && root.contains(document.activeElement)) document.activeElement.blur();
        const el = c.closest('.pg'); M.editor.own(el); M.emit('settle'); const page = M.S.pages[el.dataset.pid]; M.stage.focusPage(+el.dataset.i);
        try { c.setPointerCapture(e.pointerId); } catch { /* */ }
        cur = { id: e.pointerId, el, c, k, page, before: page.ink };
        if (k === 'eraser') { cur.path = []; rub(e); return; }
        const o = M.tools.opt[k], z = M.stage.s * dpr(), w = Math.round(G.W * z), hh = Math.round(G.H * z);
        if (c.width !== w || c.height !== hh) { c.width = w; c.height = hh; }
        const base = document.createElement('canvas'); base.width = w; base.height = hh; base.getContext('2d').drawImage(c, 0, 0);
        Object.assign(cur, { g: c.getContext('2d'), base, s: { t: k === 'pen' ? 'p' : 'm', c: o.c, w: o.w, d: [] } }); cur.color = colorOf(el, cur.s);
        add(e); paint();
      });
      root.addEventListener('pointermove', (e) => { if (!cur || e.pointerId !== cur.id) return; if (cur.k === 'eraser') return rub(e); add(e); if (!raf) raf = requestAnimationFrame(paint); });
      const up = (e) => {
        if (!cur || e.pointerId !== cur.id) return; const t = cur; cur = null; const { page, el, k } = t;
        if (k === 'eraser') { const now = page.ink; if (t.did) { page.ink = t.before; M.hist.run(M.stage.book, [page.id], () => { page.ink = now; M.store.page(page); }); } else textMark(el, t.path, ''); return; }
        if (k === 'marker' && textMark(el, [[t.s.d[0], t.s.d[1]], [t.s.d.at(-3), t.s.d.at(-2)]].map(([x, y]) => { const r = el.getBoundingClientRect(), q = r.width / G.W; return [r.left + (x / 10) * q, r.top + (y / 10) * q]; }), 'h-' + t.s.c, t.s)) { I.fit(el); return; }
        M.hist.run(M.stage.book, [page.id], () => { if (M.store.blank(page)) page.at = Date.now(); page.ink = [...page.ink, thin(t.s)]; M.store.page(page); });
        I.fit(el); M.page.hint(el, M.stage.book, page); M.emit('edited');
      };
      const drop = () => { if (!cur) return; const t = cur; cur = null; if (t.k === 'eraser') t.page.ink = t.before; I.fit(t.el); };
      root.addEventListener('pointerup', up); root.addEventListener('pointercancel', (e) => { if (cur && e.pointerId === cur.id) drop(); });
      M.on('pinch', drop);   // نزل إصبع ثاني: كان يبي يكبّر، مو يرسم
    },
  });

  /* تخفيف النقاط اللي على نفس الاستقامة: يصغّر الحجم بدون ما يتغير الشكل */
  function thin(s) {
    const d = s.d, n = d.length / 3; if (n < 4) return s; const keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1; const st = [[0, n - 1]];
    while (st.length) { const [a, b] = st.pop(); if (b - a < 2) continue; const ax = d[a * 3], ay = d[a * 3 + 1], dx = d[b * 3] - ax, dy = d[b * 3 + 1] - ay, L = Math.hypot(dx, dy) || 1; let m = 0, k = -1; for (let i = a + 1; i < b; i++) { const q = Math.abs((d[i * 3] - ax) * dy - (d[i * 3 + 1] - ay) * dx) / L; if (q > m) { m = q; k = i; } } if (m > (s.t === 'm' ? 5 : 2.6)) { keep[k] = 1; st.push([a, k], [k, b]); } }
    const o = []; for (let i = 0; i < n; i++) if (keep[i]) o.push(d[i * 3], d[i * 3 + 1], d[i * 3 + 2]); return { ...s, d: o };
  }

  /* الفسفوري فوق كلام مكتوب: بدل ما يكون خط مرسوم، يتعدل على الكلمات نفسها */
  function textMark(el, pts, cls, s) {
    if (pts.length < 2) return false; const [a, b] = [pts[0], pts[pts.length - 1]], k = el.getBoundingClientRect().width / G.W, ys = s ? s.d.filter((_, i) => i % 3 === 1) : pts.map((p) => p[1] * 10);
    if (Math.abs(a[0] - b[0]) < 16 * k || (Math.max(...ys) - Math.min(...ys)) / 10 > (s ? 30 : 30 * k)) return false;
    const ed = $('.ed', el), c = $('.ink', el), y = (a[1] + b[1]) / 2; c.style.pointerEvents = 'none';
    const at = (x) => { if (document.caretPositionFromPoint) { const p = document.caretPositionFromPoint(x, y); return p && [p.offsetNode, p.offset]; } const r = document.caretRangeFromPoint(x, y); return r && [r.startContainer, r.startOffset]; };
    const p = at(a[0]), q = at(b[0]); c.style.pointerEvents = '';
    if (!p || !q || p[0].nodeType !== 3 || q[0].nodeType !== 3 || !ed.contains(p[0]) || !ed.contains(q[0])) return false;
    const r = document.createRange(); r.setStart(...p); r.collapse(true); const r2 = document.createRange(); r2.setStart(...q); const fwd = r.compareBoundaryPoints(Range.START_TO_START, r2) <= 0;
    let [n1, o1] = fwd ? p : q, [n2, o2] = fwd ? q : p; if (n1 === n2 && o1 === o2) return false;
    while (o1 > 0 && /\S/.test(n1.data[o1 - 1])) o1--; while (o1 < n1.data.length && /\s/.test(n1.data[o1])) o1++;
    if (o2 > 0 && /\S/.test(n2.data[o2 - 1])) while (o2 < n2.data.length && /\S/.test(n2.data[o2])) o2++; while (o2 > 0 && /\s/.test(n2.data[o2 - 1])) o2--;
    r.setStart(n1, o1); r.setEnd(n2, o2); if (!r.toString().trim()) return false;
    const rc = [...r.getClientRects()]; if (!rc.some((z) => y > z.top - 6 * k && y < z.bottom + 6 * k) || rc.length > 14) return false;
    if (!cls && !r.cloneContents().querySelector('mark') && !(n1.parentElement.closest('mark') || n2.parentElement.closest('mark'))) return false;
    M.tools.hold = true; ed.focus({ preventScroll: true }); getSelection().removeAllRanges(); getSelection().addRange(r);
    M.editor.run('hl', cls, true); getSelection().removeAllRanges(); ed.blur(); M.tools.hold = false; return true;
  }
}

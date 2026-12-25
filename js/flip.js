/* =========================================================
   flip.js — قلب الورقة
   الورقة تنطوي على خط: العمود المنصّف بين زاويتها الأصلية ومكان إصبعك.
   اللي وراء الخط ينعكس، ونحط عليه وجه الورقة الثاني.
   الصفحات الجديدة تجلس مكانها من البداية، واللي يتحرك فوقها نسخ،
   فلو كنت تكتب ما ينقطع عليك المؤشر.
   ========================================================= */
'use strict';
{
  const { h, $, G, clamp } = M;
  const W = G.W, H = G.H;
  let T = null, queue = [], waiters = [];

  const poly = (p) => (p.length < 3 ? 'polygon(0 0,0 0,0 0)' : 'polygon(' + p.map((q) => `${(q[0] + W).toFixed(2)}px ${q[1].toFixed(2)}px`).join(',') + ')');
  /* نص المضلع اللي بجهة n من النقطة m (أو الجهة الثانية لو s = -1) */
  function cut(p, n, m, s) {
    const out = [], f = (q) => s * ((q[0] - m[0]) * n[0] + (q[1] - m[1]) * n[1]);
    for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], fa = f(a), fb = f(b); if (fa >= 0) out.push(a); if (fa >= 0 !== fb >= 0) { const t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } }
    return out;
  }
  /* حدود الصفحة بزواياها المدورة، والأصل عند أعلى الكعب */
  const sheet = (sg) => { const r = 22, p = [[0, 0]]; for (let i = 0; i <= 6; i++) { const a = (Math.PI / 2) * (i / 6); p.push([sg * (W - r + r * Math.sin(a)), r - r * Math.cos(a)]); } for (let i = 0; i <= 6; i++) { const a = (Math.PI / 2) * (i / 6); p.push([sg * (W - r + r * Math.cos(a)), H - r + r * Math.sin(a)]); } p.push([0, H]); return p; };

  function clone(el) {
    const c = el.cloneNode(true);
    for (const e of [c, ...c.querySelectorAll('[contenteditable]')]) e.removeAttribute('contenteditable');
    c.classList.remove('empty'); const a = el.querySelectorAll('canvas'), b = c.querySelectorAll('canvas');
    a.forEach((x, i) => { if (x.width && x.height) { b[i].width = x.width; b[i].height = x.height; b[i].getContext('2d').drawImage(x, 0, 0); } });
    c.querySelectorAll('.pg-hint,.pg-more').forEach((x) => x.remove());
    c.setAttribute('aria-hidden', 'true');
    return c;
  }

  /* soft = الورقة لسا بيد المستخدم: ما نبدّل الصفحات الأصلية إلا لو كمّل القلبة */
  function start(dir, to, gy = H, soft = false) {
    const S = M.stage, from = S.spread, next = to ?? from + dir;
    if (T || S.state !== 'open' || next < 0 || next > S.max() || next === from) return null;
    M.emit('settle');
    const old = [0, 1].map((i) => S.slot(i).firstElementChild), neu = S.pair(next);
    const lift = dir > 0 ? 1 : 0, land = 1 - lift, sg = dir > 0 ? -1 : 1;
    const layer = h('div.turn', h('div.t-under', clone(neu[lift])), h('div.t-rest', clone(old[land])), h('div.t-cur', clone(old[lift])), h('div.t-cast', h('i')), h('div.t-sh', h('i')), h('div.t-flap', clone(neu[land])), h('div.t-curl', h('i')));
    S.bk.append(layer); S.el.classList.add('turning');
    if (!soft) S.place(next);
    const q = (c) => layer.querySelector(c);
    T = { dir, sg, from, next, placed: !soft, layer, gy, C: [sg * W, gy], P: [sg * W, gy], sheet: sheet(sg), cur: q('.t-cur'), cast: q('.t-cast'), castG: q('.t-cast>i'), sh: q('.t-sh'), shG: q('.t-sh>i'), flap: q('.t-flap'), curl: q('.t-curl'), curlG: q('.t-curl>i'), mode: 'auto' };
    draw();
    return T;
  }

  /* الورق ما يتمطط: بعد النقطة عن طرفي الكعب ما يزيد عن أصله */
  function hold(P, C) {
    for (const y of [0, H]) { const r = Math.hypot(C[0], C[1] - y), dx = P[0], dy = P[1] - y, d = Math.hypot(dx, dy); if (d > r) { P[0] = (dx / d) * r; P[1] = y + (dy / d) * r; } }
    return P;
  }

  function draw() {
    const { C, P, sg } = T, dx = P[0] - C[0], dy = P[1] - C[1], d = Math.hypot(dx, dy), on = d > 1;
    for (const e of [T.cast, T.sh, T.flap, T.curl]) e.style.display = on ? '' : 'none';
    if (!on) { T.cur.style.clipPath = 'none'; return; }
    const n = [dx / d, dy / d], m = [(C[0] + P[0]) / 2, (C[1] + P[1]) / 2], c = 2 * (m[0] * n[0] + m[1] * n[1]);
    const still = cut(T.sheet, n, m, 1), over = cut(T.sheet, n, m, -1);
    const land = over.map(([x, y]) => { const k = 2 * (x * n[0] + y * n[1]) - c; return [x - k * n[0], y - k * n[1]]; });
    T.cur.style.clipPath = poly(still);
    T.cast.style.clipPath = poly(over);
    T.flap.style.clipPath = poly(over.map(([x, y]) => [-x, y]));
    /* وجه الورقة الثاني: مرآة حول الكعب ثم انعكاس حول الخط */
    const a = -(1 - 2 * n[0] * n[0]), b = 2 * n[0] * n[1], c2 = -2 * n[0] * n[1], d2 = 1 - 2 * n[1] * n[1], tx = c * n[0], ty = c * n[1];
    T.flap.style.transform = `matrix(${a},${b},${c2},${d2},${tx + W - a * W},${ty - b * W})`;
    T.curl.style.clipPath = poly(land); T.shG.style.clipPath = poly(land);
    const prog = clamp((sg * W - P[0]) / (sg * 2 * W)), k = clamp(d / (0.14 * W)) * clamp((1 - prog) / 0.09), ang = Math.atan2(n[1], n[0]), tall = 2 * (W + H);
    let depth = 1; for (const q of land) depth = Math.max(depth, (q[0] - m[0]) * n[0] + (q[1] - m[1]) * n[1]);
    const strip = (e, w, r) => { e.style.cssText += `;left:${m[0] + W}px;top:${m[1] - tall / 2}px;width:${w}px;height:${tall}px;transform:rotate(${r}rad)`; };
    strip(T.curlG, depth, ang); strip(T.castG, Math.min(0.5 * W, 0.34 * d + 20), ang + Math.PI);
    T.curl.style.opacity = T.cast.style.opacity = k.toFixed(3);
    T.sh.style.opacity = (k * (0.35 + 0.65 * Math.sin(Math.PI * prog))).toFixed(3);
    T.sh.style.transform = `translate(${(n[0] * 9 * k).toFixed(1)}px,${(5 * k).toFixed(1)}px)`;
  }

  function end(over) {
    const t = T, S = M.stage; T = null;
    if (over && !t.placed) S.place(t.next); else if (!over && t.placed) S.place(t.from);
    t.layer.remove(); S.el.classList.remove('turning');
    const q = queue.shift();
    if (q) { q(); return; }
    if (!T) { const w = waiters; waiters = []; w.forEach((f) => f()); }
  }

  /* يكمل الورقة من مكانها الحالي لآخرها (أو يرجعها) */
  function finish(over, ms) {
    const t = T, { sg, C } = t, P0 = t.P.slice(); t.mode = 'auto';
    if (over && !t.placed) { t.placed = true; M.stage.place(t.next); }
    const a0 = Math.acos(clamp((sg * P0[0]) / W, -1, 1)), a1 = over ? Math.PI : 0;
    const time = ms ?? clamp((Math.abs(a1 - a0) / Math.PI) * 640, 170, 640), mid = t.gy > H / 2 ? -1 : 1, lift = 0.15 * H;
    return M.tween(queue.length ? time * 0.4 : time, (k) => {
      if (T !== t) return;
      const e = k * k * (3 - 2 * k), a = M.lerp(a0, a1, e), y1 = C[1] + mid * lift * Math.sin(a), y = M.lerp(P0[1], y1, clamp(e * 2.2));
      t.P = hold([sg * W * Math.cos(a), k >= 1 ? C[1] : y], C); draw();
    }).then(() => { if (T === t) end(over); });
  }

  const F = (M.flip = {
    clone,
    get busy() { return !!T; },
    idle: () => (T ? new Promise((r) => waiters.push(r)) : Promise.resolve()),
    /* قلبة كاملة للجهة dir، أو مباشرة للصفحتين to */
    go(dir, to) {
      if (T) { if (T.mode === 'peel') { if (T.dir === dir && to == null) return finish(true); finish(false, 90); return new Promise((r) => { queue = [() => F.go(dir, to).then(r)]; }); } if (queue.length < 3) return new Promise((r) => queue.push(() => { const S = M.stage; const n = to ?? S.spread + dir; if (n < 0 || n > S.max() || n === S.spread) { const q = queue.shift(); q ? q() : (waiters.forEach((f) => f()), (waiters = [])); return r(); } F.go(dir, to).then(r); })); return Promise.resolve(); }
      const t = start(dir, to); if (!t) return Promise.resolve();
      return finish(true);
    },
    setup() {
      const { bk } = M.stage; let g = null;
      const point = (e) => { const r = bk.getBoundingClientRect(), k = r.width / 1058; return [(e.clientX - r.left) / k - 529, (e.clientY - r.top) / k - 9]; };
      const hit = (e) => e.target.closest && e.target.closest('.grab,.corner');
      const canTurn = (d) => { const S = M.stage; return S.state === 'open' && S.spread + d >= 0 && S.spread + d <= S.max(); };
      bk.addEventListener('pointerdown', (e) => {
        const t = hit(e); if (!t || e.button !== 0) return;
        const d = +t.dataset.d; e.preventDefault();
        g = { d, p: point(e), x: e.clientX, y: e.clientY, on: false, s: [], far: 0 };
        if (T && T.mode === 'peel') { T.mode = 'hand'; g.on = true; g.off = [T.P[0] - g.p[0], T.P[1] - g.p[1]]; }
        try { bk.setPointerCapture(e.pointerId); } catch { /* عادي */ }
      });
      bk.addEventListener('pointermove', (e) => {
        if (g) {
          g.far = Math.max(g.far, Math.hypot(e.clientX - g.x, e.clientY - g.y));
          if (!g.on) {
            if (Math.hypot(e.clientX - g.x, e.clientY - g.y) < 7 || M.stage.single) return;
            if (T || !canTurn(g.d)) return;
            const y = g.p[1], t = start(g.d, undefined, y > 0.66 * H ? H : y < 0.22 * H ? 0 : clamp(y, 0, H), true);
            if (!t) { g = null; return; }
            t.mode = 'hand'; g.on = true; g.off = [t.C[0] - g.p[0], t.C[1] - g.p[1]];
          }
          if (!T || T.mode !== 'hand') return;
          const q = point(e); T.P = hold([q[0] + g.off[0], q[1] + g.off[1]], T.C); draw();
          g.s.push([performance.now(), q[0]]); if (g.s.length > 5) g.s.shift();
          return;
        }
        if (e.pointerType !== 'mouse' || M.stage.single) return;
        const t = hit(e);
        /* المرور على الزاوية يرفعها شوي */
        if (t && t.classList.contains('corner') && !T && canTurn(+t.dataset.d) && !M.still()) { const x = start(+t.dataset.d, undefined, H, true); if (x) { x.mode = 'peel'; peel(x); } }
        else if (T && T.mode === 'peel' && !(t && +t.dataset.d === T.dir)) finish(false, 170);
      });
      const up = (e) => {
        if (!g) return; const k = g; g = null;
        if (k.on && T && T.mode === 'hand') {
          const s = k.s, v = s.length > 1 ? (s[s.length - 1][1] - s[0][1]) / Math.max(1, s[s.length - 1][0] - s[0][0]) : 0;
          finish(e.type !== 'pointercancel' && (k.far < 7 || (T.P[0] + v * 170) * T.sg < 0.12 * W));
        } else if (!k.on && e.type === 'pointerup' && !(M.stage.single && k.far > 9)) M.stage.step(k.d);   // السحب بالجوال من gest.js
      };
      bk.addEventListener('pointerup', up); bk.addEventListener('pointercancel', up);
      bk.addEventListener('pointerleave', () => { if (T && T.mode === 'peel') finish(false, 170); });
      /* سحب بإصبعين على لوحة اللمس */
      let acc = 0, quiet = 0;
      M.stage.view.addEventListener('wheel', (e) => {
        if (M.stage.zoom > 1 || M.stage.state !== 'open') return;
        if (e.ctrlKey) { e.preventDefault(); return; }
        if (Math.abs(e.deltaX) < Math.abs(e.deltaY) * 1.3) return;
        e.preventDefault(); const now = performance.now(); if (now < quiet) { quiet = Math.max(quiet, now + 90); return; }
        acc += e.deltaX; if (Math.abs(acc) > 70) { M.stage.step(acc < 0 ? 1 : -1); acc = 0; quiet = now + 420; }
      }, { passive: false });
    },
  });
  function peel(t) { const to = [t.sg * (W - 58), H - 34]; M.tween(190, (k) => { if (T === t && t.mode === 'peel') { t.P = hold([M.lerp(t.C[0], to[0], k), M.lerp(t.C[1], to[1], k)], t.C); draw(); } }, M.easeOut); }
}

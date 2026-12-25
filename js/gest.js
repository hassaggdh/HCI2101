/* =========================================================
   gest.js — أصابعك على الدفتر
   سحبة يمين أو يسار تنقلك للصفحة اللي بعدها أو قبلها، والصفحة تمشي مع إصبعك.
   وقرصة بإصبعين تكبّر وتصغّر، حتى والقلم بيدك: إصبع يرسم وإصبعين يحرّكون.
   ========================================================= */
'use strict';
{
  const { clamp } = M, P = new Map(); let g = null;
  const S = () => M.stage, two = () => { const [a, b] = [...P.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  const pad = () => S().bk.parentElement;

  /* الإصبع هذا يسحب الصفحة، ولا يرسم أو يحرّك شي ماسكه؟ */
  const free = (e) => {
    const s = S(), t = e.target; if (s.state !== 'open' || s.zoom > 1 || M.screen.kb || M.flip.busy || !['type', 'tape'].includes(M.tools.now)) return false;
    if (t.closest('input,.sw,.op,.ob.sel,figure.pic.sel') || !getSelection().isCollapsed) return false; return s.single || !t.closest('.grab,.corner');
  };

  function down(e) {
    if (e.pointerType !== 'touch' || !e.isTrusted) return; P.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (P.size === 1) { g = free(e) ? { k: '', x: e.clientX, y: e.clientY, t: e.timeStamp, pan: S().pan } : null; return; }
    if (P.size !== 2 || S().state !== 'open' || M.flip.busy || M.screen.kb) return;
    e.stopPropagation(); if (g && g.k === 'swipe') S().panTo(S().side, 160); M.emit('pinch'); S().el.classList.add('pinching');
    const c = two(), r = S().bk.getBoundingClientRect(), q = pad().getBoundingClientRect(); g = { k: 'pinch', d: Math.max(40, c.d), z: S().zoom, now: S().zoom, b: [(c.x - r.left) / S().s, (c.y - r.top) / S().s], f: [c.x - q.left, c.y - q.top], q, c };
  }
  function move(e) {
    const p = P.get(e.pointerId); if (!p) return; p.x = e.clientX; p.y = e.clientY; if (!g) return; const s = S();
    if (g.k === 'pinch') {
      if (P.size < 2) return; const c = (g.c = two()); g.now = clamp((g.z * c.d) / g.d, 0.86, 2.6); const k = g.now / g.z;
      pad().style.transformOrigin = '0 0'; pad().style.transform = `translate(${(c.x - g.q.left - g.f[0] * k).toFixed(1)}px,${(c.y - g.q.top - g.f[1] * k).toFixed(1)}px) scale(${k.toFixed(4)})`; return;
    }
    const dx = e.clientX - g.x, dy = e.clientY - g.y; g.dx = dx;
    if (!g.k) { if (Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx)) { g = null; return; } if (Math.abs(dx) < 11 || Math.abs(dx) < Math.abs(dy) * 1.3) return; g.k = 'swipe'; s.panRun = (s.panRun || 0) + 1; if (s.el.contains(document.activeElement)) document.activeElement.blur(); }
    if (!s.single) return;
    /* داخل الصفحتين يمشي مع إصبعك، وبعدهم يثقل */
    let n = g.pan + dx / (520 * s.s); if (n > 1) n = 1 + (n - 1) * 0.3; else if (n < 0) n *= 0.3; s.pan = n; s.lay();
  }
  function up(e) {
    if (!P.delete(e.pointerId) || !g) return; const s = S();
    if (g.k === 'pinch') { const k = g; g = null; pad().style.transform = ''; s.el.classList.remove('pinching'); s.setZoom(k.now, { b: k.b, c: k.c }); return; }
    if (g.k !== 'swipe') { g = null; return; }
    const { dx, t, pan } = g, v = dx / Math.max(1, e.timeStamp - t), on = e.type === 'pointerup' && (Math.abs(dx) > 64 || (Math.abs(dx) > 20 && Math.abs(v) > 0.3)), d = dx > 0 ? 1 : -1; g = null; M.gest.quiet = performance.now() + 350;
    if (!s.single) return on ? void s.step(d) : undefined;
    if (!on) return void s.panTo(s.side, 220); if (d > 0 ? pan < 0.5 : pan > 0.5) return void s.panTo(d > 0 ? 1 : 0, 240);
    if (d > 0 ? s.spread < s.max() : s.spread > 0) return void s.step(d); s.panTo(s.side, 260);
  }

  M.gest = {
    quiet: 0,
    setup() {
      const v = S().view; v.addEventListener('pointerdown', down, true); addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
      /* إصبعين: المتصفح ما يتدخل. وبعد السحبة ما تنحسب ضغطة */
      v.addEventListener('touchstart', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false }); v.addEventListener('touchmove', (e) => { if (g && g.k) e.preventDefault(); }, { passive: false });
      v.addEventListener('click', (e) => { if (performance.now() < M.gest.quiet) { e.preventDefault(); e.stopPropagation(); } }, true);
      M.on('book-closing', () => { P.clear(); g = null; });
    },
  };
}

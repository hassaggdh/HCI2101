/* =========================================================
   objects.js — الصور والأوراق اللاصقة
   الصورة لها حالتين: داخل النص (figure.pic) والكلام يلتف حولها،
   أو حرة فوق الصفحة (p.objs). أول ما تسحبها تصير حرة.
   p.objs: { id, k:'pic', m, r, x, y, w, rot, cap, tape } · { id, k:'note', x, y, w, hh, c, x$ (النص), rot }
   ========================================================= */
'use strict';
{
  const { $, $$, h, G, clamp } = M;
  const NOTE = ['#ffe169', '#ffc9dc', '#bfe8ff', '#c9f2b8', '#ffd0a1'];
  let cur = null;                                         // { pid, el, id? , flow? }

  const S = () => M.stage, pageOf = (n) => n.closest('.pg'), page = (el) => M.editor.own(el);
  const run = (ids, fn) => M.hist.run(S().book, ids, fn);
  const put = (e, o) => { e.style.transform = `translate(${o.x}px,${o.y}px) rotate(${o.rot || 0}deg)`; e.style.setProperty('--w', o.w + 'px'); };
  const scale = () => S().bk.getBoundingClientRect().width / 1058;

  function make(o, opt = {}) {
    const e = h('div.ob.' + o.k, { data: { id: o.id } });
    if (o.k === 'pic') { e.style.setProperty('--ir', o.r || 1.4); e.append(M.print({ m: o.m, u: o.u, cap: o.cap, tape: o.tape })); $('.print', e).style.setProperty('--tilt', '0deg'); if (o.cap) e.append(h('figcaption', o.cap)); }
    else { e.style.setProperty('--nc', o.c || NOTE[0]); e.style.setProperty('--hh', (o.hh || 130) + 'px'); e.append(h('div.nt', { dir: 'auto', spellcheck: false }, o.x$ || '')); }
    if (!opt.still) e.append(h('i.hd.ro', { title: 'لف' }), h('i.hd.sz', { title: 'كبّر' }));
    put(e, o); return e;
  }

  const O = (M.obj = {
    NOTE,
    get sel() { return cur; },
    paint(layer, p, opt) { layer.replaceChildren(...p.objs.map((o) => make(o, opt))); },
    repaint(pid) { const el = S().elOfPid(pid), p = M.S.pages[pid]; if (el && p) { O.paint($('.objs', el), p); if (cur && cur.pid === pid && cur.id) { const e = $(`.ob[data-id="${cur.id}"]`, el); if (e) { e.classList.add('sel'); cur.el = e; } else O.pick(null); } M.page.hint(el, S().book, p); } },
    data() { if (!cur) return null; if (cur.flow) { const d = cur.el.dataset; return { k: 'pic', flow: true, m: d.m, u: d.u, r: +d.r, w: +d.w || (d.a && d.a !== 'c' ? 45 : 80), a: d.a || 'c', cap: d.cap || '', tape: d.t === '0' ? 0 : 1 }; } const p = M.S.pages[cur.pid]; return (p && p.objs.find((o) => o.id === cur.id)) || null; },

    pick(e) {
      if (cur && cur.el === e) return;
      if (cur) { cur.el.classList.remove('sel'); if (cur.flow) $$('.hd', cur.el).forEach((x) => x.remove()); }
      cur = null;
      if (e) {
        const flow = e.matches('figure.pic'), el = pageOf(e); page(el);
        cur = { el: e, pid: el.dataset.pid, flow, id: flow ? null : e.dataset.id }; e.classList.add('sel');
        if (flow) { const pr = $('.print', e); pr.append(h('i.hd.sz', { style: { left: '0', top: '100%' } })); }
      }
      M.emit('obj', O.data());
    },

    add(el, o, edit) { const p = page(el); run([p.id], () => { p.objs.push(o); if (M.store.blank({ ...p, objs: [] })) p.at = Date.now(); M.store.page(p); }); O.repaint(p.id); const e = $(`.ob[data-id="${o.id}"]`, el); O.pick(e); if (edit && e) O.write(e); return e; },
    note(c = NOTE[0]) {
      const el = O.target(); if (!el) return; const p = page(el), n = p.objs.filter((x) => x.k === 'note').length;
      const e = O.add(el, { id: M.uid(), k: 'note', x: 44 + ((n * 37) % 120), y: 372 + ((n * 53) % 150), w: 196, hh: 150, c, x$: '', rot: [-2.5, 1.8, -1.2, 2.4][n % 4] }, true);
      if (e && !M.still()) e.animate([{ scale: 1.35, opacity: 0, translate: '0 -60px' }, { scale: 1, opacity: 1, translate: '0 0' }], { duration: 300, easing: 'cubic-bezier(.3,1.4,.5,1)' });
    },
    /* الصفحة اللي ينضاف عليها: النشطة، ولو كنت بالفهرس نروح لأول صفحة */
    target() { const s = S(); if (s.state !== 'open') return null; const i = s.active >= 0 ? s.active : s.at(Math.max(1, s.spread), 0), el = s.elOf(i); return el && el.isConnected ? el : null; },
    async dropFiles(el, files, cx, cy) {
      const k = scale(), r = el.getBoundingClientRect(); let x = (cx - r.left) / k, y = (cy - r.top) / k;
      for (const f of files) {
        try { const m = await M.media.image(f), ir = m.w / m.h, w = Math.round(clamp(ir > 1 ? 280 : 210, 120, 400)); O.add(el, { id: M.uid(), k: 'pic', m: m.id, r: +ir.toFixed(3), x: Math.round(clamp(x - w / 2, 4, G.W - w - 4)), y: Math.round(clamp(y - w / ir / 2, 14, G.H - w / ir - 30)), w, rot: M.tilt(m.id), tape: 1 }); land($(`.ob.sel`, el)); x += 26; y += 34; }
        catch { M.toast('ما قدرنا نقرأ هذي الصورة'); }
      }
    },
    write(e) { const t = $('.nt', e); if (!t) return; t.contentEditable = 'true'; t.focus({ preventScroll: true }); const r = document.createRange(); r.selectNodeContents(t); r.collapse(false); getSelection().removeAllRanges(); getSelection().addRange(r); },

    /* تعديل العنصر المحدد من لوحة الخصائص */
    change(patch) {
      if (!cur) return; const { pid, el } = cur, p = M.S.pages[pid];
      if (cur.flow) {
        const pg = pageOf(el);
        M.editor.edit(() => { for (const k in patch) { const key = k === 'tape' ? 't' : k; if (patch[k] === '' || patch[k] == null) delete el.dataset[key]; else el.dataset[key] = String(patch[k]); } const keep = el.classList.contains('sel'); M.page.wet($('.ed', pg)); if (keep) { const c = cur; cur = null; O.pick(c.el); } }, $('.ed', pg));
      } else run([pid], () => { const o = p.objs.find((x) => x.id === cur.id); if (o) { Object.assign(o, patch); M.store.page(p); } });
      if (!cur || !cur.flow) O.repaint(pid);
      M.emit('obj', O.data());
    },
    /* مكان الصورة: c وسط السطر · r يمين والكلام حولها · l يسار · free حرة */
    place(a) {
      if (!cur) return; const d = O.data(); if (!d || d.k !== 'pic') return; const pg = pageOf(cur.el);
      if (a === 'free') { if (!cur.flow) return; const o = lift(cur.el); if (o) O.add(pg, o); return; }
      if (cur.flow) { O.change({ a: a === 'c' ? '' : a, w: a === 'c' ? Math.max(d.w, 60) : Math.min(d.w, 48) }); return; }
      const p = M.S.pages[cur.pid], o = p.objs.find((x) => x.id === cur.id), ed = $('.ed', pg); O.pick(null);
      const f = h('figure.pic', { data: { r: o.r, w: Math.round(clamp((o.w / G.TW) * 100, 20, a === 'c' ? 100 : 48)) } }); if (o.m) f.dataset.m = o.m; else f.dataset.u = o.u; if (a !== 'c') f.dataset.a = a; if (o.cap) f.dataset.cap = o.cap; if (o.tape === 0) f.dataset.t = '0';
      M.editor.edit(() => {
        p.objs = p.objs.filter((x) => x !== o); const k = scale(), t = ed.getBoundingClientRect().top, at = [...ed.children].find((c) => (c.getBoundingClientRect().bottom - t) / k > o.y - G.TOP + 10);
        at ? at.before(f) : ed.append(f, h('p', h('br'))); M.page.wet(ed); M.store.page(p);
      }, ed);
      O.repaint(p.id); if (f.isConnected) O.pick(f);
    },
    remove() {
      if (!cur) return; const { pid, el, flow, id } = cur, p = M.S.pages[pid], pg = pageOf(el); O.pick(null);
      if (flow) M.editor.edit(() => el.remove(), $('.ed', pg)); else { run([pid], () => { p.objs = p.objs.filter((o) => o.id !== id); M.store.page(p); }); O.repaint(pid); }
    },
    front() { if (!cur || cur.flow) return; const p = M.S.pages[cur.pid]; run([p.id], () => { const o = p.objs.find((x) => x.id === cur.id); p.objs = [...p.objs.filter((x) => x !== o), o]; M.store.page(p); }); O.repaint(p.id); },

    /* عرض الصورة كبيرة */
    zoom() { const d = O.data(); if (d && d.k === 'pic') O.view(d, $('.print', cur.el), (cap) => O.change({ cap })); },
    async view(d, el, done) {
      const src = d.u || (await M.media.url(d.m)); if (!src) return;
      const from = el.getBoundingClientRect(), img = h('img', { src, alt: d.cap || 'صورة' }), cap = h('input', { type: 'text', value: d.cap || '', placeholder: 'اكتب وصف للصورة', maxLength: 90, 'aria-label': 'وصف الصورة', id: 'pic-cap' });
      const box = h('div.view', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'الصورة' }, h('div.view-i', img), h('div.view-b', cap, h('button.btn', { type: 'button', onclick: () => shut() }, 'تم')));
      let z = 1, x = 0, y = 0; const set = () => (img.style.transform = `translate(${x}px,${y}px) scale(${z})`), ptr = new Map(); let d0 = 0, z0 = 1;
      const shut = () => { const v = cap.value.trim(); removeEventListener('keydown', key, true); box.classList.remove('on'); setTimeout(() => box.remove(), 200); if (v !== (d.cap || '')) done(v); };
      const key = (e) => { if (e.key === 'Escape' || (e.key === 'Enter' && e.target === cap)) { e.preventDefault(); e.stopPropagation(); shut(); } };
      addEventListener('keydown', key, true);
      box.addEventListener('wheel', (e) => { e.preventDefault(); z = clamp(z * Math.exp(-e.deltaY * 0.0016), 1, 6); if (z === 1) x = y = 0; set(); }, { passive: false });
      img.draggable = false; const im = img.parentElement || box;
      box.addEventListener('pointerdown', (e) => { if (e.target.closest('.view-b')) return; if (e.target !== img) return shut(); e.preventDefault(); ptr.set(e.pointerId, [e.clientX, e.clientY]); img.setPointerCapture(e.pointerId); if (ptr.size === 2) { const [a, b] = [...ptr.values()]; d0 = Math.hypot(a[0] - b[0], a[1] - b[1]); z0 = z; } });
      box.addEventListener('pointermove', (e) => { const a = ptr.get(e.pointerId); if (!a) return; if (ptr.size === 2) { ptr.set(e.pointerId, [e.clientX, e.clientY]); const [p, q] = [...ptr.values()]; z = clamp((z0 * Math.hypot(p[0] - q[0], p[1] - q[1])) / d0, 1, 6); } else if (z > 1) { x += e.clientX - a[0]; y += e.clientY - a[1]; ptr.set(e.pointerId, [e.clientX, e.clientY]); } set(); });
      for (const n of ['pointerup', 'pointercancel']) box.addEventListener(n, (e) => ptr.delete(e.pointerId));
      img.addEventListener('dblclick', () => { z = z > 1 ? 1 : 2.4; x = y = 0; img.style.transition = 'transform .2s'; set(); setTimeout(() => (img.style.transition = ''), 220); });
      document.body.append(box); requestAnimationFrame(() => box.classList.add('on'));
      if (!M.still()) { await img.decode().catch(() => {}); const t = img.getBoundingClientRect(); img.animate([{ transform: `translate(${from.left + from.width / 2 - t.left - t.width / 2}px,${from.top + from.height / 2 - t.top - t.height / 2}px) scale(${from.width / t.width})` }, { transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.22,.8,.24,1)' }); }
      void im;
    },

    setup() {
      const root = S().bk; let g = null, wait = null, then = null;
      const at = (e) => { const r = root.getBoundingClientRect(), k = r.width / 1058; return [(e.clientX - r.left) / k, (e.clientY - r.top) / k]; };
      root.addEventListener('pointerdown', (e) => {
        if (e.button || S().state !== 'open') return;
        const t = e.target.closest('.ob, .ed figure.pic');
        if (!t || (S().el.classList.contains('reviewing') && t.matches('.pic'))) { if (cur && !e.target.closest('.insp')) O.pick(null); return; }
        const nt = e.target.closest('.nt'); if (nt && nt.isContentEditable) return;
        /* باللمس: أول ضغطة تختاره، وبعدها تقدر تسحبه. عشان ما يتحرك وأنت تقلب الصفحة */
        if (e.pointerType === 'touch' && !t.classList.contains('sel')) { wait = { t, nt: e.target.closest('.nt'), x: e.clientX, y: e.clientY, id: e.pointerId }; return; }
        if (t.matches('figure.pic')) e.preventDefault(); else if (!nt) e.preventDefault();
        O.pick(t);
        const pg = pageOf(t), hd = e.target.closest('.hd'), d = O.data(); if (!d) return;
        g = { t, pg, mode: hd ? (hd.classList.contains('ro') ? 'ro' : 'sz') : 'mv', p0: at(e), x: e.clientX, y: e.clientY, d: { ...d }, on: false, nt, id: e.pointerId };
        const r = t.getBoundingClientRect(); g.c = [(r.left + r.right) / 2, (r.top + r.bottom) / 2]; g.a0 = Math.atan2(e.clientY - g.c[1], e.clientX - g.c[0]);
        if (g.mode !== 'mv') e.preventDefault();
        try { root.setPointerCapture(e.pointerId); } catch { /* */ }
      });
      root.addEventListener('pointermove', (e) => {
        if (wait && Math.hypot(e.clientX - wait.x, e.clientY - wait.y) > 9) wait = null;
        if (!g || e.pointerId !== g.id) return;
        const [px, py] = at(e), dx = px - g.p0[0], dy = py - g.p0[1];
        if (!g.on) {
          if (Math.hypot(e.clientX - g.x, e.clientY - g.y) < 5) return;
          g.on = true; document.body.classList.add('grabbing');
          if (g.mode === 'mv') {
            /* صورة داخل النص: نطلعها منه وتصير حرة */
            if (g.d.flow) { const o = geom(g.t); g.from = g.t; g.t.style.opacity = '.25'; g.o = o; g.t = make(o); g.t.classList.add('sel'); } else g.o = { ...g.d };
            g.off = pageX(g.pg); g.t.classList.add('moving'); root.append(g.t); g.t.style.zIndex = 12;
          }
        }
        if (g.mode === 'mv') put(g.t, { ...g.o, x: g.o.x + dx + g.off, y: g.o.y + dy + 9 });
        else if (g.mode === 'sz') {
          if (g.d.flow) { const w = clamp(g.d.w - (dx / G.TW) * 100 * (g.d.a === 'c' ? 2 : 1), 18, 100); g.w = Math.round(w); g.t.dataset.w = g.w; M.page.fitPic(g.t); }
          else { const a = ((g.d.rot || 0) * Math.PI) / 180, w = clamp(g.d.w - (dx * Math.cos(a) + dy * Math.sin(a)), 70, 480); g.w = Math.round(w); g.nx = g.d.x + (g.d.w - g.w); if (g.d.k === 'note') { g.hh = Math.round(clamp((g.d.hh || 130) + dy * Math.cos(a) - dx * Math.sin(a), 70, 560)); g.t.style.setProperty('--hh', g.hh + 'px'); } put(g.t, { ...g.d, w: g.w, x: g.nx }); }
        } else { let a = (g.d.rot || 0) + ((Math.atan2(e.clientY - g.c[1], e.clientX - g.c[0]) - g.a0) * 180) / Math.PI; a = ((a + 540) % 360) - 180; for (const s of [0, 90, -90, 180, -180]) if (Math.abs(a - s) < 3) a = s; g.rot = +a.toFixed(1); put(g.t, { ...g.d, rot: g.rot }); }
      });
      const up = (e) => {
        if (wait && e.pointerId === wait.id) { const w = wait; wait = null; if (e.type === 'pointerup' && w.t.isConnected) { O.pick(w.t); then = () => w.nt && O.write(w.t); } return; }
        if (!g || e.pointerId !== g.id) return; const k = g; g = null; document.body.classList.remove('grabbing');
        if (!k.on) { if (k.nt) e.pointerType === 'touch' ? (then = () => O.write(k.t)) : O.write(k.t); return; }
        if (k.mode === 'sz') { O.change(k.d.flow ? { w: k.w } : k.d.k === 'note' ? { w: k.w, x: k.nx, hh: k.hh } : { w: k.w, x: k.nx }); return; }
        if (k.mode === 'ro') { O.change({ rot: k.rot }); return; }
        const [px, py] = at(e), o = { ...k.o }; k.t.remove();
        /* فوق أي صفحة طاحت؟ */
        const cx = k.o.x + (px - k.p0[0]) + k.off + o.w / 2, side = S().single ? (k.off < 300 ? 1 : 0) : cx < 529 ? 1 : 0, pg = S().slot(side).firstElementChild, ok = pg && +pg.dataset.i >= 0 ? pg : k.pg;
        o.x = Math.round(clamp(k.o.x + (px - k.p0[0]) + k.off - pageX(ok), -o.w * 0.4, G.W - o.w * 0.6)); o.y = Math.round(clamp(k.o.y + (py - k.p0[1]), -10, G.H - 60));
        delete o.flow; delete o.a; const src = page(k.pg), dst = page(ok), ed = $('.ed', k.pg);
        cur = null;
        run([src.id, dst.id], () => {
          if (k.from) { k.from.remove(); M.editor.tidy(ed); M.editor.save(k.pg); dst.objs = [...dst.objs, o]; }
          else { src.objs = src.objs.filter((x) => x.id !== o.id); dst.objs = [...dst.objs.filter((x) => x.id !== o.id), o]; }
          M.store.page(src); if (dst !== src) M.store.page(dst);
        });
        O.repaint(src.id); if (dst !== src) O.repaint(dst.id); O.pick($(`.ob[data-id="${o.id}"]`, ok));
      };
      root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up);
      /* لمسة على صورة أو ورقة: تختارها بس، وما تفتح لوحة المفاتيح على النص اللي تحتها */
      root.addEventListener('touchend', (e) => { if (!then) return; const f = then; then = null; e.preventDefault(); f(); });
      root.addEventListener('dblclick', (e) => { const t = e.target.closest('.ob.pic, .ed figure.pic'); if (t) { O.pick(t); O.zoom(); } });
      root.addEventListener('focusout', (e) => { const t = e.target.closest && e.target.closest('.nt'); if (!t) return; t.contentEditable = 'false'; noteSave(t); });
      root.addEventListener('input', (e) => { const t = e.target.closest('.nt'); if (t) M.emit('edited'); });
      root.addEventListener('paste', (e) => { const t = e.target.closest('.nt'); if (t) { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); } });
      M.on('settle', () => { const t = document.activeElement; if (t && t.classList.contains('nt')) noteSave(t); });
      M.on('spread', () => { if (cur && !cur.el.isConnected) O.pick(null); });
      M.on('book-closing', () => O.pick(null));
    },
  });
  function noteSave(t) { const e = t.closest('.ob'), pg = pageOf(e), p = M.S.pages[pg.dataset.pid], o = p && p.objs.find((x) => x.id === e.dataset.id), v = t.innerText.replace(/\n$/, ''); if (o && (o.x$ || '') !== v) { run([p.id], () => { p.objs = p.objs.map((x) => (x === o ? { ...o, x$: v } : x)); M.store.page(p); }); } }
  const pageX = (pg) => (pg.classList.contains('pg-r') ? 529 : 9);
  /* مكان الصورة اللي داخل النص بالنسبة للصفحة */
  function geom(f) { const pg = pageOf(f), k = scale(), a = $('.print', f).getBoundingClientRect(), b = pg.getBoundingClientRect(), d = f.dataset, w = parseFloat(f.style.getPropertyValue('--w')); return { id: M.uid(), k: 'pic', m: d.m, u: d.u, r: +d.r || 1.4, w: Math.round(w), x: Math.round(((a.left + a.right) / 2 - b.left) / k - w / 2), y: Math.round((a.top - b.top) / k), rot: M.tilt(d.m || d.u), cap: d.cap || '', tape: d.t === '0' ? 0 : 1 }; }
  function lift(f) { const o = geom(f), pg = pageOf(f); O.pick(null); M.editor.edit(() => f.remove(), $('.ed', pg)); return o; }
  function land(e) { if (e && !M.still()) e.animate([{ scale: 1.5, opacity: 0, rotate: '9deg' }, { scale: 1, opacity: 1, rotate: '0deg' }], { duration: 340, easing: 'cubic-bezier(.3,1.35,.5,1)' }); }
}

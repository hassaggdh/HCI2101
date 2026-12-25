/* =========================================================
   ui.js — رسائل، قوائم، نوافذ
   ========================================================= */
'use strict';
{
  const { h, $, $$, clamp } = M;
  let toastT = 0;

  M.toast = (text, ms = 3200, act) => {
    let t = $('#toast'); if (!t) { t = h('div', { id: 'toast', role: 'status', 'aria-live': 'polite' }); document.body.append(t); }
    clearTimeout(toastT); t.replaceChildren(h('span', text)); if (act) t.append(h('button', { type: 'button', onclick: () => { t.classList.remove('on'); act.fn(); } }, act.label));
    t.classList.add('on'); toastT = setTimeout(() => t.classList.remove('on'), ms);
  };
  /* زر الرسالة يخص المكان اللي طلعت فيه، فلو انتقلت للدفتر أو طلعت من الكتاب تختفي */
  for (const n of ['book-open', 'ws-closing']) M.on(n, () => { const t = $('#toast.on'); if (t && $('button', t)) t.classList.remove('on'); });

  /* على الجوال النوافذ والقوائم تطلع من تحت، وتنسحب بالإصبع لتحت وتنقفل. grip المكان اللي تمسكه */
  M.pull = (el, grip, close) => {
    let g = null; const set = (y, ms) => { el.style.transition = ms ? `transform ${ms}ms cubic-bezier(.22,.8,.24,1)` : 'none'; el.style.transform = y ? `translateY(${y}px)` : ''; };
    grip.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' || !M.screen.phone() || g || e.target.closest('button,input,textarea,select')) return; g = { id: e.pointerId, y: e.clientY, t: e.timeStamp, d: 0 }; try { grip.setPointerCapture(e.pointerId); } catch { /* */ } el.style.animation = 'none'; });
    grip.addEventListener('pointermove', (e) => { if (!g || e.pointerId !== g.id) return; g.d = Math.max(0, e.clientY - g.y); set(g.d); });
    const up = (e) => { if (!g || e.pointerId !== g.id) return; const { d, t } = g; g = null; const go = e.type === 'pointerup' && (d > 110 || (d > 26 && d / Math.max(1, e.timeStamp - t) > 0.45)); set(go ? el.offsetHeight + 40 : 0, 200); setTimeout(() => { if (go) close(); if (!g) { el.style.transition = el.style.transform = ''; if (!go) el.style.animation = 'none'; } }, go ? 170 : 210); };
    grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
  };
  const grip = () => h('i.grip', { 'aria-hidden': 'true' });

  /* نافذة فوق الصفحة. ترجع عنصر dialog، وتنقفل بـ Esc أو الضغط برا */
  M.sheet = (body, { title, cls = '', wide, onclose, label } = {}) => {
    const d = h('dialog.sheet' + (cls ? '.' + cls : '') + (wide ? '.wide' : ''), { 'aria-label': title || label || '' });
    const gr = grip(); let hd = null; d.append(gr);
    if (title) d.append((hd = h('header.sh-h', h('h2', title), h('button.icb', { type: 'button', 'aria-label': 'إغلاق', html: M.ic('x', 20), onclick: () => d.close() }))));
    d.append(h('div.sh-b', body)); document.body.append(d); for (const x of [gr, hd]) if (x) M.pull(d, x, () => d.close());
    let down = false; d.addEventListener('pointerdown', (e) => (down = e.target === d)); d.addEventListener('click', (e) => { if (e.target === d && down) d.close(); });
    d.addEventListener('close', () => { onclose && onclose(d.returnValue); d.remove(); });
    d.showModal(); return d;
  };
  M.dialog = ({ title, text, ok = 'تمام', no = 'إلغاء', danger, input, max = 60 }) => new Promise((res) => {
    let val = false; const f = input != null ? h('input.in', { type: 'text', value: input, maxLength: max, dir: 'auto', id: 'dlg-in', 'aria-label': title }) : null;
    const form = h('form', { onsubmit: (e) => { e.preventDefault(); val = f ? f.value.trim() : true; d.close(); } }, h('h2', title), text ? h('p', text) : null, f, h('div.acts', h('button.btn' + (danger ? '.danger' : '.p'), { type: 'submit' }, ok), no ? h('button.btn.q', { type: 'button', onclick: () => d.close() }, no) : null));
    const d = M.sheet(form, { cls: 'small', label: title, onclose: () => res(val) }); if (f) { f.focus(); f.select(); } else $('.acts button', form).focus();
  });

  /* قائمة صغيرة جنب زر. items: { ic, label, fn, danger, on, el } أو '-' */
  let open = null;
  M.menuClose = () => { if (open) { const o = open; open = null; o.off(); o.el.remove(); if (o.back) o.back.remove(); if (o.at) o.at.setAttribute('aria-expanded', 'false'); } };
  /* الضغط على القائمة ما يسحب المؤشر من الدرس، فلوحة المفاتيح تبقى على حالها */
  const calm = (e) => { if (!e.target.closest('input,textarea')) e.preventDefault(); };
  M.menu = (at, items, { x, y, cls, title } = {}) => {
    const again = open && open.at === at; M.menuClose(); if (again && at) return null;
    const m = h('div.menu' + (cls ? '.' + cls : ''), { role: 'menu' }), low = M.screen.phone(), back = low ? h('div.mn-bg') : null;
    m.addEventListener('mousedown', calm); if (low) { const g = grip(); m.append(g); M.pull(m, g, M.menuClose); if (title) m.append(h('p.mn-t', { dir: 'auto' }, title)); /* تنقفل بعد ما تكمل اللمسة، عشان ما توصل للي تحتها */ back.addEventListener('mousedown', calm); back.addEventListener('click', () => M.menuClose()); back.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false }); }
    for (const it of items) {
      if (!it) continue; if (it === '-') { m.append(h('hr')); continue; } if (it.el) { m.append(it.el); continue; }
      m.append(h('button' + (it.danger ? '.danger' : ''), { type: 'button', role: 'menuitem', 'aria-current': it.on ? 'true' : null, onclick: () => { M.menuClose(); it.fn(); } }, it.dot ? h('i.dot', { style: { background: it.dot } }) : it.ic ? h('i', { html: M.ic(it.ic, 20) }) : null, h('span', it.label), it.key ? h('kbd', it.key) : null));
    }
    if (low) { m.classList.add('low'); document.body.append(back, m); }
    else {
      document.body.append(m); const r = at ? at.getBoundingClientRect() : { left: x, right: x, top: y, bottom: y }, b = m.getBoundingClientRect(), V = M.screen;
      m.style.left = clamp(at ? (r.left + r.right) / 2 > innerWidth / 2 ? r.right - b.width : r.left : x - b.width / 2, 10, innerWidth - b.width - 10) + 'px';
      m.style.top = (r.bottom + 8 + b.height > V.low - 8 ? Math.max(V.top + 8, r.top - b.height - 8) : r.bottom + 8) + 'px';
    }
    open = { el: m, at, back, was: document.activeElement, off: M.onBack(M.menuClose) }; if (at) at.setAttribute('aria-expanded', 'true');
    const f = $('button,input', m); if (f && matchMedia('(hover:hover)').matches) f.focus({ preventScroll: true });
    m.addEventListener('keydown', (e) => { if (e.target.matches('input,textarea')) return; const L = $$('button', m), i = L.indexOf(document.activeElement); if (e.key === 'ArrowDown') { e.preventDefault(); L[(i + 1) % L.length].focus(); } if (e.key === 'ArrowUp') { e.preventDefault(); L[(i - 1 + L.length) % L.length].focus(); } });
    return m;
  };
  addEventListener('pointerdown', (e) => { if (open && e.target !== open.back && !open.el.contains(e.target) && !(open.at && open.at.contains(e.target))) M.menuClose(); }, true);
  addEventListener('keydown', (e) => { if (open && e.key === 'Escape') { e.stopPropagation(); const { at, was } = open; M.menuClose(); const a = was && was.isConnected && was !== document.body ? was : at; if (a) a.focus({ preventScroll: true }); } }, true);
  /* لوحة المفاتيح تقصّر الشاشة، وهذا ما يقفل القائمة. اللي يقفلها تغيّر العرض */
  let wide = innerWidth; addEventListener('resize', () => { if (innerWidth !== wide || !M.screen.finger) M.menuClose(); wide = innerWidth; });
}

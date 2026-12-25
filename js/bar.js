/* =========================================================
   bar.js — أدوات الكتابة بواجهة الدروس:
   شريط التنسيق، والفقاعة فوق الكلام المحدد، وقائمة «/»، وأدوات الصورة
   ========================================================= */
'use strict';
{
  const { $, $$, h, clamp } = M, E = M.editor;
  const NOTE = { def: ['bulb', 'تعريف'], law: ['law', 'قانون'], ex: ['pencil', 'مثال'], warn: ['warn', 'تنبيه'] };
  const COLORS = [['', 'حبر', 'var(--ink)'], ['c-red', 'أحمر', 'var(--c-red)'], ['c-org', 'برتقالي', 'var(--c-org)'], ['c-grn', 'أخضر', 'var(--c-grn)'], ['c-blu', 'أزرق', 'var(--c-blu)'], ['c-pur', 'بنفسجي', 'var(--c-pur)']];
  const BLOCK = { p: 'نص عادي', h1: 'عنوان كبير', h2: 'عنوان فرعي', ul: 'نقاط', ol: 'ترقيم', todo: 'مهام', blockquote: 'اقتباس', pre: 'كود', td: 'جدول', th: 'جدول' };
  let bar, bub, rb, sel = null, sl = null, pic = null, down = false;

  const X = (M.bar = {
    NOTE,
    /* كل شي ينضاف للدرس. نفس القائمة لزر الإضافة وللـ«/» */
    list: [
      { ic: 'h1', t: 'عنوان كبير', k: 'h1 title', key: '#', fn: () => E.run('block', 'h1') }, { ic: 'h2', t: 'عنوان فرعي', k: 'h2 subtitle', key: '##', fn: () => E.run('block', 'h2') },
      { ic: 'bullets', t: 'نقاط', k: 'list bullets قائمة', key: '-', fn: () => E.run('list', 'ul') }, { ic: 'numbers', t: 'ترقيم', k: 'numbers قائمة ارقام', key: '1.', fn: () => E.run('list', 'ol') }, { ic: 'check', t: 'مهمة', k: 'todo task واجب', key: '[]', fn: () => E.run('list', 'todo') },
      ...Object.entries(NOTE).map(([v, [ic, t]]) => ({ ic, t, k: v + ' note', fn: () => E.run('note', v) })),
      { ic: 'table', t: 'جدول', k: 'table مقارنة', fn: () => E.block('<table><tbody><tr><th><br></th><th><br></th><th><br></th></tr><tr><td><br></td><td><br></td><td><br></td></tr><tr><td><br></td><td><br></td><td><br></td></tr></tbody></table>') },
      { ic: 'code', t: 'كود', k: 'code برمجة', key: '```', fn: () => E.run('block', 'pre') }, { ic: 'image', t: 'صورة', k: 'image photo', fn: () => M.tools.photo() }, { ic: 'mic', t: 'تسجيل صوت', k: 'record voice محاضرة', fn: () => M.voice.toggle() },
      { ic: 'quote', t: 'اقتباس', k: 'quote', key: '>', fn: () => E.run('block', 'blockquote') },
    ],
    setup() {
      bar = $('#w-bar'); bub = h('div.bub', { role: 'toolbar', 'aria-label': 'على الكلام المحدد', hidden: true }); $('#ws').append(bub);
      const b = (c, v, ic, label, cls = '') => h('button.ib' + cls, { type: 'button', data: { c, v }, title: label, 'aria-label': label.replace(/ \(.*/, ''), html: M.ic(ic, 20) }), lab = (c, ic, t, label, more) => h('button.ib.tx', { type: 'button', data: { c, v: '' }, title: label, 'aria-label': label }, h('i', { html: M.ic(ic, 20) }), h('span', t), more ? h('i.dn', { html: M.ic('chevron', 14) }) : null), gap = () => h('i.sp');
      bar.append(h('button.ib.tx.bt', { type: 'button', data: { c: 'kind', v: '' }, title: 'نوع السطر', 'aria-label': 'نوع السطر' }, h('span', 'نص عادي'), h('i.dn', { html: M.ic('chevron', 14) })), gap(),
        b('bold', '', 'bold', 'عريض (Ctrl B)'), b('underline', '', 'under', 'تحته خط (Ctrl U)'), b('aa', '', 'abc', 'اللون والحجم'), b('hlm', '', 'hl', 'حدّد المهم', '.nar'), lab('tr', 'translate', 'ترجم', 'ترجم المحدد أو الدرس كله'), gap(),
        b('list', 'ul', 'bullets', 'نقاط (- ومسافة)'), b('list', 'ol', 'numbers', 'ترقيم (1. ومسافة)'), b('list', 'todo', 'check', 'مهمة ([] ومسافة)'), b('notes', '', 'callout', 'تعريف، قانون، مثال، تنبيه'), lab('ins', 'insert', 'إضافة', 'إضافة: صورة، جدول، كود، قالب (/)', true), gap(),
        lab('rec', 'mic', 'تسجيل', 'سجّل المحاضرة، وكل سطر تكتبه ينربط بوقته'), b('dict', '', 'dictate', 'إملاء: تتكلم ويكتب'), b('read', '', 'speak', 'اقرأ لي'), h('span.tt', { hidden: true }, h('i.sp'), ...[['row', 'صف'], ['col', 'عمود'], ['delrow', 'حذف الصف']].map(([c, t]) => h('button.ib.tx', { type: 'button', data: { c, v: '' } }, (c === 'delrow' ? '' : '+ ') + t))));
      /* الجوال: زر ينزّل لوحة المفاتيح، ثابت بطرف الشريط. وشريط القراءة بأزراره الخمسة */
      const kd = h('button.ib.kbd', { type: 'button', data: { c: 'done' }, 'aria-label': 'خلصت كتابة، نزّل لوحة المفاتيح', html: M.ic('kbdown', 25) }); bar.append(h('i.end')); bar.after(kd);
      rb = $('#w-rb'); rb.append(...[['write', 'pencil', 'اكتب'], ['tr', 'translate', 'ترجم'], ['read', 'speak', 'اسمع'], ['rec', 'mic', 'سجّل'], ['side', 'hl', 'المهم']].map(([c, ic, t]) => h('button', { type: 'button', data: { c } }, h('i', { html: M.ic(ic, 23) }), h('span', t)))); rb.addEventListener('click', act);
      const HL = M.MARKS; bub.append(...Object.entries(HL).map(([k, [t, c]]) => h('button.hb', { type: 'button', data: { c: 'hl', v: 'h-' + k }, title: t, 'aria-label': 'حدّده: ' + t, style: { '--c': c } })), gap(), b('bold', '', 'bold', 'عريض'), b('hid', 'hid', 'tape', 'غطِّها للمراجعة (Ctrl Shift K)'), gap(), lab('tr', 'translate', 'ترجم', 'ترجم المحدد'), b('word', '', 'plus', 'أضفها لكلماتي'), b('say', '', 'speak', 'انطقها'));
      $('.ib[data-c=word]', bub).append(h('span', 'كلماتي')); $('.ib[data-c=word]', bub).classList.add('tx');

      for (const e of [bar, bub, kd]) { for (const n of ['pointerdown', 'mousedown']) e.addEventListener(n, (x) => { if (!x.target.closest('input')) x.preventDefault(); }); e.addEventListener('click', act); }
      M.on('sel', (s) => { if (!M.ws.book) return; sel = s; sync(); place(); }); M.on('ws-scroll', () => { place(); picPlace(); }); M.on('ws-closing', shut); M.on('lesson', shut);
      const doc = M.ws.doc; doc.addEventListener('pointerdown', () => { down = true; bub.hidden = true; }); for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => { if (!down) return; down = false; setTimeout(place, 10); });
      M.on('voice', (on) => { const r = $('[data-c=rec]', bar); r.classList.toggle('on', on); $('span', r).textContent = on ? M.clock(0) : 'تسجيل'; $('i', r).innerHTML = M.ic(on ? 'stopf' : 'mic', 20); const q = $('[data-c=rec]', rb); q.classList.toggle('on', on); $('span', q).textContent = on ? M.clock(0) : 'سجّل'; $('i', q).innerHTML = M.ic(on ? 'stopf' : 'mic', 23); M.ws.el.classList.toggle('rec', on); }); M.on('voice-tick', ({ t }) => { for (const x of [bar, rb]) $('[data-c=rec] span', x).textContent = t; });
      M.on('dictate', (on) => $('[data-c=dict]', bar).classList.toggle('on', on)); M.on('reading', (on) => { const r = $('[data-c=read]', bar); r.classList.toggle('on', on); r.innerHTML = M.ic(on ? 'stopf' : 'speak', 20); const q = $('[data-c=read]', rb); q.classList.toggle('on', on); $('span', q).textContent = on ? 'وقّف' : 'اسمع'; $('i', q).innerHTML = M.ic(on ? 'stopf' : 'speak', 23); });

      M.on('doc-now', slash); doc.addEventListener('keydown', keys, true); doc.addEventListener('focusout', () => setTimeout(() => { if (sl && !sl.el.contains(document.activeElement)) slashOff(); }, 120));
      pics(doc);
    },
  });

  function sync() {
    const s = sel || {}; $('.bt span', bar).textContent = s.note && s.note !== 'q' ? NOTE[s.note][1] : BLOCK[s.block] || BLOCK.p;
    const on = { bold: s.bold, underline: s.underline, aa: s.pen || s.size || s.strikeThrough || s.center, hlm: s.hl, notes: s.note && s.note !== 'q' };
    for (const x of $$('[data-c]', bar)) { const { c, v } = x.dataset, k = c === 'list' ? s.block === v : c in on ? !!on[c] : null; if (k != null) x.setAttribute('aria-pressed', String(k)); }
    for (const x of $$('[data-c]', bub)) { const { c, v } = x.dataset, k = c === 'hl' ? s.hl === v : c === 'bold' ? !!s.bold : c === 'hid' ? !!s.hid : null; if (k != null) x.setAttribute('aria-pressed', String(k)); }
    $('.tt', bar).hidden = !s.table;
  }
  /* الفقاعة فوق التحديد. باللمس تنزل مكان شريط التنسيق تحت، عشان ما تزاحم قائمة النظام */
  function place() {
    const s = getSelection(), ed = M.ws.ed, touch = M.screen.finger, ok = ed && sel && (touch || !down) && !sl && !M.tr.open && !M.panel.pen && s.rangeCount && !s.isCollapsed && ed.contains(s.anchorNode) && s.toString().trim();
    bub.classList.toggle('btm', touch); if (!ok) { bub.hidden = true; return; } if (touch) { bub.style.left = bub.style.top = ''; if (bub.hidden) { bub.hidden = false; bub.scrollLeft = 0; } return; }
    const L = [...s.getRangeAt(0).getClientRects()].filter((r) => r.width > 1), q = M.ws.scr.getBoundingClientRect(); if (!L.length) { bub.hidden = true; return; }
    bub.hidden = false; const b = bub.getBoundingClientRect(), a = L[0], z = L[L.length - 1], top = a.top - b.height - 9 > q.top + 4 ? a.top - b.height - 9 : z.bottom + 9, mid = Math.min(...L.slice(0, 1).map((r) => r.left)) + a.width / 2;
    if (top > q.bottom - 20 || z.bottom < q.top) { bub.hidden = true; return; }
    bub.style.left = clamp(mid - b.width / 2, 8, innerWidth - b.width - 8) + 'px'; bub.style.top = top + 'px';
  }
  function shut() { bub.hidden = true; slashOff(); picOff(); sel = null; sync(); }

  function act(e) {
    const t = e.target.closest('[data-c]'); if (!t) return; const { c, v } = t.dataset, has = () => { const s = getSelection(), ed = M.ws.ed; return ed && !s.isCollapsed && ed.contains(s.anchorNode) ? s.toString().trim() : ''; };
    if (['bold', 'underline', 'strikeThrough', 'list', 'hid', 'row', 'col', 'delrow'].includes(c)) return E.run(c, v);
    if (c === 'hl') return E.run('hl', v);
    if (c === 'done') return M.screen.hide(); if (c === 'side') return M.panel.open();
    if (c === 'write') { const ed = M.ws.ed; if (!ed) return; if (document.activeElement === ed) ed.blur(); M.ws.write(); return M.caret.edge(ed, true), M.ws.view(true); }
    /* القائمة تاخذ المؤشر من النص، فنحفظ نوع السطر قبل ما تنفتح */
    if (c === 'kind') { const now = (sel && sel.block) || 'p'; return M.menu(t, ['p', 'h1', 'h2', 'blockquote', 'pre'].map((k) => ({ ic: { p: 'para', h1: 'h1', h2: 'h2', blockquote: 'quote', pre: 'code' }[k], label: BLOCK[k], on: now === k, fn: () => { if (k === now) return; if (k !== 'p') return E.run('block', k); E.run(/^(ul|ol|todo)$/.test(now) ? 'list' : 'block', now); } }))); }
    if (c === 'aa') { const s = sel || {}; return M.menu(t, [{ el: h('div.mn-c.pal', COLORS.map(([k, l, x]) => h('button', { type: 'button', title: l, 'aria-label': l, 'aria-pressed': String((s.pen || '') === k), style: { '--c': x }, onclick: () => { M.menuClose(); E.run('pen', k); } }))) }, { el: h('div.sg.st3', [['z1', 'صغير'], ['', 'عادي'], ['z3', 'كبير'], ['z4', 'ضخم']].map(([z, l]) => h('button', { type: 'button', 'aria-pressed': String((s.size || '') === z), onclick: () => { M.menuClose(); E.run('size', z); } }, l))) }, '-', { ic: 'strike', label: 'مشطوب', on: s.strikeThrough, fn: () => E.run('strikeThrough') }, { ic: 'center', label: 'توسيط السطر', on: s.center, fn: () => E.run('center') }, { ic: 'link', label: 'رابط', fn: link }]); }
    if (c === 'hlm') return M.menu(t, [...Object.entries(M.MARKS).map(([k, [l, x]]) => ({ dot: x, label: l, on: sel && sel.hl === 'h-' + k, fn: () => E.run('hl', 'h-' + k) })), '-', { ic: 'tape', label: 'غطِّها للمراجعة', on: sel && sel.hid, fn: () => E.run('hid', 'hid') }, { ic: 'plus', label: 'أضفها لكلماتي', fn: () => M.words.fromSel() }]);
    if (c === 'notes') return M.menu(t, Object.entries(NOTE).map(([k, [ic, l]]) => ({ ic, label: l, on: sel && sel.note === k, fn: () => E.run('note', k) })));
    if (c === 'ins') return M.menu(t, [...['image', 'table', 'mic', 'code', 'quote'].map((k) => X.list.find((x) => x.ic === k)).map((x) => ({ ic: x.ic, label: x.t, key: x.key, fn: x.fn })), { ic: 'link', label: 'رابط', fn: link }, '-', ...Object.entries(M.TEMPLATES).filter(([k]) => k !== 'compare').map(([k, x]) => ({ ic: 'pagep', label: 'قالب: ' + x.name, fn: () => E.template(k) }))]);
    if (c === 'rec') return M.voice.toggle(); if (c === 'dict') return M.dictate.toggle(t); if (c === 'say') return M.say(has());
    if (c === 'read') return M.reader.toggle(has()); if (c === 'word') return M.words.fromSel();
    if (c === 'tr') { const q = has(); if (!q) return M.tr.menu(t); M.tr.card(q); return place(); }
  }
  /* رابط: لو فيه كلام محدد يصير هو الرابط، وإلا ينكتب العنوان نفسه */
  async function link() {
    const ed = E.target(), r = getSelection().rangeCount && getSelection().getRangeAt(0).cloneRange(); let u = await M.dialog({ title: 'رابط', text: 'الصق عنوان الصفحة هنا.', input: '', ok: 'أضفه', max: 600 }); if (!u) return; if (!/^(https?:|mailto:)/i.test(u)) u = 'https://' + u;
    ed.focus({ preventScroll: true }); if (r) { getSelection().removeAllRanges(); getSelection().addRange(r); }
    E.edit(() => { if (getSelection().isCollapsed) { const a = h('a', { href: u }, u.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')); const q = getSelection().getRangeAt(0); q.insertNode(a); q.setStartAfter(a); q.collapse(true); getSelection().removeAllRanges(); getSelection().addRange(q); } else document.execCommand('createLink', false, u); }, ed);
  }
  X.link = link;

  /* ---------- قائمة «/» ---------- */
  function slash(e) {
    if (e && !/^(insertText|insertCompositionText|deleteContentBackward)$/.test(e.inputType || '')) { if (sl) slashOff(); return; }
    const ed = M.ws.ed, b = ed && document.activeElement === ed && M.caret.before(ed), m = b && b.line.tagName !== 'PRE' && /^[/\u060c]([\p{L}\p{N}]{0,12})$/u.exec(b.text); if (!m || (m[0][0] !== '/')) return slashOff();
    const q = M.norm(m[1]), L = X.list.filter((x) => !q || M.norm(x.t + ' ' + x.k).split(' ').some((w) => w.startsWith(q))); if (!L.length) return slashOff();
    if (!sl) { sl = { el: h('div.menu.slash', { role: 'listbox', 'aria-label': 'إضافة' }), i: 0 }; document.body.append(sl.el); for (const n of ['pointerdown', 'mousedown']) sl.el.addEventListener(n, (x) => x.preventDefault()); }
    if (sl.q !== q) sl.i = 0; sl.q = q; sl.L = L; sl.el.replaceChildren(...L.map((x, i) => h('button', { type: 'button', role: 'option', 'aria-selected': String(i === sl.i), onclick: () => pickSlash(x) }, h('i', { html: M.ic(x.ic, 20) }), h('span', x.t), x.key ? h('kbd', x.key) : null)));
    const r = M.caret.rect(), z = sl.el.getBoundingClientRect(); if (r) { sl.el.style.left = clamp(r.left - z.width + 14, 8, innerWidth - z.width - 8) + 'px'; sl.el.style.top = (r.bottom + z.height + 12 > innerHeight ? Math.max(8, r.top - z.height - 8) : r.bottom + 8) + 'px'; }
    bub.hidden = true;
  }
  function slashOff() { if (sl) sl.el.remove(); sl = null; }
  function pickSlash(x) { const ed = M.ws.ed, b = M.caret.before(ed); slashOff(); if (!b) return; E.edit(() => { b.range.deleteContents(); if (!b.line.textContent) { b.line.replaceChildren(h('br')); const r = document.createRange(); r.setStart(b.line, 0); r.collapse(true); getSelection().removeAllRanges(); getSelection().addRange(r); } }, ed); x.fn(); }
  function keys(e) {
    if (!sl) return; const n = sl.L.length;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); sl.i = (sl.i + (e.key === 'ArrowDown' ? 1 : -1) + n) % n; $$('button', sl.el).forEach((b, i) => { b.setAttribute('aria-selected', String(i === sl.i)); if (i === sl.i) b.scrollIntoView({ block: 'nearest' }); }); }
    else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); pickSlash(sl.L[sl.i]); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); slashOff(); }
  }

  /* ---------- أدوات الصورة داخل الدرس ---------- */
  const picOff = () => { if (pic) { pic.f.classList.remove('sel'); $$('.hd', pic.f).forEach((x) => x.remove()); pic.el.remove(); } pic = null; };
  const picPlace = () => { if (!pic) return; if (!pic.f.isConnected) return picOff(); const r = $('.print', pic.f).getBoundingClientRect(), b = pic.el.getBoundingClientRect(), q = M.ws.scr.getBoundingClientRect(); pic.el.style.left = clamp(r.left + r.width / 2 - b.width / 2, 8, innerWidth - b.width - 8) + 'px'; pic.el.style.top = clamp(r.top - b.height - 10 > q.top ? r.top - b.height - 10 : r.top + 10, q.top + 4, innerHeight - b.height - 8) + 'px'; pic.el.style.visibility = r.bottom < q.top || r.top > q.bottom ? 'hidden' : ''; };
  function picOn(f) {
    if (pic && pic.f === f) return; picOff(); f.classList.add('sel'); const d = f.dataset, set = (o) => { E.edit(() => { for (const k in o) o[k] === '' || o[k] == null ? delete d[k] : (d[k] = String(o[k])); M.page.wet(M.ws.ed); }, M.ws.ed); $('.print', f).append(hd()); draw(); };
    const hd = () => h('i.hd.sz', { title: 'كبّر' }), b = (o, ic, l, on) => h('button.ib', { type: 'button', title: l, 'aria-label': l, 'aria-pressed': String(on), html: M.ic(ic, 20), onclick: () => set(o) });
    const el = h('div.bub.pc', { role: 'toolbar', 'aria-label': 'الصورة' }), draw = () => { const a = d.a || 'c', w = +d.w || 80; el.replaceChildren(b({ a: 'r', w: Math.min(w, 46) }, 'wrapr', 'يمين والكلام جنبها', a === 'r'), b({ a: '', w: Math.max(w, 60) }, 'wrapc', 'بوسط السطر', a === 'c'), b({ a: 'l', w: Math.min(w, 46) }, 'wrapl', 'يسار والكلام جنبها', a === 'l'), h('i.sp'), h('button.ib.tx', { type: 'button', onclick: () => M.obj.view({ m: d.m, u: d.u, cap: d.cap }, $('.print', f), (cap) => set({ cap })) }, 'كبّرها واكتب وصف'), h('button.ib', { type: 'button', title: 'حذف', 'aria-label': 'حذف الصورة', html: M.ic('trash', 20), onclick: () => { picOff(); E.edit(() => f.remove(), M.ws.ed); M.toast('انحذفت الصورة', 5000, { label: 'تراجع', fn: () => M.app.undo() }); } })); picPlace(); };
    for (const n of ['pointerdown', 'mousedown']) el.addEventListener(n, (x) => x.preventDefault()); $('#ws').append(el); pic = { f, el }; $('.print', f).append(hd()); draw();
  }
  function pics(doc) {
    doc.addEventListener('click', (e) => { const f = e.target.closest('.ed figure.pic'); f ? picOn(f) : picOff(); });
    doc.addEventListener('dblclick', (e) => { const f = e.target.closest('.ed figure.pic'); if (f) { const d = f.dataset; M.obj.view({ m: d.m, u: d.u, cap: d.cap }, $('.print', f), (cap) => E.edit(() => { cap ? (d.cap = cap) : delete d.cap; M.page.wet(M.ws.ed); }, M.ws.ed)); } });
    doc.addEventListener('pointerdown', (e) => {
      const z = e.target.closest('.hd.sz'); if (!z || !pic) return; e.preventDefault(); e.stopPropagation(); const f = pic.f, w0 = $('.print', f).getBoundingClientRect().width, W = M.ws.ed.clientWidth, k = f.dataset.a === 'r' || f.dataset.a === 'l' ? 1 : 2, sg = f.dataset.a === 'l' ? 1 : -1; let w = +f.dataset.w || 80;
      const mv = (x) => { w = Math.round(clamp(((w0 + sg * (x.clientX - e.clientX) * k) / W) * 100, 18, k === 1 ? 60 : 100)); f.dataset.w = w; M.page.fitPic(f); picPlace(); }, up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); const now = f.dataset.w; E.edit(() => { f.dataset.w = now; }, M.ws.ed); }; addEventListener('pointermove', mv); addEventListener('pointerup', up);
    }, true);
    doc.addEventListener('keydown', (e) => { if (pic && (e.key === 'Delete' || e.key === 'Backspace')) { const f = pic.f; e.preventDefault(); e.stopPropagation(); picOff(); E.edit(() => f.remove(), M.ws.ed); } else if (pic && e.key !== 'Shift' && e.key !== 'Control') picOff(); }, true);
  }
}

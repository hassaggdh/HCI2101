/* =========================================================
   tools.js — الأدوات اللي على طرف المكتب، ولوحة خصائص الأداة
   أداة: type كتابة · pen قلم · marker فسفوري · eraser ممحاة · tape شريط
   حركة فورية: note ورقة لاصقة · photo صورة · voice تسجيل
   ========================================================= */
'use strict';
{
  const { h, $, $$ } = M;
  const LIST = [
    ['type', 'كتابة', 'V', 'key'], ['pen', 'قلم', 'P', 'pen'], ['marker', 'فسفوري', 'H', 'marker'], ['eraser', 'ممحاة', 'E', 'eraser'], ['tape', 'شريط التغطية', 'T', 'tape'],
    ['note', 'ورقة لاصقة', 'N', 'sticky'], ['photo', 'صورة', 'I', 'photo'], ['voice', 'تسجيل صوت', 'R', 'cassette'],
  ];
  const PENS = [['ink', 'حبر', 'var(--ink)'], ['red', 'أحمر', 'var(--c-red)'], ['org', 'برتقالي', 'var(--c-org)'], ['grn', 'أخضر', 'var(--c-grn)'], ['blu', 'أزرق', 'var(--c-blu)'], ['pur', 'بنفسجي', 'var(--c-pur)']];
  const MARKS = [['y', 'أصفر'], ['g', 'أخضر'], ['b', 'أزرق'], ['p', 'وردي'], ['o', 'برتقالي']];
  let dock, insp, now = 'type', ctx = '', sel = null, last = null;

  const X = (M.tools = {
    get now() { return now; },
    opt: { pen: { c: 'ink', w: 2.4 }, marker: { c: 'y', w: 18 }, ...M.pref.get('pens', {}) },
    set(t) {
      if (t === 'note') return M.obj.note(X.noteColor); if (t === 'photo') return X.photo(); if (t === 'voice') return M.voice.toggle();
      if (M.review.on && t !== 'type') return;
      now = t; const el = M.stage.el; for (const [k] of LIST) el.classList.toggle('tool-' + k, k === t);
      if (t !== 'type') { M.obj.pick(null); if (t !== 'tape' && document.activeElement && M.stage.bk.contains(document.activeElement)) document.activeElement.blur(); }
      for (const b of $$('.tl', dock)) b.setAttribute('aria-pressed', String(b.dataset.t === t)); draw(true);
    },
    photo() { const f = $('#pick-img'); f.value = ''; const tgt = last; f.onchange = async () => { const L = [...f.files]; if (!L.length) return; X.set('type'); if (M.stage.book && tgt && tgt.isConnected) M.stage.focusPage(+tgt.dataset.i); for (const x of L) await M.editor.picture(x); }; f.click(); },
    noteColor: M.obj.NOTE[0],
    setup() {
      dock = $('#dock'); insp = $('#insp');
      LIST.forEach(([t, name, key, img], i) => {
        const long = ['pen', 'marker', 'eraser'].includes(t);
        const pic = h('span.tl-i', h('img', { src: `art/t-${img}.webp`, alt: '', draggable: false }), ['pen', 'marker'].includes(t) ? h('i.tl-c', { style: { '--m': `url(${new URL(`art/t-${img}-m.webp`, document.baseURI).href})` } }) : null, t === 'voice' ? h('b.tl-r') : null);
        dock.append(h('button.tl' + (long ? '.long' : ''), { type: 'button', data: { t }, 'aria-label': `${name} (${key})`, 'aria-pressed': i === 0 ? 'true' : i < 5 ? 'false' : null, onclick: () => X.set(t) }, pic, h('span.tl-n', name, h('kbd', key))));
        if (i === 4) dock.append(h('i.gap'));
      });
      /* الأزرار ما تسحب المؤشر من الصفحة */
      for (const e of [dock, insp]) { e.addEventListener('pointerdown', (x) => { if (!x.target.closest('input')) x.preventDefault(); }); e.addEventListener('mousedown', (x) => { if (!x.target.closest('input')) x.preventDefault(); }); }
      insp.addEventListener('click', act); insp.addEventListener('input', (e) => { const k = e.target.dataset.r; if (k) slide(k, +e.target.value, false); }); insp.addEventListener('change', (e) => { const k = e.target.dataset.r; if (k) slide(k, +e.target.value, true); if (e.target.dataset.cap != null) M.obj.change({ cap: e.target.value.trim() }); });
      M.on('sel', (s) => { if (!M.stage.book) return; sel = s; if (s) last = M.editor.page; draw(); }); M.on('obj', () => draw(true)); M.on('active', (i) => { last = M.stage.elOf(i); });
      M.on('typing', () => { if (now !== 'type' && now !== 'tape' && !X.hold) X.set('type'); });
      M.on('voice', (on) => { const b = $('.tl[data-t=voice]', dock); b.classList.toggle('on', on); $('.tl-n', b).firstChild.data = on ? 'وقّف التسجيل' : 'تسجيل صوت'; M.stage.el.classList.toggle('rec', on); }); M.on('voice-tick', ({ t, lv }) => { const r = $('.tl-r', dock); r.textContent = t; r.style.setProperty('--lv', Math.min(1, lv * 7).toFixed(2)); });
      /* الشريط: حدّد الكلام وتتغطى الكلمات */
      M.stage.bk.addEventListener('pointerup', () => { if (now === 'tape') setTimeout(() => { const s = getSelection(); if (!s.isCollapsed && s.toString().trim() && M.editor.ed()) { M.editor.run('hid', 'hid'); s.collapseToEnd(); } }, 0); });
      tint(); X.set('type');
    },
  });
  const tint = () => { const r = M.stage.el; const pc = { ink: '#22357c', red: '#d0312b', org: '#e07b17', grn: '#1d9a5b', blu: '#1a62d6', pur: '#8a3fd0' }, mc = { y: '#ffe13a', g: '#8ce880', b: '#80d4ff', p: '#ffa4ce', o: '#ffbe60' }; r.style.setProperty('--pen', pc[X.opt.pen.c]); r.style.setProperty('--mk', mc[X.opt.marker.c]); };
  const savePens = () => { M.pref.set('pens', { pen: X.opt.pen, marker: X.opt.marker }); tint(); };

  /* ---------- لوحة الخصائص ---------- */
  const b = (cmd, v, ic, label, on) => `<button type="button" class="ib" data-c="${cmd}" data-v="${v}" title="${label}" aria-label="${label}"${on == null ? '' : ` aria-pressed="${on}"`}>${ic}</button>`;
  const g = (t, inner, cls = '') => `<div class="ig ${cls}"><span class="il">${t}</span><div class="ir">${inner}</div></div>`;
  const dots = (cmd, list, cur) => list.map(([v, l, c]) => b(cmd, v, `<i class="dt" style="--c:${c}"></i>`, l, String(cur === v))).join('');
  const HLC = { y: '#ffe13a', g: '#8ce880', b: '#80d4ff', p: '#ffa4ce', o: '#ffbe60' };
  function view() {
    const o = M.obj.sel && M.obj.data(), I = (n) => M.ic(n, 20);
    if (o && o.k === 'pic') return ['pic', g('مكان الصورة', b('place', 'c', I('wrapc'), 'بوسط السطر', String(o.flow && o.a === 'c')) + b('place', 'r', I('wrapr'), 'يمين والكلام جنبها', String(o.flow && o.a === 'r')) + b('place', 'l', I('wrapl'), 'يسار والكلام جنبها', String(o.flow && o.a === 'l')) + b('place', 'free', I('free'), 'حرة فوق الصفحة', String(!o.flow))) + g('الحجم', `<input type="range" class="rg" data-r="w" min="${o.flow ? 18 : 80}" max="${o.flow ? 100 : 470}" value="${o.w}" aria-label="حجم الصورة">`) + g('الوصف', `<input type="text" class="in" id="obj-cap" data-cap value="${esc(o.cap || '')}" placeholder="تحت الصورة" maxlength="90" aria-label="وصف الصورة">`) + g('', `<button type="button" class="tb" data-c="tape" aria-pressed="${o.tape !== 0}">شريط لاصق</button><button type="button" class="tb" data-c="zoom">كبّرها</button>${o.flow ? '' : '<button type="button" class="tb" data-c="rot0">عدّلها</button>'}<button type="button" class="tb danger" data-c="del">حذف</button>`)];
    if (o && o.k === 'note') return ['note', g('لون الورقة', dots('nc', M.obj.NOTE.map((c) => [c, 'لون الورقة', c]), o.c)) + g('', '<button type="button" class="tb" data-c="front">قدّام</button><button type="button" class="tb" data-c="rot0">عدّلها</button><button type="button" class="tb danger" data-c="del">حذف</button>')];
    if (now === 'pen') return ['pen', g('لون الحبر', dots('pc', PENS, X.opt.pen.c)) + g('السُمك', [1.6, 2.4, 3.8, 6].map((w) => b('pw', w, `<i class="wd" style="--w:${w * 1.7}px"></i>`, 'سُمك ' + w, String(X.opt.pen.w === w))).join(''))];
    if (now === 'marker') return ['marker', g('لون الفسفوري', dots('mc', MARKS.map(([v, l]) => [v, l, HLC[v]]), X.opt.marker.c)) + g('العرض', [10, 18, 28].map((w) => b('mw', w, `<i class="wd" style="--w:${w * 0.7}px"></i>`, 'عرض ' + w, String(X.opt.marker.w === w))).join('')) + '<p class="ih">مرّره على كلام مكتوب ويتعدل على الكلمات لحاله.</p>'];
    if (now === 'eraser') return ['eraser', '<p class="ih">يمسح الخط كامل أول ما تلمسه، ويشيل الفسفوري من الكلام.</p>' + g('', '<button type="button" class="tb danger" data-c="wipe">امسح رسم الصفحة</button>')];
    if (now === 'tape') return ['tape', '<p class="ih">حدّد الكلمات اللي تبي تحفظها وتتغطى. حدّدها مرة ثانية وينشال الشريط.</p>' + g('', '<button type="button" class="tb p" data-c="review">ابدأ المراجعة</button>')];
    const s = sel || {}, P = (v) => String(s.block === v);
    return ['text' + (s.table ? 't' : ''), g('السطر', b('block', 'h1', I('h1'), 'عنوان (#)', P('h1')) + b('block', 'h2', I('h2'), 'عنوان فرعي (##)', P('h2')) + b('list', 'ul', I('bullets'), 'نقاط (-)', P('ul')) + b('list', 'ol', I('numbers'), 'ترقيم (1.)', P('ol')) + b('list', 'todo', I('check'), 'مهمة ([])', P('todo')) + b('block', 'blockquote', I('quote'), 'اقتباس (>)', P('blockquote')) + b('center', '', I('center'), 'توسيط', String(!!s.center)) + b('tpl', '', I('table'), 'قوالب وجدول'))
      + g('الكلام', b('bold', '', I('bold'), 'عريض', String(!!s.bold)) + b('underline', '', I('under'), 'تحته خط', String(!!s.underline)) + b('strikeThrough', '', I('strike'), 'مشطوب', String(!!s.strikeThrough)) + b('size', '', I('bigger'), 'حجم الخط', String(!!s.size)))
      + (s.table ? g('الجدول', '<button type="button" class="tb" data-c="row">+ صف</button><button type="button" class="tb" data-c="col">+ عمود</button><button type="button" class="tb" data-c="delrow">حذف الصف</button>') : '')
      + g('لون الكلام', dots('pen', PENS.map(([v, l, c]) => [v === 'ink' ? '' : 'c-' + v, l, c]), s.pen || ''))
      + g('فسفوري', dots('hl', MARKS.map(([v, l]) => ['h-' + v, l, HLC[v]]), s.hl) + b('hid', 'hid', '<i class="tp"></i>', 'غطِّ الكلمة للمراجعة', String(!!s.hid)))];
  }
  const esc = M.esc;
  function draw(force) {
    if (!insp) return; const [k, html] = view(); M.stage.el.classList.toggle('fmt', !k.startsWith('text') || !!sel);
    if (!force && k === ctx && k.startsWith('text')) { const t = h('div'); t.innerHTML = html; const A = $$('[data-c]', insp), B = $$('[data-c]', t); if (A.length === B.length) { A.forEach((x, i) => { const v = B[i].getAttribute('aria-pressed'); if (x.getAttribute('aria-pressed') !== v && v != null) x.setAttribute('aria-pressed', v); }); return; } }
    if (insp.contains(document.activeElement) && document.activeElement.matches('input') && k === ctx && !force) return;
    M.stage.el.classList.toggle('fmt', !k.startsWith('text') || !!sel); ctx = k; insp.dataset.x = k; const y = insp.scrollLeft; insp.innerHTML = html; insp.scrollLeft = y;
    const pg = M.stage.book && M.stage.shown()[0]; if (pg) insp.style.setProperty('--ink', '#22357c');
  }
  function slide(k, v, done) {
    const o = M.obj.data(); if (!o) return; const e = M.obj.sel.el;
    if (!done) { if (o.flow) { e.dataset.w = v; M.page.fitPic(e); } else { e.style.setProperty('--w', v + 'px'); } } else { if (o.flow) e.dataset.w = o.w; M.obj.change(o.flow ? { w: v } : { w: v, x: Math.round(o.x + (o.w - v) / 2) }); }
    void k;
  }
  function act(e) {
    const t = e.target.closest('[data-c]'); if (!t) return; const c = t.dataset.c, v = t.dataset.v;
    if (['bold', 'underline', 'strikeThrough', 'block', 'list', 'center', 'pen', 'hl', 'hid', 'row', 'col', 'delrow'].includes(c)) return M.editor.run(c, v);
    if (c === 'size') return M.menu(t, [['', 'عادي'], ['z1', 'صغير'], ['z3', 'كبير'], ['z4', 'ضخم']].map(([z, l]) => ({ label: l, on: (sel && sel.size) === z, fn: () => M.editor.run('size', z) })));
    if (c === 'tpl') return M.menu(t, Object.entries(M.TEMPLATES).map(([k, x]) => ({ ic: k === 'compare' ? 'table' : 'pagep', label: x.name, fn: () => M.editor.template(k) })));
    if (c === 'pc') { X.opt.pen.c = v; savePens(); draw(true); } if (c === 'pw') { X.opt.pen.w = +v; savePens(); draw(true); }
    if (c === 'mc') { X.opt.marker.c = v; savePens(); draw(true); } if (c === 'mw') { X.opt.marker.w = +v; savePens(); draw(true); }
    if (c === 'place') M.obj.place(v); if (c === 'tape') M.obj.change({ tape: M.obj.data().tape === 0 ? 1 : 0 }); if (c === 'zoom') M.obj.zoom(); if (c === 'rot0') M.obj.change({ rot: 0 }); if (c === 'del') M.obj.remove(); if (c === 'front') M.obj.front();
    if (c === 'nc') { X.noteColor = v; M.obj.change({ c: v }); }
    if (c === 'review') M.review.start();
    if (c === 'wipe') { const el = M.obj.target(), p = el && M.S.pages[el.dataset.pid]; if (p && p.ink.length) { M.hist.run(M.stage.book, [p.id], () => { p.ink = []; M.store.page(p); }); M.ink.fit(el); M.toast('انمسح رسم الصفحة', 5000, { label: 'تراجع', fn: () => M.app.undo() }); } }
  }
}

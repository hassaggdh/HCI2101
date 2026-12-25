/* =========================================================
   editor.js — الكتابة والتنسيق، نفس الأوامر بالمكانين:
   بالدفتر: كل صفحة محرر لحالها. لو امتلت، الزايد ينتقل للصفحة الجاية ومعه المؤشر.
   بواجهة الدروس (.doc): الدرس كله محرر واحد طويل، والحفظ والصفحات من شغل lesson.js.
   ========================================================= */
'use strict';
{
  const { $, $$, h, G } = M;
  const St = () => M.stage;
  const LINE = 'p,h1,h2,li,blockquote,pre,td,th', CAR = '\u2060';   // CAR علامة مكان المؤشر، حرف ما ينشاف
  const PEN = ['c-red', 'c-org', 'c-grn', 'c-blu', 'c-pur'], HL = ['h-y', 'h-g', 'h-b', 'h-p', 'h-o'], SZ = ['z1', 'z3', 'z4'];
  const GROUP = { pen: PEN, hl: HL, size: SZ, hid: ['hid'] };
  let cur = null, timer = 0, composing = false, lastRange = null, own$ = false;   // own$: الأمر من عندنا، مو من الكيبورد

  const pageOf = (n) => (n && (n.nodeType === 1 ? n : n.parentElement))?.closest('.stage .slot .pg, .ws .doc');
  const edOf = (n) => (n && (n.nodeType === 1 ? n : n.parentElement))?.closest('.stage .slot .ed, .ws .doc .ed');
  const long = (el) => !!el && el.classList.contains('doc');
  const sel = () => getSelection();
  const inEd = () => { const s = sel(); return s.rangeCount ? edOf(s.anchorNode) : null; };
  const lineOf = (n, ed) => { const e = (n.nodeType === 1 ? n : n.parentElement).closest(LINE); return e && ed.contains(e) ? e : null; };
  const book = () => St().book || M.ws.book;

  /* ---------- المؤشر ---------- */
  const C = (M.caret = {
    CAR,
    put(ed) { const s = sel(); if (!s.rangeCount || !ed.contains(s.focusNode)) return false; const r = document.createRange(); r.setStart(s.focusNode, s.focusOffset); r.insertNode(document.createTextNode(CAR)); return true; },
    /* يلقى العلامة ويحط المؤشر مكانها */
    take(ed) {
      const w = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT); let n;
      while ((n = w.nextNode())) {
        const i = n.data.indexOf(CAR); if (i < 0) continue;
        n.data = n.data.slice(0, i) + n.data.slice(i + 1);
        const r = document.createRange();
        if (n.data) r.setStart(n, i); else { const p = n.parentNode, k = [...p.childNodes].indexOf(n); n.remove(); if (!p.childNodes.length) p.append(document.createElement('br')); r.setStart(p, Math.min(k, p.childNodes.length)); }
        r.collapse(true); ed.focus({ preventScroll: true }); sel().removeAllRanges(); sel().addRange(r); return true;
      }
      return false;
    },
    edge(ed, end) { ed.focus({ preventScroll: true }); const r = document.createRange(), L = $$(LINE, ed), l = end ? L[L.length - 1] : L[0]; r.selectNodeContents(l || ed); r.collapse(!end); sel().removeAllRanges(); sel().addRange(r); },
    /* مكان المؤشر على الشاشة. لو المتصفح ما يرجّعه نقيس الحرف اللي جنبه، ولو ما عرفناه نرجّع لا شي: ما نحرّك الصفحة على تخمين */
    rect() {
      const s = sel(); if (!s.rangeCount) return null; const r = s.getRangeAt(0).cloneRange(); r.collapse(false); let L = r.getClientRects(); if (L.length) return L[L.length - 1];
      const n = r.startContainer, o = r.startOffset, line = (e) => { const q = e.getBoundingClientRect(); return q.height && q.height < 90 ? q : null; };
      if (n.nodeType === 3) { if (n.length) { const a = Math.max(0, Math.min(o, n.length) - 1); r.setStart(n, a); r.setEnd(n, a + 1); L = r.getClientRects(); if (L.length) return L[L.length - 1]; } return n.parentElement ? line(n.parentElement) : null; }
      const k = n.childNodes[o] || n.childNodes[o - 1]; if (k && k.nodeType === 1) { const q = line(k); if (q) return q; } if (k && k.nodeType === 3) { r.selectNodeContents(k); L = r.getClientRects(); if (L.length) return n.childNodes[o] ? L[0] : L[L.length - 1]; }
      return line(n);
    },
    /* مكان المؤشر كعدد حروف، ونرجع له بعد ما ينرسم النص من جديد */
    offset(ed) { const s = sel(); if (!s.rangeCount || !ed.contains(s.focusNode)) return false; const r = document.createRange(); r.selectNodeContents(ed); r.setEnd(s.focusNode, s.focusOffset); return r.toString().length; },
    goto(ed, n) { const w = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT); let t, u = 0; while ((t = w.nextNode())) { if (u + t.data.length >= n) { const r = document.createRange(); r.setStart(t, n - u); r.collapse(true); ed.focus({ preventScroll: true }); sel().removeAllRanges(); sel().addRange(r); return; } u += t.data.length; } C.edge(ed, true); },
    before(ed) { const s = sel(), l = lineOf(s.focusNode, ed); if (!l) return null; const r = document.createRange(); r.selectNodeContents(l); r.setEnd(s.focusNode, s.focusOffset); return { line: l, text: r.toString(), range: r }; },
  });
  const strip = (s) => s.replaceAll(CAR, '');

  /* ---------- ربط العنصر بصفحته ---------- */
  function own(el) {
    if (long(el)) return M.ws.own();
    const i = +el.dataset.i; let id = el.dataset.pid;
    if (!id) { id = M.store.ensurePage(book(), i).id; for (let k = 0; k <= i; k++) { const e = St().elOf(k); if (e && !e.dataset.pid) e.dataset.pid = book().pages[k]; } }
    return M.S.pages[id];
  }
  function save(el) {
    if (!el) return; if (long(el)) return void M.ws.save(); const ed = $('.ed', el);
    if (!el.dataset.pid) { if (!/\S/.test(ed.textContent) && !$('figure,.vo,table,li', ed)) return; }
    const p = own(el), html = strip(M.page.dry(ed)), clean = html === '<p><br></p>' || html === '<p></p>' ? '' : html;
    if (p.html !== clean) { if (M.store.blank(p)) p.at = Date.now(); p.html = clean; M.store.page(p); if (/class="ttl"/.test(p.html) || M.store.firstOf(book(), p.l) === book().pages.indexOf(p.id)) M.store.retitle(book(), p.l); const d = $('.pg-date', el); if (!d.textContent && !M.store.blank(p)) d.textContent = M.day(p.at); }
  }
  const settle = () => { clearTimeout(timer); timer = 0; if (cur && cur.isConnected) save(cur); };
  M.on('settle', settle);
  const later = (el) => { clearTimeout(timer); timer = setTimeout(settle, long(el) ? M.ws.pace() : 280); };

  /* ---------- تنظيف خفيف وأنت تكتب ---------- */
  function tidy(ed) {
    const s = sel(), keep = s.rangeCount ? [s.anchorNode, s.anchorOffset, s.focusNode, s.focusOffset] : null; let moved = false;
    for (const n of [...ed.childNodes]) {
      if (n.nodeType === 3 || (n.nodeType === 1 && !/^(P|H1|H2|UL|OL|BLOCKQUOTE|TABLE|FIGURE|PRE|DIV)$/.test(n.tagName))) { if (n.nodeType === 3 && !n.data.trim() && ed.childNodes.length > 1) { n.remove(); continue; } const p = h('p'); n.before(p); let x = n; while (x && (x.nodeType === 3 || !/^(P|H1|H2|UL|OL|BLOCKQUOTE|TABLE|FIGURE|PRE|DIV)$/.test(x.tagName))) { const nx = x.nextSibling; p.append(x); x = nx; } moved = true; }
      else if (n.tagName === 'DIV' && !n.classList.contains('vo')) { const p = h('p'); p.append(...n.childNodes); if (!p.childNodes.length) p.append(h('br')); n.replaceWith(p); moved = true; }
    }
    if (!ed.childNodes.length) { ed.append(h('p', h('br'))); moved = true; }
    for (const n of $$('p > ul, p > ol, h1 > ul, h1 > ol', ed)) { n.parentNode.after(n); moved = true; }
    for (const n of $$('span:not([class]), font, span[class=""], [style]:not(figure):not(figure *):not(.vo):not(.vo *)', ed)) { if (n.hasAttribute('style')) n.removeAttribute('style'); if (/^(SPAN|FONT)$/.test(n.tagName) && !n.className) { n.replaceWith(...n.childNodes); moved = true; } }
    M.page.dirs(ed);
    if (moved && keep && keep[0] && ed.contains(keep[0]) && ed.contains(keep[2])) try { s.setBaseAndExtent(...keep); } catch { /* المؤشر انتقل */ }
    else if (moved && document.activeElement === ed && !ed.contains(s.anchorNode)) C.edge(ed, true);
  }

  /* ---------- الصفحة امتلت ---------- */
  const look = (i) => M.page.look(book(), M.S.pages[book().pages[i]]);
  const set = (id, html) => { const p = M.S.pages[id]; M.hist.touch(id); p.html = html; M.store.page(p); };
  function pour(j, html) {
    const b = book(), np = M.S.pages[b.pages[j]], l = M.S.pages[b.pages[j - 1]].l; let fresh = false;
    if (np && np.l !== l) { M.store.newPage(b, j, { l }); fresh = true; }
    else if (np && !M.store.blank(np)) {
      if (!np.ink.length && !np.objs.length && M.flow.pages(html + np.html, look(j)).length === 1) { set(np.id, html + np.html); return; }
      M.store.newPage(b, j, { l }); fresh = true;
    }
    M.flow.pages(html, look(j)).forEach((part, k) => {
      let id = b.pages[j + k];
      if (k && id && (M.S.pages[id].l !== l || !M.store.blank(M.S.pages[id]))) id = null;
      if (!id) id = M.store.newPage(b, Math.min(j + k, b.pages.length), { l }).id;
      set(id, part);
    });
    return fresh;
  }
  /* يرجّع أرقام الصفحات اللي تغيرت */
  function reflow(i) {
    const b = book(), p = M.S.pages[b.pages[i]], parts = M.flow.pages(p.html, look(i));
    if (parts.length < 2) return false;
    set(p.id, parts[0]); pour(i + 1, parts.slice(1).join('')); return true;
  }
  /* بعد إعادة التوزيع: نلقى الصفحة اللي فيها المؤشر ونروح لها */
  async function follow(i) {
    const b = book(), S = St(); let k = -1;
    for (let j = Math.max(0, i - 1); j < b.pages.length; j++) if (M.S.pages[b.pages[j]].html.includes(CAR)) { k = j; break; }
    const show = (n) => { const el = S.elOf(n), ed = el && $('.ed', el); if (ed && el.isConnected) { cur = el; C.take(ed); M.page.hint(el, b, M.S.pages[el.dataset.pid]); S.focusPage(n); view(); } };
    S.refresh();
    if (k < 0) return;
    const s = S.spreadOf(k), clean = () => { const p = M.S.pages[b.pages[k]]; p.html = strip(p.html); M.store.page(p); };
    if (s !== S.spread) { if (M.flip.busy) await M.flip.idle(); M.flip.go(s > S.spread ? 1 : -1, s); }
    show(k); clean();
    if (S.single) S.panTo(k % 2, 460);
  }
  function overflow(el) {
    if (long(el)) return false;
    const ed = $('.ed', el);
    if (composing || M.flow.bottomOf(ed) <= G.TH + 2) return false;
    const had = C.put(ed), p = own(el), i = book().pages.indexOf(p.id);
    set(p.id, M.page.dry(ed).replace('<p><br></p>' + CAR, CAR));
    if (!reflow(i)) { p.html = strip(p.html); if (had) C.take(ed); M.store.page(p); return false; }
    clearTimeout(timer); timer = 0;
    follow(i); return true;
  }

  /* السطر اللي تكتب فيه يبقى ظاهر فوق لوحة المفاتيح. ما نحرّك شي إلا لو طلع المؤشر برا الجزء الظاهر، وبأقل مسافة */
  let lift = 0; const raise = (y) => { y = Math.round(y); if (y === lift) return; lift = y; St().bk.style.translate = y ? `0 ${y}px` : ''; };
  function view() {
    const S = St(), V = M.screen; if (!S.book) { lift = 0; return M.ws.view && M.ws.view(); }
    S.el.classList.toggle('kb', V.kb); const a = document.activeElement, on = a && a !== document.body && S.bk.contains(a) ? a : null; if (!on) return V.kb ? undefined : raise(0);
    const q = on.isContentEditable ? C.rect() : on.getBoundingClientRect(); if (!q) return;
    if (S.zoom > 1) {
      raise(0); const r = S.view.getBoundingClientRect(), pad = V.kb ? 74 : S.el.classList.contains('side') ? 70 : 150, low = Math.min(r.bottom, V.low) - pad, top = Math.max(r.top, V.top) + 10;
      if (q.bottom > low || q.top < top) S.view.scrollTop += q.bottom > low ? q.bottom - low + 40 : q.top - top - 40; if (q.left < r.left + 6 || q.right > r.right - 6) S.view.scrollLeft += q.left < r.left + 6 ? q.left - r.left - 90 : q.right - r.right + 90; return;
    }
    if (!V.kb) return raise(0); const low = V.low - 70, top = V.top + 64;
    if (q.bottom > low) raise(lift - (q.bottom - low) - 26); else if (q.top < top) raise(Math.min(0, lift + top - q.top + 10));
  }
  M.on('screen', ({ turn, size }) => {
    if (M.screen.kb) { if (size) St().book ? view() : M.ws.view(true); return; } if (!turn) return; if (St().book) St().el.classList.remove('kb'); raise(0);
    /* نزّلت لوحة المفاتيح بزر الرجوع؟ يعني خلصت كتابة */
    setTimeout(() => { const e = inEd(); if (!M.screen.kb && M.screen.finger && e && e === document.activeElement) e.blur(); }, 160);
  });

  /* ---------- تعديل يدخل التراجع كخطوة وحدة ---------- */
  function edit(fn, ed = inEd() || (cur && $('.ed', cur))) {
    if (!ed) return; const el = pageOf(ed); cur = el; own(el); settle();
    M.hist.run(book(), long(el) ? M.ws.pids() : [el.dataset.pid], () => { own$ = true; try { fn(ed, el); } finally { own$ = false; } tidy(ed); save(el); overflow(el); });
    if (long(el)) M.ws.touched(); else M.page.hint(el, book(), M.S.pages[el.dataset.pid]); state();
  }

  /* ---------- تنسيق جزء من السطر: لون، فسفوري، حجم، تغطية ---------- */
  const unwrap = (n) => { const p = n.parentNode; n.replaceWith(...n.childNodes); p.normalize; };
  /* يطلّع العنصر من تحت أب معيّن بدون ما يأثر على الكلام اللي حوله */
  function liftOut(n, test) {
    let a; while ((a = (function up(x) { x = x.parentElement; while (x && !x.matches('.ed')) { if (test(x)) return x; x = x.parentElement; } return null; })(n))) {
      const r = document.createRange(); r.setStartAfter(n); r.setEndAfter(a.lastChild); const after = a.cloneNode(false); after.append(r.extractContents());
      let x = n; while (x.parentElement !== a) { const w = x.parentElement; w.before(n); if (!w.textContent) w.remove(); x = n; }
      a.after(n); if (after.textContent) n.after(after); if (!a.textContent) a.remove();
    }
  }
  function wrapSel(ed, group, cls, force) {
    const s = sel(), names = GROUP[group], is = (x) => names.some((c) => x.classList.contains(c));
    if (s.isCollapsed) { s.modify('move', 'backward', 'word'); s.modify('extend', 'forward', 'word'); while (/\s$/.test(s.toString())) s.modify('extend', 'backward', 'character'); }
    if (s.isCollapsed || !s.toString().trim()) return;
    document.execCommand('styleWithCSS', false, false); document.execCommand('fontName', false, 'mzmark');
    const fs = $$('font[face="mzmark"]', ed); if (!fs.length) return;
    const all = !force && cls && fs.every((f) => { let x = f.parentElement; while (x && x !== ed) { if (x.classList.contains(cls)) return true; x = x.parentElement; } return [...f.querySelectorAll('.' + cls)].some((q) => q.textContent === f.textContent); });
    const made = [];
    for (const f of fs) {
      for (const x of $$('span,mark', f)) if (is(x)) { x.classList.remove(...names); if (!x.className) unwrap(x); }
      liftOut(f, is);
      if (cls && !all && f.textContent.trim()) { const e = h(group === 'hl' ? 'mark' : 'span'); e.className = cls; e.append(...f.childNodes); f.replaceWith(e); made.push(e); }
      else { const kids = [...f.childNodes]; f.replaceWith(...kids); made.push(...kids); }
    }
    const live = made.filter((n) => n.isConnected);
    if (live.length) { const r = document.createRange(); r.setStartBefore(live[0]); r.setEndAfter(live[live.length - 1]); s.removeAllRanges(); s.addRange(r); }
  }

  /* ---------- نوع السطر ---------- */
  function lines(ed) {
    const s = sel(), r = s.getRangeAt(0), L = $$(LINE, ed).filter((l) => r.intersectsNode(l) && !$$(LINE, l).some((x) => r.intersectsNode(x) && x !== l && l.tagName !== 'LI'));
    const one = lineOf(s.focusNode, ed); if (s.isCollapsed) return one ? [one] : [];
    if (L.length > 1) { const last = L[L.length - 1], q = document.createRange(); q.selectNodeContents(last); if (r.compareBoundaryPoints(Range.START_TO_END, q) <= 0 && r.endOffset === 0) L.pop(); }
    return L;
  }
  /* الأمر يبدّل عناصر السطور، والتحديد لازم يبقى على نفس الكلام: مؤشر = علامة مؤقتة، وتحديد = نربطه بالنص نفسه */
  function held(ed, fn) {
    const s = sel(); if (s.isCollapsed) { const had = C.put(ed); fn(); if (had && !C.take(ed)) C.edge(ed, true); return; }
    const deep = (n, o) => { while (n.nodeType === 1 && n.childNodes.length) { const c = n.childNodes[o]; if (c) { n = c; o = 0; } else { n = n.lastChild; o = n.nodeType === 3 ? n.data.length : n.childNodes.length; } } return [n, o]; };
    const k = [...deep(s.anchorNode, s.anchorOffset), ...deep(s.focusNode, s.focusOffset)]; fn(); try { s.setBaseAndExtent(...k); } catch { /* */ }
  }
  function toBlock(l, tag) {
    if (/^T[DH]$/.test(l.tagName)) return l;
    const n = document.createElement(tag); if (l.dataset.t && tag !== 'pre') n.dataset.t = l.dataset.t; if (l.classList.contains('ac')) n.className = 'ac';
    if (l.tagName === 'LI') {
      const u = l.parentElement, subs = [...l.children].filter((c) => /^(UL|OL)$/.test(c.tagName)), after = u.cloneNode(false);
      after.append(...[...u.children].slice([...u.children].indexOf(l) + 1));
      n.append(...[...l.childNodes].filter((c) => !subs.includes(c))); if (!n.childNodes.length) n.append(h('br'));
      let host = u; while (host.parentElement.closest('li')) host = host.parentElement.closest('ul,ol');
      host.after(n); let z = n; for (const x of subs) { z.after(x); z = x; } if (after.children.length) z.after(after);
      l.remove(); if (!u.children.length) u.remove();
    } else { n.append(...l.childNodes); l.replaceWith(n); }
    return n;
  }
  function toList(L, kind) {
    const tag = kind === 'ol' ? 'OL' : 'UL', is = (l) => l.tagName === 'LI' && l.parentElement.tagName === tag && l.parentElement.classList.contains('todo') === (kind === 'todo');
    if (L.every(is)) { L.forEach((l) => toBlock(l, 'p')); return; }
    let u = null, prev = null;
    for (let l of L) {
      if (/^T[DH]$/.test(l.tagName)) continue;
      if (is(l)) { u = l.parentElement; prev = u; continue; }
      if (l.tagName === 'LI') l = toBlock(l, 'p');
      if (!u || l.previousElementSibling !== prev) { const b = l.previousElementSibling; if (b && b.tagName === tag && b.classList.contains('todo') === (kind === 'todo')) u = b; else { u = document.createElement(tag); if (kind === 'todo') u.className = 'todo'; l.before(u); } }
      const li = h('li'); if (l.dataset.t) li.dataset.t = l.dataset.t; li.append(...l.childNodes); if (!li.childNodes.length) li.append(h('br')); u.append(li); l.remove(); prev = u;
    }
    const nx = u && u.nextElementSibling; if (nx && nx.tagName === tag && nx.className === u.className) { u.append(...nx.children); nx.remove(); }
  }

  /* السطور المحددة تصير مربع واحد (تعريف، قانون، مثال، تنبيه)، ولو ضغطته مرة ثانية يرجع سطور */
  function boxed(L, v) {
    if (L.length && L.every((l) => l.tagName === 'BLOCKQUOTE' && (l.dataset.k || '') === v)) {
      for (const l of L) { const n = toBlock(l, 'p'); let p = n; for (const c of [...n.childNodes]) { if (c.nodeName === 'BR' && c.nextSibling) { c.remove(); const q = h('p'); p.after(q); p = q; } else if (p !== n) p.append(c); if (!p.childNodes.length) p.append(''); } for (let q = n; q; q = q === p ? null : q.nextElementSibling) if (!q.textContent && !$('br', q)) q.append(h('br')); }
      return;
    }
    let box = null;
    for (const l of L) { const n = toBlock(l, 'blockquote'); if (!v) continue; n.dataset.k = v; if (box && box.nextElementSibling === n) { box.append(h('br'), ...n.childNodes); n.remove(); } else box = n; }
  }
  /* السطور المحددة تصير كود واحد، والكود يرجع سطور */
  function code(ed) {
    const L = lines(ed).filter((l) => !/^T[DH]$/.test(l.tagName)); if (!L.length) return; const r = document.createRange();
    if (L.length === 1 && L[0].tagName === 'PRE') { const out = []; let p = h('p'); for (const c of [...L[0].childNodes]) { if (c.nodeName === 'BR') { out.push(p); p = h('p'); } else p.append(c); } if (p.childNodes.length || !out.length) out.push(p); out.forEach((x) => x.childNodes.length || x.append(h('br'))); L[0].replaceWith(...out); r.selectNodeContents(out[0]); }
    else { const pre = h('pre'); L.forEach((l, i) => { if (i) pre.append(h('br')); pre.append(l.textContent); }); if (!pre.textContent) pre.append(h('br')); const f = L[0].tagName === 'LI' ? toBlock(L[0], 'p') : L[0]; f.before(pre); f.remove(); L.slice(1).forEach((l) => (l.tagName === 'LI' ? toBlock(l, 'p') : l).remove()); r.selectNodeContents(pre); }
    r.collapse(false); sel().removeAllRanges(); sel().addRange(r);
  }

  /* ---------- إدراج كتل (لصق، صورة، قالب، تسجيل) مكان المؤشر ---------- */
  function insert(ed, html, caretAfter = true) {
    const s = sel(); if (!s.rangeCount || !ed.contains(s.anchorNode)) C.edge(ed, true);
    const box = h('div'); box.innerHTML = html; M.page.wet(box);
    if (!s.isCollapsed) s.deleteFromDocument();
    const kids = [...box.childNodes]; if (!kids.length) return;
    let l = lineOf(s.focusNode, ed); if (!l && ed.lastElementChild) { C.edge(ed, true); l = lineOf(s.focusNode, ed); }
    if (kids.length === 1 && kids[0].tagName === 'P' && l) { const r = s.getRangeAt(0), last = kids[0].lastChild; for (const b of $$(':scope > br', l)) if (!l.textContent) b.remove(); const f = document.createDocumentFragment(); f.append(...kids[0].childNodes); r.insertNode(f); if (last) { r.setStartAfter(last); r.collapse(true); s.removeAllRanges(); s.addRange(r); } return; }
    if (!l) { ed.append(...kids); }
    else {
      if (/^T[DH]$/.test(l.tagName)) l = l.closest('table');
      else if (l.tagName === 'LI') { const r = document.createRange(); r.setStart(s.focusNode, s.focusOffset); r.setEndAfter(l.lastChild || l); const rest = h('li'); if (l.lastChild) rest.append(r.extractContents()); l.after(rest); const u = l.parentElement, after = u.cloneNode(false); after.append(...[...u.children].slice([...u.children].indexOf(l) + 1)); u.after(after); if (!after.textContent.trim() && after.children.length < 2) after.remove(); if (!l.textContent.trim()) l.remove(); let z = u; while (z.parentElement !== ed) z = z.parentElement; if (!u.children.length) { const p = h('p'); u.replaceWith(p); if (z === u) z = p; l = p; p.dataset.x = 1; } else l = z; }
      else { const r = document.createRange(); r.setStart(s.focusNode, s.focusOffset); if (l.lastChild) r.setEndAfter(l.lastChild); const rest = l.cloneNode(false); rest.append(r.extractContents()); if (rest.textContent.trim() || $('img,br', rest) && l.textContent.trim() && rest.textContent) l.after(rest); }
      l.after(...kids); if (l.tagName !== 'TABLE' && !/^(UL|OL)$/.test(l.tagName) && !l.textContent.trim() && !$('img,figure', l)) l.remove();
    }
    if (!caretAfter) return;
    const last = kids[kids.length - 1];
    if (last.tagName === 'TABLE' && !last.textContent.trim()) { if (!last.nextElementSibling) last.after(h('p', h('br'))); const r = document.createRange(); r.selectNodeContents($('th,td', last)); r.collapse(true); s.removeAllRanges(); s.addRange(r); return; }
    if (/^(FIGURE|TABLE)$/.test(last.tagName) || last.classList.contains('vo')) { let n = last.nextElementSibling; if (!n || !n.matches('p,h1,h2,ul,ol,blockquote')) { n = h('p', h('br')); last.after(n); } const t = n.matches('ul,ol') ? n.firstElementChild : n, r = document.createRange(); r.selectNodeContents(t); r.collapse(true); s.removeAllRanges(); s.addRange(r); }
    else { const t = /^(UL|OL)$/.test(last.tagName) ? last.lastElementChild : last, r = document.createRange(); r.selectNodeContents(t); r.collapse(false); s.removeAllRanges(); s.addRange(r); }
  }

  /* ---------- الأوامر ---------- */
  const E = (M.editor = {
    get page() { return cur && cur.isConnected ? cur : null; }, get busy() { return own$; },
    ed: () => inEd(), edit, save, own, tidy, insert,
    /* المحرر اللي تشتغل عليه الأزرار: اللي فيه المؤشر، وإلا الصفحة النشطة */
    target() {
      const e = inEd(); if (e) return e;
      if (!St().book) { const ed = M.ws.ed; if (!ed) return null; if (lastRange && ed.contains(lastRange.startContainer)) { ed.focus({ preventScroll: true }); sel().removeAllRanges(); sel().addRange(lastRange); } else C.edge(ed, true); return ed; }
      const S = St(), i = S.active >= 0 ? S.active : S.at(S.spread || 1, S.single ? S.side : 0), el = S.elOf(i);
      if (!el || !el.isConnected) return null;
      const ed = $('.ed', el);
      if (lastRange && ed.contains(lastRange.startContainer)) { ed.focus({ preventScroll: true }); sel().removeAllRanges(); sel().addRange(lastRange); } else C.edge(ed, true);
      return ed;
    },
    run(name, v, force) {
      const ed = E.target(); if (!ed) return;
      const X = { bold: 1, italic: 1, underline: 1, strikeThrough: 1 };
      edit(() => {
        if (X[name]) { document.execCommand('styleWithCSS', false, false); document.execCommand(name); }
        else if (GROUP[name]) wrapSel(ed, name, v, force);
        else if (name === 'block' && v === 'pre') code(ed);
        else if (name === 'note') held(ed, () => boxed(lines(ed).filter((l) => !/^T[DH]$/.test(l.tagName)), v));
        else if (name === 'block') held(ed, () => { const L = lines(ed), same = L.every((l) => l.tagName === v.toUpperCase()); L.forEach((l) => toBlock(l, same ? 'p' : v)); });
        else if (name === 'list') held(ed, () => toList(lines(ed), v));
        else if (name === 'center') held(ed, () => { const L = lines(ed), on = L.every((l) => l.classList.contains('ac')); L.forEach((l) => l.classList.toggle('ac', !on)); });
        else if (name === 'row') { const c = lineOf(sel().focusNode, ed), r = c && c.closest('tr'); if (r) { const n = h('tr', [...r.children].map((x) => h(x.tagName.toLowerCase(), h('br')))); r.after(n); } }
        else if (name === 'col') { const c = lineOf(sel().focusNode, ed), t = c && c.closest('table'); if (t && t.rows[0].cells.length < 6) { const k = c.closest('td,th').cellIndex; for (const r of t.rows) r.cells[k].after(h(r.cells[k].tagName === 'TH' && r.rowIndex === 0 ? 'th' : r.rowIndex === 0 ? 'th' : 'td', h('br'))); } }
        else if (name === 'delrow') { const c = lineOf(sel().focusNode, ed), t = c && c.closest('table'), r = c && c.closest('tr'); if (r) { const n = r.nextElementSibling || r.previousElementSibling; r.remove(); if (!n) { const p = h('p', h('br')); t.replaceWith(p); C.edge(ed); } else { const q = document.createRange(); q.selectNodeContents(n.cells[0]); q.collapse(true); sel().removeAllRanges(); sel().addRange(q); } } }
      }, ed);
      M.emit('edited');
    },
    template(k, el) {
      const ed = el ? $('.ed', el) : E.target(); if (!ed) return; const blank = !/\S/.test(ed.textContent);
      if (!ed.contains(sel().anchorNode)) C.edge(ed, true);
      edit(() => {
        if (blank) { ed.innerHTML = M.TEMPLATES[k].html; M.page.wet(ed); } else insert(ed, M.TEMPLATES[k].html);
        const t = $$('li,td,th,p', ed).find((x) => !x.textContent.trim()) || $$('p,li', ed).find((x) => /:\s*$/.test(x.textContent)) || ed.lastElementChild;
        const first = $$('p,li', ed).find((x) => /:\s*$/.test(x.textContent)), go = k === 'summary' ? first || t : t, r = document.createRange(); r.selectNodeContents(go); r.collapse(false); ed.focus({ preventScroll: true }); sel().removeAllRanges(); sel().addRange(r);
      }, ed);
    },
    /* صورة أو تسجيل داخل النص، مكان المؤشر */
    block(html) { const ed = E.target(); if (!ed) return null; edit(() => insert(ed, html), ed); return ed; },
    async paste(dt) {
      const files = [...(dt.files || [])].filter((f) => f.type.startsWith('image/'));
      const html = dt.getData('text/html'), text = dt.getData('text/plain');
      if (files.length && !(html && text.trim())) { for (const f of files) await E.picture(f); return; }
      if (!html) { const t = text.replace(/\r/g, ''); if (!t) return; const ed = E.target(); edit(() => insert(ed, t.split('\n').map((l) => { const p = h('p'); p.textContent = l; return l.trim() ? p.outerHTML : ''; }).join('') || '<p></p>'), ed); return; }
      const doc = new DOMParser().parseFromString(html, 'text/html').body, pics = [];
      const out = M.clean(doc, { paste: true, pic(n) { const im = n.tagName === 'IMG' ? n : $('img', n), src = im && im.getAttribute('src'); if (!src || /^(file|cid|about):/i.test(src) || +im.getAttribute('width') === 1) return null; const f = h('figure.pic'); f.dataset.u = src; pics.push(f); return f; } });
      const box = h('div'); box.innerHTML = out;
      for (const f of $$('figure.pic', box)) {
        const src = f.dataset.u;
        try { const blob = /^data:/.test(src) ? M.media.fromData(src) : await (await fetch(src, { mode: 'cors' })).blob(); if (!/^image\//.test(blob.type)) throw 0; const r = await M.media.image(blob); delete f.dataset.u; f.dataset.m = r.id; f.dataset.r = (r.w / r.h).toFixed(3); }
        catch { if (/^data:/.test(src)) { f.remove(); continue; } const im = new Image(); im.src = src; await Promise.race([im.decode().catch(() => {}), M.wait(2500)]); if (!im.naturalWidth) f.remove(); else f.dataset.r = (im.naturalWidth / im.naturalHeight).toFixed(3); }
      }
      const ed = E.target(); if (ed && box.innerHTML) edit(() => insert(ed, box.innerHTML), ed);
    },
    async picture(file) {
      try { const r = await M.media.image(file); const f = h('figure.pic'); f.dataset.m = r.id; f.dataset.r = (r.w / r.h).toFixed(3); f.dataset.w = r.w / r.h < 0.9 ? 52 : 82; E.block(f.outerHTML); }
      catch { M.toast('ما قدرنا نقرأ هذي الصورة'); }
    },
    state: () => state(),
    /* الصفحات بتنبني من جديد: ننسى العنصر القديم عشان ما ينحفظ فوق الجديد */
    drop() { clearTimeout(timer); timer = 0; cur = null; },
    lineOf, lines, toBlock, get range() { return lastRange; }, set range(r) { lastRange = r; },
  });

  /* حالة الأزرار حسب مكان المؤشر */
  function state() {
    const ed = inEd(); if (!ed) return M.emit('sel', null);
    const s = sel(), l = lineOf(s.focusNode, ed), up = (cls) => { let x = s.focusNode.nodeType === 1 ? s.focusNode : s.focusNode.parentElement; while (x && x !== ed) { const c = cls.find((k) => x.classList.contains(k)); if (c) return c; x = x.parentElement; } return ''; };
    const q = (n) => { try { return document.queryCommandState(n); } catch { return false; } };
    M.emit('sel', { note: l && l.tagName === 'BLOCKQUOTE' ? l.dataset.k || 'q' : '', block: l ? (l.tagName === 'LI' ? (l.parentElement.classList.contains('todo') ? 'todo' : l.parentElement.tagName.toLowerCase()) : l.tagName.toLowerCase()) : 'p', bold: q('bold'), italic: q('italic'), underline: q('underline'), strikeThrough: q('strikeThrough'), center: !!l && l.classList.contains('ac'), pen: up(PEN), hl: up(HL), size: up(SZ), hid: up(['hid']), table: !!(l && l.closest('table')), some: !s.isCollapsed });
  }

  /* ---------- تنسيق سريع: «# » عنوان، «- » نقاط، «1. » ترقيم، «[] » مهمة، «> » اقتباس ---------- */
  function auto(ed) {
    const b = C.before(ed); if (!b || b.line.tagName !== 'P') return;
    const m = /^(#{1,2}|[-*•]|\d+[.)-]|[٠-٩]+[.)-]|\[ ?\]|>|```)[\s\u00a0]$/.exec(b.text); if (!m) return;
    const k = m[1]; edit(() => { b.range.deleteContents(); if (!b.line.childNodes.length || !b.line.textContent) b.line.replaceChildren(h('br')); const r = document.createRange(); r.setStart(b.line, 0); r.collapse(true); sel().removeAllRanges(); sel().addRange(r);
      let t; if (k[0] === '#') t = toBlock(b.line, k === '#' ? 'h1' : 'h2'); else if (k === '>') t = toBlock(b.line, 'blockquote'); else if (k === '```') t = toBlock(b.line, 'pre'); else { toList([b.line], /^\[/.test(k) ? 'todo' : /^[-*•]$/.test(k) ? 'ul' : 'ol'); t = $$('li', ed).find((x) => !x.textContent.trim() && r) || null; }
      const list = $$('li', ed); if (!t || t.tagName === 'LI') { t = list.filter((x) => !x.textContent.trim()).pop() || list.pop(); }
      const q = document.createRange(); q.selectNodeContents(t); q.collapse(true); sel().removeAllRanges(); sel().addRange(q);
    }, ed);
  }

  /* ---------- مسح أول الصفحة: يرجع للصفحة اللي قبلها ---------- */
  function joinUp(el) {
    const S = St(), b = book(), i = +el.dataset.i; if (long(el) || i < 1) return false;
    settle(); const prev = M.S.pages[b.pages[i - 1]], me = el.dataset.pid && M.S.pages[el.dataset.pid];
    if (!prev || (me && me.l !== prev.l)) return false;                    // أول صفحة بالدرس ما تنلصق بالدرس اللي قبله
    M.hist.type(b, prev.id); if (me) M.hist.touch(me.id);
    const A = h('div'), B = h('div'); A.innerHTML = prev.html || '<p></p>'; B.innerHTML = (me && me.html) || '';
    const f = B.firstElementChild, last = A.lastElementChild, host = last && last.matches('ul,ol') ? last.lastElementChild : last;
    if (f && f.matches('p') && host && host.matches('p,li,h1,h2,blockquote')) { if (!host.textContent) host.replaceChildren(); host.append(CAR, ...f.childNodes); f.remove(); }
    else { if (host && host.matches('p,li,h1,h2,blockquote')) host.append(CAR); else A.append(h('p', CAR)); if (f && !f.matches('p')) { /* جدول أو صورة تبقى مكانها */ } }
    prev.html = A.innerHTML; M.store.page(prev); if (me) { me.html = B.innerHTML; M.store.page(me); }
    reflow(i - 1); follow(i - 1); return true;
  }
  const atStart = (ed) => { const s = sel(); if (!s.isCollapsed) return false; const r = document.createRange(); r.selectNodeContents(ed); r.setEnd(s.focusNode, s.focusOffset); return !r.toString() && !$('figure,.vo,table', r.cloneContents()); };
  function hop(d) {
    const ed = inEd(); if (!ed || long(pageOf(ed))) return false; const el = pageOf(ed), i = +el.dataset.i, q = C.rect(), t = ed.getBoundingClientRect(), k = t.height / G.TH; if (!q) return false;
    const L = $$(LINE, ed), edge = (d > 0 ? L[L.length - 1] : L[0]).getBoundingClientRect();
    if (d > 0 ? q.bottom < edge.bottom - 20 * k : q.top > edge.top + 22 * k) return false;
    if (i + d < 0 || (d > 0 && !book().pages[i + 1] && !ed.textContent.trim())) return false;
    M.stage.goPage(i + d); const go = St().elOf(i + d); if (go && go.isConnected) { cur = go; C.edge($('.ed', go), d < 0); } return true;
  }

  const toPara = (l) => { const p = toBlock(l, 'p'), r = document.createRange(); r.selectNodeContents(p); r.collapse(true); sel().removeAllRanges(); sel().addRange(r); };
  const pic = (f) => /^image\//.test(f.type);

  /* ---------- الأحداث ---------- */
  E.setup = () => {
    try { document.execCommand('defaultParagraphSeparator', false, 'p'); } catch { /* */ }
    bind(St().bk);
    document.addEventListener('selectionchange', () => { const ed = inEd(); if (!ed) return; const s = sel(); if (s.rangeCount) lastRange = s.getRangeAt(0).cloneRange(); state(); });
    /* تراجع: نعيد رسم الصفحات اللي رجعت، ونروح لها لو كانت بعيدة */
    M.on('hist-applied', ({ e, ids }) => {
      const S = St(); if (!S.book || S.book.id !== e.b) return;
      S.refresh(); const id = ids.find((x) => M.S.pages[x]), i = id ? S.book.pages.indexOf(id) : -1;
      if (i >= 0 && S.spreadOf(i) !== S.spread) S.goPage(i);
    });
  };
  /* التحديد يخص كلامه: السطر الجديد يبدأ بدون تحديد ولا غطاء، حتى لو آخر السطر اللي قبله محدد */
  const plain = (l) => {
    if (l.textContent.replace(/[\u200b\ufeff]/g, '')) return; const L = $$('mark,.hid', l); if (!L.length) return;
    for (const m of L) { m.classList.remove('hid'); if (m.tagName === 'MARK' || !m.className) unwrap(m); } if (!l.firstChild) l.append(h('br'));
    let n = l; while (n.firstElementChild && n.firstElementChild.tagName !== 'BR') n = n.firstElementChild; const r = document.createRange(); r.setStart(n, 0); r.collapse(true); sel().removeAllRanges(); sel().addRange(r);
  };
  const bind = (E.bind = (root) => {
    const mine = (e) => (e.target.closest && e.target.closest('.nt,.vo-d') ? null : edOf(e.target));
    const page = (el) => M.S.pages[el.dataset.pid] || null;

    root.addEventListener('focusin', (e) => {
      const ed = mine(e); if (!ed) return; const el = pageOf(ed);
      if (cur !== el) settle(); cur = el; if (!long(el)) { St().focusPage(+el.dataset.i); M.emit('typing', el); } setTimeout(view, 60);
    });
    root.addEventListener('focusout', (e) => { if (!mine(e)) return; settle(); M.hist.close(); setTimeout(() => { if (!inEd() || !root.contains(document.activeElement)) { if (St().book && !M.screen.kb) raise(0); M.emit('sel', null); } }, 60); });

    root.addEventListener('beforeinput', (e) => {
      const ed = mine(e); if (!ed || own$) return; const el = pageOf(ed);
      if (e.inputType === 'historyUndo' || e.inputType === 'historyRedo') { e.preventDefault(); return M.app.undo(e.inputType === 'historyRedo'); }
      if (e.inputType === 'deleteContentBackward' && atStart(ed) && ed.firstElementChild && !ed.firstElementChild.matches('ul,ol,h1,h2,blockquote,figure,.vo') && joinUp(el)) return e.preventDefault();
      const p = own(el), key = long(el) ? p.l : p.id; if (M.hist.fresh(key)) settle(); M.hist.type(book(), key, long(el) ? M.ws.pids() : [p.id]);
    });
    root.addEventListener('compositionstart', () => (composing = true));
    root.addEventListener('compositionend', (e) => { composing = false; const ed = mine(e); if (ed) { tidy(ed); const el = pageOf(ed); if (!overflow(el)) later(el); if (long(el)) M.ws.touched(); } });
    root.addEventListener('input', (e) => {
      const ed = mine(e); if (!ed || own$) return; const el = (cur = pageOf(ed));
      if (e.inputType === 'insertParagraph') {
        const l = lineOf(sel().focusNode, ed);
        if (l) { l.classList.remove('done'); delete l.dataset.t; plain(l); if (/^H[12]$/.test(l.tagName) && !l.textContent.trim()) toPara(l); else if (l.tagName === 'BLOCKQUOTE' && !l.textContent.trim() && l.previousElementSibling && l.previousElementSibling.tagName === 'BLOCKQUOTE' && !l.previousElementSibling.textContent.trim()) { l.previousElementSibling.remove(); toPara(l); } }
      }
      if (!composing) tidy(ed);
      if (e.inputType === 'insertText' && /\s/.test(e.data || '')) auto(ed);
      if (e.inputType !== 'insertParagraph') M.voice.stamp(lineOf(sel().focusNode, ed));
      if (long(el)) M.ws.touched(e); else M.page.hint(el, book(), page(el));
      if (!overflow(el)) later(el);
      view(); state(); M.emit('edited');
    });

    root.addEventListener('keydown', (e) => {
      const ed = mine(e); if (!ed || e.defaultPrevented) return; const mod = e.ctrlKey || e.metaKey, k = e.code;
      const code = lineOf(sel().focusNode || ed, ed);
      /* داخل الكود والمربعات: Enter سطر جديد، وعلى سطر فاضي بآخرها يطلع منها. وTab بالكود مسافتين */
      const isPre = code && code.tagName === 'PRE'; if (code && !mod && (isPre ? e.key === 'Enter' || e.key === 'Tab' : e.key === 'Enter' && code.matches('blockquote[data-k]'))) {
        e.preventDefault(); if (!isPre && !code.textContent.trim()) return edit(() => toPara(code), ed); if (e.key === 'Tab') return void document.execCommand('insertText', false, '  ');
        const part = (a) => { const r = document.createRange(); r.selectNodeContents(code); r[a](sel().focusNode, sel().focusOffset); return r.cloneContents(); }, after = part('setStart'), before = part('setEnd'), bl = before.lastChild && (before.lastChild.data === '' ? before.lastChild.previousSibling : before.lastChild);
        if (e.shiftKey || after.textContent || $$('br', after).length > 1 || !bl || bl.nodeName !== 'BR') return void document.execCommand('insertLineBreak');
        return edit(() => { while (code.lastChild && code.lastChild.nodeName === 'BR') code.lastChild.remove(); const p = h('p', h('br')); code.after(p); const q = document.createRange(); q.setStart(p, 0); q.collapse(true); sel().removeAllRanges(); sel().addRange(q); }, ed);
      }
      if (e.key === 'Tab') {
        const l = lineOf(sel().focusNode, ed); e.preventDefault();
        if (l && l.closest('td,th')) { const cells = $$('td,th', l.closest('table')), c = cells[cells.indexOf(l.closest('td,th')) + (e.shiftKey ? -1 : 1)]; if (c) { const r = document.createRange(); r.selectNodeContents(c); r.collapse(false); sel().removeAllRanges(); sel().addRange(r); } else if (!e.shiftKey) E.run('row'); return; }
        if (l && l.tagName === 'LI') return edit(() => document.execCommand(e.shiftKey ? 'outdent' : 'indent'), ed);
        if (!e.shiftKey) document.execCommand('insertText', false, '\u2003'); return;
      }
      if (!mod && !e.shiftKey && !e.altKey && e.key === 'ArrowDown' && hop(1)) return e.preventDefault();
      if (!mod && !e.shiftKey && !e.altKey && e.key === 'ArrowUp' && hop(-1)) return e.preventDefault();
      if (!mod) return;
      const act = e.altKey ? { Digit1: ['block', 'h1'], Digit2: ['block', 'h2'], Digit0: ['block', 'p'] }[k] : e.shiftKey ? { Digit7: ['list', 'ol'], Digit8: ['list', 'ul'], Digit9: ['list', 'todo'], KeyX: ['strikeThrough'], KeyH: ['hl', 'h-y'], KeyK: ['hid', 'hid'] }[k] : { KeyB: ['bold'], KeyI: ['italic'], KeyU: ['underline'] }[k];
      if (act) { e.preventDefault(); E.run(...act); }
    });

    root.addEventListener('paste', (e) => { if (!mine(e)) return; e.preventDefault(); E.paste(e.clipboardData); });
    root.addEventListener('dragover', (e) => { if ([...(e.dataTransfer.types || [])].includes('Files')) e.preventDefault(); });
    root.addEventListener('drop', (e) => {
      const fs = [...(e.dataTransfer.files || [])].filter(pic), el = pageOf(e.target);
      if (fs.length) { e.preventDefault(); if (el && el.dataset.i != null) M.obj.dropFiles(el, fs, e.clientX, e.clientY); }
    });

    /* مربع المهمة تحت النقطة هذي؟ */
    const boxAt = (e, x, y) => { const ed = mine(e), t = ed && e.target.closest('li'); if (!t || !t.parentElement.classList.contains('todo')) return null; const r = t.getBoundingClientRect(), k = r.width / t.offsetWidth || 1, rtl = getComputedStyle(t).direction === 'rtl'; return (rtl ? x > r.right - 32 * k : x < r.left + 32 * k) && y < r.top + 36 * k ? t : null; };
    const tick = (t) => { const el = pageOf(t); own(el); settle(); M.hist.run(book(), long(el) ? M.ws.pids() : [el.dataset.pid], () => { t.classList.toggle('done'); if (!t.className) t.removeAttribute('class'); save(el); }); M.emit('todo'); };
    root.addEventListener('pointerdown', (e) => {
      if (e.button || !mine(e)) return; if (e.pointerType !== 'touch') { const b = boxAt(e, e.clientX, e.clientY); if (b) { e.preventDefault(); return tick(b); } }
      /* نقطة الوقت بالهامش */
      const t = e.target.closest('[data-t]'); if (!t) return; const r = t.getBoundingClientRect(), k = r.width / t.offsetWidth || 1; if (e.clientX > r.right + 4 * k && M.voice) { e.preventDefault(); M.voice.seekTo(t.dataset.t); }
    });
    /* باللمس: لمسة على المربع بس، عشان ما يتعلّم وأنت تنزل بالصفحة، وما تفتح لوحة المفاتيح */
    let tap = null;
    root.addEventListener('touchstart', (e) => { const p = e.touches[0]; tap = e.touches.length === 1 ? { t: boxAt(e, p.clientX, p.clientY), x: p.clientX, y: p.clientY } : null; if (tap && !tap.t) tap = null; }, { passive: true });
    root.addEventListener('touchmove', (e) => { const p = e.touches[0]; if (tap && Math.hypot(p.clientX - tap.x, p.clientY - tap.y) > 9) tap = null; }, { passive: true });
    root.addEventListener('touchend', (e) => { if (!tap) return; const { t } = tap; tap = null; e.preventDefault(); if (navigator.vibrate) navigator.vibrate(8); tick(t); });
    root.addEventListener('click', (e) => {
      const a = e.target.closest('.ed a'); if (a && (e.ctrlKey || e.metaKey || !a.isContentEditable || a.closest('.ed').inputMode === 'none')) { window.open(a.href, '_blank', 'noopener'); return; }
      const t = e.target.closest('[data-tpl]'); if (t) E.template(t.dataset.tpl, pageOf(t));
    });
  });
}

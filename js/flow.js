/* =========================================================
   flow.js — تنظيف النص وتوزيعه على الصفحات
   M.clean : يحوّل أي HTML (لصق، نسخة قديمة) إلى الصيغة اللي نحفظها
   M.flow  : يقيس الصفحة ويقص الزايد عنها للصفحة اللي بعدها

   الصيغة المحفوظة كتل فقط:
   p · h1 · h2 · ul · ul.todo (li.done) · ol · blockquote[data-k نوعه def|law|ex|warn] · table · pre كود
   p.tr سطر ترجمة · h1.ttl عنوان الدرس (أول كتلة بس) · data-j تكملة كتلة انقسمت بين صفحتين
   figure.pic[data-m رقم الصورة][data-r العرض÷الارتفاع][data-w العرض٪][data-a مكانها c|r|l]
   div.vo[data-m][data-d المدة][data-p الموجة] وداخله الوصف
   ========================================================= */
'use strict';
{
  const PEN = ['c-red', 'c-org', 'c-grn', 'c-blu', 'c-pur'];
  const HL = ['h-y', 'h-g', 'h-b', 'h-p', 'h-o'];
  const SIZE = ['z1', 'z3', 'z4'];
  const KIND = ['def', 'law', 'ex', 'warn'];
  const BLOCK = /^(P|DIV|H[1-6]|UL|OL|LI|BLOCKQUOTE|TABLE|FIGURE|SECTION|ARTICLE|MAIN|HEADER|FOOTER|ASIDE|NAV|PRE|HR|DL|DT|DD|ADDRESS|DETAILS|SUMMARY)$/;
  const DROP = /^(SCRIPT|STYLE|META|LINK|TITLE|HEAD|NOSCRIPT|IFRAME|OBJECT|EMBED|SVG|CANVAS|INPUT|SELECT|TEXTAREA|BUTTON|TEMPLATE|VIDEO|AUDIO|COLGROUP|COL|CAPTION)$/i;
  const el = (t, c) => { const e = document.createElement(t); if (c) e.className = c; return e; };

  /* لون ملصوق -> أقرب قلم. الأسود والرمادي والأبيض يرجعون للحبر العادي */
  const penOf = (rgb) => {
    if (!rgb) return '';
    const [r, g, b] = rgb.map((v) => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (mx < 0.16 || d < 0.16 || d / mx < 0.24) return '';
    const h = 60 * (mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4);
    return h < 14 || h >= 338 ? 'c-red' : h < 64 ? 'c-org' : h < 172 ? 'c-grn' : h < 256 ? 'c-blu' : 'c-pur';
  };
  /* خلفية ملوّنة من النسخة القديمة -> أقرب فسفوري (اللصق من برا نتجاهل خلفياته) */
  const markOf = (rgb) => {
    if (!rgb) return ''; const [r, g, b] = rgb.map((v) => v / 255), mx = Math.max(r, g, b), d = mx - Math.min(r, g, b); if (mx < 0.7 || d < 0.18) return '';
    const h = 60 * (mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4); return h < 16 || h >= 280 ? 'h-p' : h < 42 ? 'h-o' : h < 72 ? 'h-y' : h < 170 ? 'h-g' : 'h-b';
  };

  /* الكلاسات اللي نحتاجها من ستايل العنصر */
  function looks(n) {
    const out = [], s = n.style || {}, own = (n.className && typeof n.className === 'string' ? n.className.split(/\s+/) : []).filter((c) => PEN.includes(c) || HL.includes(c) || SIZE.includes(c) || c === 'hid');
    out.push(...own);
    if (!own.some((c) => PEN.includes(c))) { const c = penOf(M.anyRgb(s.color || (n.tagName === 'FONT' && n.getAttribute('color')) || '')); if (c) out.push(c); }
    if (n.tagName === 'FONT' && n.getAttribute('size')) { const z = +n.getAttribute('size'); if (z && z <= 2) out.push('z1'); else if (z >= 6) out.push('z4'); else if (z === 5) out.push('z3'); }
    const wrap = [];
    if (/^(b|strong)$/i.test(n.tagName) ? !/^(normal|400)$/.test(s.fontWeight || '') : /^(bold|[6-9]00)$/.test(s.fontWeight || '')) wrap.push('B');
    if (/^(i|em)$/i.test(n.tagName) || s.fontStyle === 'italic') wrap.push('I');
    const deco = (s.textDecoration || '') + (s.textDecorationLine || '');
    if (/^(u|ins)$/i.test(n.tagName) || /underline/.test(deco)) wrap.push('U');
    if (/^(s|strike|del)$/i.test(n.tagName) || /line-through/.test(deco)) wrap.push('S');
    if (/^(sub|sup|code)$/i.test(n.tagName)) wrap.push(n.tagName);
    return { cls: [...new Set(out)], wrap };
  }

  M.clean = (html, opt = {}) => {
    const doc = typeof html === 'string' ? new DOMParser().parseFromString('<body>' + html, 'text/html').body : html;
    const out = document.createDocumentFragment();
    let para = null, kind = 'P', kcls = '', kbox = '', raw = false;
    const flush = () => { if (para) { trim(para); if (para.childNodes.length) out.append(para); } para = null; };
    const line = () => { if (!para) { para = el(kind, kcls); if (kbox) para.dataset.k = kbox; } return para; };
    const push = (b) => { flush(); out.append(b); };

    /* نص داخل سطر. host = العنصر اللي نكتب فيه */
    function inline(n, host) {
      if (n.nodeType === 3) { const t0 = n.data.replace(/[\u200b\ufeff]/g, ''); if (raw) { t0.replace(/\r/g, '').replace(/\t/g, '  ').split('\n').forEach((l, i) => { if (i) host.append(el('BR')); if (l) host.append(l); }); return; } const t = t0.replace(/[ \t\r\n\f]+/g, ' '); if (t) host.append(t); return; }
      if (n.nodeType !== 1 || DROP.test(n.tagName)) return;
      if (n.tagName === 'BR') { host.append(el('BR')); return; }
      let h = host;
      if (n.tagName === 'A' && /^(https?:|mailto:|tel:)/i.test(n.getAttribute('href') || '')) { const a = el('A'); a.href = n.getAttribute('href'); a.rel = 'noopener'; a.target = '_blank'; h.append(a); h = a; }
      const { cls, wrap } = looks(n); if (opt.own && n.tagName === 'SPAN' && n.classList.contains('tr')) cls.push('tr'); if (!opt.own && !opt.paste && n.style && n.style.backgroundColor && !cls.some((c) => HL.includes(c))) { const m = markOf(M.anyRgb(n.style.backgroundColor)); if (m) cls.push(m); } const hl = cls.find((c) => HL.includes(c)) || (n.tagName === 'MARK' ? 'h-y' : '');
      for (const w of wrap) { const e = el(w); h.append(e); h = e; }
      if (hl) { const e = el('MARK', hl); h.append(e); h = e; }
      const rest = cls.filter((c) => !HL.includes(c));
      if (rest.length) { const e = el('SPAN', rest.join(' ')); h.append(e); h = e; }
      for (const c of [...n.childNodes]) inline(c, h);
      while (h !== host && !h.childNodes.length) { const p = h.parentNode; h.remove(); h = p; }
    }
    const trim = (p) => { while (p.lastChild && p.lastChild.nodeType === 3 && !p.lastChild.data.trim() && p.childNodes.length > 1) p.lastChild.remove(); if (p.childNodes.length > 1 && p.lastChild.nodeName === 'BR' && p.lastChild.previousSibling && p.lastChild.previousSibling.nodeName !== 'BR') p.lastChild.remove(); };
    const align = (n) => { const a = (n.style && n.style.textAlign) || n.getAttribute('align') || ''; return n.classList.contains('ac') || a === 'center' ? 'ac' : n.classList.contains('al') || (a === 'left' && !opt.paste) ? 'al' : ''; };
    const hasBlock = (n) => [...n.children].some((c) => BLOCK.test(c.tagName) || c.tagName === 'IMG' || hasBlock(c));
    const pic = (n) => { const f = opt.pic ? opt.pic(n) : own(n); if (f) push(f); };
    const own = (n) => { const m = n.dataset && n.dataset.m; if (!m && !(n.dataset && n.dataset.u)) return null; const f = el('FIGURE', 'pic'); for (const k of ['m', 'u', 'r', 'w', 'a', 't', 'cap']) if (n.dataset[k]) f.dataset[k] = n.dataset[k]; return f; };

    function list(n) {
      const u = el(n.tagName, n.classList.contains('todo') || n.querySelector(':scope > li input[type=checkbox], :scope > li > p > input[type=checkbox]') ? 'todo' : '');
      if (n.tagName === 'OL' && +n.getAttribute('start') > 1) u.setAttribute('start', +n.getAttribute('start'));
      const after = [];
      for (const li of [...n.children]) {
        if (/^(UL|OL)$/.test(li.tagName)) { const sub = list(li); (u.lastElementChild || u.appendChild(el('LI'))).append(sub); continue; }
        if (li.tagName !== 'LI') continue;
        const x = el('LI'), box = li.querySelector('input[type=checkbox]');
        if (li.classList.contains('done') || (box && box.checked)) x.className = 'done';
        if (li.dataset.t) x.dataset.t = li.dataset.t; if (opt.own && li.dataset.j) x.dataset.j = li.dataset.j;
        const walk = (c) => { for (const k of [...c.childNodes]) {
          if (k.nodeType === 1 && /^(UL|OL)$/.test(k.tagName)) x.append(list(k));
          else if (k.nodeType === 1 && (k.tagName === 'IMG' || k.tagName === 'FIGURE' || k.classList.contains('vo'))) after.push(k);
          else if (k.nodeType === 1 && BLOCK.test(k.tagName)) { if (x.childNodes.length && x.lastChild.nodeName !== 'BR' && !/^(UL|OL)$/.test(x.lastChild.nodeName)) x.append(el('BR')); walk(k); }
          else inline(k, x);
        } };
        walk(li); trim(x);
        if (x.childNodes.length || opt.own) u.append(x);
      }
      u.after$ = after; if (opt.own && n.dataset.j) u.dataset.j = n.dataset.j;
      return u;
    }
    function table(n) {
      const t = el('TABLE'), b = el('TBODY'); t.append(b);
      for (const r of n.querySelectorAll('tr')) { if (r.closest('table') !== n) continue; const x = el('TR'); for (const c of r.children) { if (!/^T[DH]$/.test(c.tagName)) continue; const y = el(c.tagName); for (const k of [...c.childNodes]) inline(k, y); trim(y); x.append(y); } if (x.children.length) b.append(x); }
      if (opt.own && n.dataset.j) t.dataset.j = n.dataset.j;
      return b.children.length ? t : null;
    }
    /* كود: المسافات والسطور تبقى مثل ما هي، وبدون أي تنسيق */
    function pre(n) { const p = el('PRE'); if (opt.own && n.dataset.j) p.dataset.j = n.dataset.j; raw = true; for (const k of [...n.childNodes]) { if (k.nodeType === 1 && /^(DIV|P)$/.test(k.tagName) && p.childNodes.length) p.append(el('BR')); inline(k, p); } raw = false; for (const x of [...p.querySelectorAll('*')]) if (x.tagName !== 'BR') x.replaceWith(...x.childNodes); p.normalize(); while (p.lastChild && p.lastChild.nodeName === 'BR' && !opt.own) p.lastChild.remove(); return p; }
    function walk(n) {
      for (const c of [...n.childNodes]) {
        if (c.nodeType === 3) { if (para || c.data.trim()) inline(c, line()); continue; }
        if (c.nodeType !== 1) continue;
        const t = c.tagName;
        if (c.classList.contains('vo') || (opt.voice && c.classList.contains('audio-note'))) { const v = opt.voice ? opt.voice(c) : voice(c); if (v) push(v); continue; }
        if (t === 'FIGURE' || t === 'IMG') { if (t === 'FIGURE' && !c.dataset.m && !c.dataset.u && c.querySelector('img')) { for (const im of c.querySelectorAll('img')) pic(im); } else pic(c); continue; }
        if (DROP.test(t)) continue;
        if (t === 'UL' || t === 'OL') { const u = list(c); if (u.children.length) push(u); for (const k of u.after$ || []) { const f = el('DIV'); f.append(k.cloneNode(true)); walk(f); } continue; }
        if (t === 'TABLE') { const x = table(c); if (x) push(x); continue; }
        if (t === 'HR') { flush(); continue; }
        if (t === 'BR' && para && kbox) { para.append(el('BR')); continue; }     // المربع يبقى قطعة وحدة مهما كانت سطوره
        if (t === 'BR') { if (para) { const k = kind, cl = kcls; flush(); kind = k; kcls = cl; } else push(blank()); continue; }
        if (t === 'PRE') { const p = pre(c); if (p.childNodes.length || opt.own) push(p); continue; }
        if (BLOCK.test(t) || hasBlock(c)) {
          flush();
          const k0 = kind, c0 = kcls, b0 = kbox;
          if (/^H1$/.test(t)) kind = 'H1'; else if (/^H[2-6]$/.test(t)) kind = 'H2'; else if (t === 'BLOCKQUOTE') kind = 'BLOCKQUOTE'; else if (kind !== 'BLOCKQUOTE') kind = 'P';
          if (kind !== 'BLOCKQUOTE') kbox = ''; else if (t === 'BLOCKQUOTE') kbox = KIND.includes(c.dataset.k) ? c.dataset.k : '';
          kcls = align(c) || kcls;
          if (!c.textContent.trim() && !c.querySelector('img,figure,.vo,.audio-note')) { if (/^(P|DIV|H[1-6])$/.test(t) && !hasBlock(c)) out.append(blank()); }
          else {
            walk(c);
            if (para && c.dataset) { if (c.dataset.t) para.dataset.t = c.dataset.t; if (opt.own && c.dataset.j) para.dataset.j = c.dataset.j; if (opt.own && t === 'P' && c.classList.contains('tr')) para.classList.add('tr'); if (opt.own && t === 'H1' && c.classList.contains('ttl')) para.classList.add('ttl'); }
          }
          flush(); kind = k0; kcls = c0; kbox = b0;
          continue;
        }
        inline(c, line());
      }
    }
    const blank = () => { const p = el('P'); p.append(el('BR')); return p; };
    const voice = (c) => { const v = el('DIV', 'vo'); for (const k of ['m', 'd', 'p']) if (c.dataset[k]) v.dataset[k] = c.dataset[k]; v.textContent = (c.querySelector('.vo-d') || c).textContent.trim(); return v.dataset.m ? v : null; };

    walk(doc); flush();
    const box = el('DIV'); box.append(out);
    if (!opt.own) {                                       // اللصق والنسخة القديمة: نشيل الفراغات الزايدة بالبداية والنهاية
      const empty = (n) => n && n.tagName === 'P' && !n.textContent.trim() && !n.querySelector('img');
      while (empty(box.firstElementChild)) box.firstElementChild.remove();
      while (empty(box.lastElementChild)) box.lastElementChild.remove();
      for (const n of [...box.children]) if (empty(n) && empty(n.nextElementSibling)) n.remove();
    }
    return box.innerHTML;
  };

  /* =========================================================
     مقاسات الصفحة: كلها بوحدات ثابتة، والدفتر يتكبر ويتصغر مرة وحدة
     ========================================================= */
  const G = (M.G = { W: 520, H: 736, L: 32, TOP: 64, LINES: 20, OUT: 36, IN: 46, PAD: 9 });
  G.TW = G.W - G.OUT - G.IN;                              // عرض النص
  G.TH = G.L * G.LINES;                                   // ارتفاع النص

  const bottomOf = (ed) => {
    let b = 0; const t = ed.getBoundingClientRect(), k = t.width / G.TW || 1;
    for (const c of ed.children) { const r = c.getBoundingClientRect(); if (r.height) b = Math.max(b, (r.bottom - t.top) / k); }
    return b;
  };

  /* أول حرف ينزل تحت الحد y داخل الكتلة: بحث ثنائي على مواقع الحروف */
  function breakAt(block, y, ed) {
    const t = ed.getBoundingClientRect(), k = t.width / G.TW || 1, lim = t.top + y * k + 1;
    const texts = []; const w = document.createTreeWalker(block, NodeFilter.SHOW_TEXT); while (w.nextNode()) if (w.currentNode.data.length) texts.push(w.currentNode);
    const r = document.createRange();
    const below = (n, i) => { r.setStart(n, i); r.setEnd(n, Math.min(n.data.length, i + 1)); const q = r.getClientRects(); return q.length ? q[q.length - 1].bottom > lim : null; };
    for (const n of texts) {
      let last = n.data.length - 1; while (last > 0 && below(n, last) === null) last--;
      if (!below(n, last)) continue;
      let lo = 0, hi = last;
      while (lo < hi) { const m = (lo + hi) >> 1; let q = m, v = below(n, q); while (v === null && q < hi) v = below(n, ++q); if (v) hi = m; else lo = m + 1; }
      while (lo > 0 && /\S/.test(n.data[lo - 1]) && !below(n, lo - 1)) { const p = n.data.lastIndexOf(' ', lo - 1); if (p < 0) break; if (below(n, p + 1) || lo - p > 40) { lo = p + 1; break; } lo = p + 1; break; }
      return { n, i: lo };
    }
    return null;
  }
  function split(block, at) {
    const r = document.createRange(); r.setStart(at.n, at.i); r.setEndAfter(block.lastChild);
    const rest = block.cloneNode(false), mid = at.i > 0 && /\S/.test(at.n.data[at.i - 1]); rest.append(r.extractContents());
    const f = rest.firstChild; if (f && f.nodeType === 3 && block.tagName !== 'PRE') f.data = f.data.replace(/^\s+/, '');
    rest.dataset.j = mid ? '0' : '1';
    /* انقسمت عند سطر جديد داخلها: نتذكره عشان يرجع مكانه وقت اللحام */
    if (block.tagName !== 'PRE' && !at.i) { while (block.lastChild && block.lastChild.nodeType === 3 && !block.lastChild.data) block.lastChild.remove(); if (block.lastChild && block.lastChild.nodeName === 'BR') { block.lastChild.remove(); rest.dataset.j = '2'; } }
    return rest;
  }

  /* تكملة كتلة انقسمت ترجع لأصلها */
  function mend(a, b) {
    const last = (x) => x.lastElementChild, move = (x, y) => { const s = y.dataset.j === '2' ? el('BR') : y.dataset.j !== '0' && x.lastChild && !/\s$/.test(x.textContent) && x.lastChild.nodeName !== 'BR' ? ' ' : ''; x.append(s, ...y.childNodes); x.normalize(); };
    if (/^(UL|OL)$/.test(a.tagName)) { const f = b.firstElementChild, l = last(a); if (f && f.dataset.j && l) { move(l, f); f.remove(); } a.append(...b.children); }
    else if (a.tagName === 'TABLE') (a.tBodies[0] || a).append(...(b.tBodies[0] || b).children);
    else move(a, b);
  }

  M.flow = {
    bottomOf,
    /* صفحات -> نص واحد متصل */
    join(list) {
      const box = el('DIV');
      for (const html of list) {
        const d = el('DIV'); d.innerHTML = html; const f = d.firstElementChild, l = box.lastElementChild;
        if (f && f.dataset.j) { if (l && l.tagName === f.tagName) { mend(l, f); f.remove(); } else delete f.dataset.j; }
        box.append(...d.childNodes);
      }
      for (const n of box.querySelectorAll('[data-j]')) delete n.dataset.j;
      return box.innerHTML;
    },
    /* يقص من ed كل شي نازل عن آخر سطر، ويرجعه كقطعة (أو null) */
    cut(ed) {
      if (bottomOf(ed) <= G.TH + 2) return null;
      const tail = document.createDocumentFragment();
      const t = () => ed.getBoundingClientRect();
      for (let guard = 0; guard < 400 && bottomOf(ed) > G.TH + 2; guard++) {
        const n = ed.lastElementChild; if (!n) break;
        const k = t().width / G.TW || 1, q = n.getBoundingClientRect(), top = (q.top - t().top) / k;
        const alone = ed.children.length === 1;
        if (top >= G.TH - G.L * 0.6 && !alone) { tail.prepend(n); continue; }
        if (/^(UL|OL|TABLE)$/.test(n.tagName)) {
          const rows = n.tagName === 'TABLE' ? n.tBodies[0] || n : n;
          const keep = [], move = [];
          for (const c of [...rows.children]) { const b = (c.getBoundingClientRect().bottom - t().top) / k; (move.length || b > G.TH + 2 ? move : keep).push(c); }
          if (keep.length && move.length) {
            const rest = n.cloneNode(false); let host = rest; rest.dataset.j = '1';
            if (n.tagName === 'TABLE') { host = el('TBODY'); rest.append(host); }
            if (n.tagName === 'OL') rest.setAttribute('start', (+n.getAttribute('start') || 1) + keep.length);
            host.append(...move); tail.prepend(rest); continue;
          }
          if (!alone) { tail.prepend(n); continue; }
          const li = rows.children[0], at = li && n.tagName !== 'TABLE' && breakAt(li, G.TH, ed);
          if (at && (at.i > 0 || at.n !== li.firstChild)) { const rest = n.cloneNode(false); rest.dataset.j = '1'; rest.append(split(li, at), ...[...rows.children].slice(1)); tail.prepend(rest); continue; }
          break;
        }
        if (/^(P|H1|H2|BLOCKQUOTE|PRE)$/.test(n.tagName)) {
          const at = breakAt(n, G.TH, ed);
          if (at && (at.i > 0 || at.n !== n.firstChild)) { tail.prepend(split(n, at)); continue; }
        }
        if (alone) break;                                  // كتلة وحدة أطول من الصفحة وما تنقسم: نتركها
        tail.prepend(n);
      }
      /* عنوان لحاله بآخر الصفحة ينتقل مع نصه */
      while (tail.childNodes.length && ed.children.length > 1 && /^H[12]$/.test(ed.lastElementChild.tagName)) tail.prepend(ed.lastElementChild);
      return tail.childNodes.length ? tail : null;
    },
    /* نص طويل -> صفحات. نعبّي الصفحة شوي شوي لين تفيض ونقص الزايد.
       prev = صفحات الدرس الحالية: اللي قبل التعديل واللي بعده (لو ما تحرك) ناخذها جاهزة بدون قياس */
    pages(html, look, prev) {
      const src = el('DIV'), out = []; src.innerHTML = html; const rest = [...src.childNodes], N = prev && rest.map((n) => n.outerHTML || n.data); let i = 0, from = 0, O = null, at = null, keep = 1e9;
      if (prev && prev.length > 1) {
        /* at[p] = رقم أول كتلة بالصفحة p، أو -1 لو بدأت بتكملة كتلة */
        const all = el('DIV'); let n = 0; at = []; for (const h of prev) { const d = el('DIV'); d.innerHTML = h; const f = d.firstElementChild, j = f && f.dataset.j; at.push(j ? -1 : n); n += d.childNodes.length - (j ? 1 : 0); } all.innerHTML = this.join(prev); O = [...all.childNodes].map((x) => x.outerHTML || x.data);
        let c = 0; while (c < O.length && c < N.length && O[c] === N[c]) c++; for (let p = 0; p < prev.length; p++) if (at[p] >= 0 && at[p] <= c) from = p; if (c === O.length && c === N.length) return prev.slice();
        keep = O.length; while (keep > 0 && keep + N.length - O.length > 0 && O[keep - 1] === N[keep - 1 + N.length - O.length]) keep--; out.push(...prev.slice(0, from)); i = Math.max(0, at[from]);
      }
      const box = M.page.probe(look), ed = M.$('.ed', box);
      for (let guard = 0; guard < 2000; guard++) {
        while (i < rest.length && bottomOf(ed) <= G.TH + 2) { ed.append(...rest.slice(i, (i += 7))); M.page.wet(ed, true); }
        const tail = this.cut(ed); out.push(M.page.dry(ed)); if (!tail && i >= rest.length) break;
        /* الباقي نفسه وبيبدأ من نفس المكان؟ ناخذ الصفحات القديمة */
        if (O && !(tail && tail.firstElementChild && tail.firstElementChild.dataset.j)) { const k = i - (tail ? tail.childNodes.length : 0) - (N.length - O.length), p = k >= keep ? at.indexOf(k) : -1; if (p > 0) { out.push(...prev.slice(p)); break; } }
        ed.replaceChildren(...(tail ? [tail] : [])); if (tail) M.page.wet(ed, true);
      }
      box.remove(); return out.length ? out : [''];
    },
  };
}

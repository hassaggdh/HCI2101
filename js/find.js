/* =========================================================
   find.js — البحث داخل كل الكتب والدروس (Ctrl+K)
   ========================================================= */
'use strict';
{
  const { h, $, $$ } = M;
  let box = null;
  /* نرجّع مقطع حول الكلمة مع تعليمها. المواقع محسوبة على النص الأصلي */
  function clip(text, q) {
    const n = [], map = []; [...text].forEach((c, i) => { for (const x of M.norm(c)) { n.push(x); map.push(i); } }); const at = n.join('').indexOf(q); if (at < 0) return null;
    const chars = [...text], a = map[at], b = map[Math.min(at + q.length - 1, map.length - 1)] + 1, s = Math.max(0, a - 34);
    return h('span', { dir: 'auto' }, (s ? '…' : '') + chars.slice(s, a).join(''), h('mark', chars.slice(a, b).join('')), chars.slice(b, b + 60).join(''));
  }
  M.find = {
    open(start = '') {
      if (box) return; M.emit('settle'); M.menuClose();
      const inp = h('input', { type: 'search', placeholder: 'دوّر في كل كتبك ودروسك', 'aria-label': 'بحث', value: start, id: 'find-q', autocomplete: 'off', enterKeyHint: 'search' }), list = h('div.fd-l', { role: 'listbox' });
      box = M.sheet([h('div.fd-h', h('i', { html: M.ic('search', 22) }), inp, h('button.fd-x', { type: 'button', onclick: () => box.close() }, 'إلغاء')), list], { cls: 'find', label: 'بحث', onclose: () => (box = null) });
      let i = 0, rows = [];
      const pick = (r) => { box.close(); r.go(); };
      const mark = () => $$('.fd-r', list).forEach((e, k) => { e.setAttribute('aria-selected', String(k === i)); if (k === i) e.scrollIntoView({ block: 'nearest' }); });
      const run = () => {
        const raw = inp.value.trim(), q = M.norm(raw); rows = []; i = 0; list.replaceChildren();
        if (!q) { const rec = M.store.books().map((b) => [b, (M.pref.get('les.' + b.id, null) || {}).t || 0]).sort((a, b) => b[1] - a[1] || b[0].up - a[0].up).slice(0, 6); for (const [b] of rec) rows.push({ b, t: h('b', b.title), s: M.lessons(b.lessons.length), go: () => M.app.openBook(b) }); }
        else for (const b of M.store.books()) {
          if (M.norm(b.title).includes(q)) rows.push({ b, w: 4, t: h('b', b.title), s: M.lessons(b.lessons.length), go: () => M.app.openBook(b) });
          for (const l of b.lessons) {
            const name = l.t || 'بدون عنوان', at = `${b.title}، ${name}`; if (M.norm(l.t).includes(q)) rows.push({ b, w: 3, t: clip(l.t, q) || h('b', l.t), s: b.title, go: () => M.app.openBook(b, { lesson: l.id }) });
            for (const w of l.w || []) if (M.norm(w.a).includes(q) || M.norm(w.b).includes(q)) rows.push({ b, w: 2, t: h('span', { dir: 'auto' }, h('b', w.a), ' : ' + w.b), s: 'كلماتي، ' + at, go: () => M.app.openBook(b, { lesson: l.id }).then(() => M.panel.show('wd')) });
            /* ورقة لاصقة ما تطلع بواجهة الدروس، فنفتحها بالدفتر */
            for (const id of M.store.pagesIn(b, l.id)) { const p = M.S.pages[id], d = h('div'); d.innerHTML = p.html; const f = d.querySelector('h1.ttl'); if (f) f.remove(); const x = M.store.text({ html: d.innerHTML, objs: [] }), c = clip(x, q); if (c) rows.push({ b, w: 1, t: c, s: at, go: () => M.app.openBook(b, { lesson: l.id, q: raw }) }); for (const o of p.objs) { const n = [o.x$, o.cap].filter(Boolean).join(' '), k = n && clip(n, q); if (k) rows.push({ b, w: 1, t: k, s: 'على الدفتر، ' + at, go: () => M.app.openNote(b, b.pages.indexOf(id), raw) }); } }
          }
        }
        rows.sort((a, b) => (b.w || 0) - (a.w || 0)); rows = rows.slice(0, 40);
        for (const r of rows) list.append(h('button.fd-r', { type: 'button', role: 'option', onclick: () => pick(r) }, h('i.fd-b', { style: { '--cover': r.b.color } }), h('span.fd-t', r.t, h('small', r.s))));
        if (!rows.length) list.append(h('p.fd-e', 'ما لقينا شي بهذا النص')); mark();
      };
      inp.addEventListener('input', run); inp.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); return box.close(); } if (e.key === 'ArrowDown') { e.preventDefault(); i = Math.min(rows.length - 1, i + 1); mark(); } if (e.key === 'ArrowUp') { e.preventDefault(); i = Math.max(0, i - 1); mark(); } if (e.key === 'Enter' && rows[i]) { e.preventDefault(); pick(rows[i]); } });
      run(); inp.focus();
    },
    /* نومض على الكلمة بعد ما نوصل صفحتها */
    flash(q) {
      const n = M.norm(q); if (!n) return; const ws = !M.stage.book && M.ws.ed;
      for (const pg of ws ? [M.ws.doc] : M.stage.shown()) { const w = document.createTreeWalker(pg, NodeFilter.SHOW_TEXT); let t; while ((t = w.nextNode())) { const ch = [...t.data], norm = [], map = []; let u = 0; ch.forEach((c) => { for (const x of M.norm(c)) { norm.push(x); map.push(u); } u += c.length; }); const k = norm.join('').indexOf(n); if (k < 0) continue; const r = document.createRange(); r.setStart(t, map[k]); r.setEnd(t, Math.min(t.data.length, map[Math.min(k + n.length - 1, map.length - 1)] + 1)); if (ws) { const a = r.getBoundingClientRect(), z = M.ws.scr.getBoundingClientRect(); if (a.top < z.top + 40 || a.bottom > z.bottom - 40) M.ws.scr.scrollTop += a.top - z.top - z.height * 0.35; } for (const q2 of r.getClientRects()) { const f = h('i.flash', { style: { left: q2.left - 4 + 'px', top: q2.top + 'px', width: q2.width + 8 + 'px', height: q2.height + 'px' } }); document.body.append(f); setTimeout(() => f.remove(), 1700); } return; } }
    },
  };
}

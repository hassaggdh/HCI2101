/* =========================================================
   migrate.js — نقل مذكرات النسخة القديمة إلى كتب ودروس
   القديم: { subjects:[{ id, title, color, body, updated, folderId }], folders:[…], savedAt }
   كل مادة تصير كتاب وكلامها درس، والصور والتسجيلات تطلع من النص وتنحفظ كملفات.
   الأصل ما نحذفه. وأرقام الصفحات والصور ثابتة (من نفس المحتوى) فلو نقل
   جهازين بنفس الوقت ما يتكرر شي.
   ========================================================= */
'use strict';
{
  const { h, $, $$, G } = M;
  const hash = (s) => { let a = 0xdeadbeef ^ s.length, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return 'h' + (4294967296 * (2097151 & b) + (a >>> 0)).toString(36) + s.length.toString(36); };
  M.mediaHash = hash;
  const junk = (s) => { const t = String(s.body || '').replace(/<[^>]*>|&nbsp;/g, '').trim(); return /^هذا تطبيق مذكرات عادي بتصميم احترافي/.test(t) || (!t && !/<(img|audio)/.test(s.body || '') && /^(مادة جديدة|بدون عنوان)?$/.test((s.title || '').trim())); };

  M.stampOf = (st) => (!st || !Array.isArray(st.subjects) || !st.subjects.length ? 0 : st.savedAt || Math.max(...st.subjects.map((x) => x.updated || 0)));

  /* الصور الحرة كانت محددة ببعدها عن أول النص: نحطها جنب نفس الفقرة */
  function anchor(root) {
    const free = $$('figure[data-align="free"], figure[style*="absolute"], img[style*="absolute"]', root); if (!free.length) return;
    const box = h('div', { style: { position: 'absolute', left: '-4000px', top: '0', width: '686px', font: '18px/36px "Thmanyah Serif Text",serif', visibility: 'hidden' } }), list = free.map((f) => ({ f, y: parseFloat(f.style.top) || 0 })).sort((a, b) => a.y - b.y);
    for (const x of list) { x.f.remove(); x.f.style.position = ''; x.f.dataset.align = 'center'; } box.append(...root.childNodes); document.body.append(box);
    for (const x of list) { const at = [...box.children].find((c) => !list.some((q) => q.f === c) && c.offsetTop + c.offsetHeight / 2 >= x.y); at ? at.before(x.f) : box.append(x.f); }
    root.append(...box.childNodes); box.remove();
  }

  async function body(html) {
    const doc = new DOMParser().parseFromString(html || '', 'text/html').body, jobs = [], sound = [];
    anchor(doc);
    const out = M.clean(doc, {
      pic(n) {
        const im = n.tagName === 'IMG' ? n : $('img', n), src = im && im.getAttribute('src'); if (!src) return null;
        const fig = n.closest ? n.closest('figure') || n : n, a = (fig.dataset && fig.dataset.align) || (fig.style && fig.style.float) || '', f = h('figure.pic'), w = /%$/.test(fig.style.width) ? parseFloat(fig.style.width) : /px$/.test(fig.style.width) ? (parseFloat(fig.style.width) / 686) * 100 : 0;
        if (/right/.test(a)) f.dataset.a = 'r'; else if (/left/.test(a)) f.dataset.a = 'l'; if (w) f.dataset.w = Math.round(M.clamp(w, 20, f.dataset.a ? 50 : 100));
        f.dataset.u = 'job' + jobs.length; jobs.push(src); return f;
      },
      voice(n) { const au = $('audio', n), src = au && (au.getAttribute('src') || ($('source', au) || {}).src); if (!src) return null; const d = $('.audio-desc', n), t = $('b', n), v = h('div.vo', { data: { m: 'snd' + sound.length } }); v.textContent = ((d && d.textContent) || (t && t.textContent) || '').trim(); sound.push(src); return v; },
    });
    const box = h('div'); box.innerHTML = out;
    for (const f of $$('figure.pic', box)) {
      const src = jobs[+f.dataset.u.slice(3)]; delete f.dataset.u;
      try {
        if (/^data:/.test(src)) { const id = hash(src); let r = await M.db.media.get(id); if (!r) { const m = await M.media.image(M.media.fromData(src)); r = { ...m, id }; await M.db.media.put(r); await M.db.media.del(m.id); M.media.forget(m.id); } f.dataset.m = r.id; f.dataset.r = (r.w / r.h).toFixed(3); if (!f.dataset.w) f.dataset.w = r.w / r.h < 0.9 ? 52 : 82; }
        else { f.dataset.u = src; const im = new Image(); im.src = src; await Promise.race([im.decode().catch(() => {}), M.wait(2500)]); f.dataset.r = im.naturalWidth ? (im.naturalWidth / im.naturalHeight).toFixed(3) : '1.4'; }
      } catch { f.remove(); }
    }
    for (const v of $$('div.vo', box)) {
      const src = sound[+v.dataset.m.slice(3)]; if (!/^data:/.test(src)) { v.remove(); continue; } const id = hash(src);
      try { if (!(await M.db.media.get(id))) await M.media.add(M.media.fromData(src), { id }); v.dataset.m = id; const len = await length(id); if (len) v.dataset.d = len.toFixed(1); } catch { v.remove(); }
    }
    return box.innerHTML;
  }
  const length = async (id) => { const a = new Audio(); a.preload = 'metadata'; a.src = await M.media.url(id); return Promise.race([new Promise((r) => { a.onloadedmetadata = () => { if (isFinite(a.duration)) return r(a.duration); a.ondurationchange = () => isFinite(a.duration) && r(a.duration); a.currentTime = 1e7; }; a.onerror = () => r(0); }), M.wait(2500).then(() => 0)]); };

  /* يرجّع عدد المواد اللي انتقلت. after = آخر نسخة قديمة نقلناها قبل */
  M.migrate = async (st, { after = 0 } = {}) => {
    const S = M.S; let n = 0; await M.page.fonts();
    (st.folders || []).forEach((f, i) => { if (S.shelves[f.id] || (S.gone[f.id] && after)) return; S.shelves[f.id] = { id: f.id, title: f.title || 'مجلد', color: f.color || M.LOOK.marks[i % 6], open: f.open !== false, o: i + 1 }; M.store.shelf(S.shelves[f.id]); });
    const base = M.store.lastOrder(); let i = 0;
    for (const s of st.subjects || []) {
      i++; if (!s || !s.id || junk(s) || (after && (s.updated || 0) <= after)) continue;
      const old = S.books[s.id]; if (!old && S.gone[s.id]) continue; if (old && old.up >= (s.updated || 0) && !after) continue;
      /* المادة تعدلت بالنسخة القديمة بعد ما نقلناها: ننزلها كتاب لحاله بدل ما نمسح شغلك الجديد */
      const id = old ? s.id + '-' + (s.updated || 0).toString(36) : s.id; if (S.books[id]) continue;
      /* المادة تصير كتاب، وكلامها درس. لو بدايته عنوان ياخذه اسم للدرس */
      const box = h('div'), t = s.updated || Date.now(); box.innerHTML = await body(s.body); const f = box.firstElementChild, name = f && /^H[12]$/.test(f.tagName) && f.textContent.trim().length < 90 && box.children.length > 1 ? f.textContent.trim() : ''; if (name) f.remove();
      const l = { id: id + '-l', t: name || (s.title || '').trim() || 'ملاحظاتي', st: 0, w: [], at: t, up: t }, parts = M.flow.pages(`<h1 class="ttl">${M.esc(l.t)}</h1>` + box.innerHTML, { font: 'hand' });
      const b = { id, title: (s.title || 'بدون اسم') + (old ? ' (من النسخة القديمة)' : ''), color: /^#[0-9a-f]{6}$/i.test(s.color || '') ? s.color : '#d8b36b', skin: 'leather', rule: 'lines', tone: 'cream', font: 'hand', shelf: s.folderId && S.shelves[s.folderId] ? s.folderId : null, o: base + i, at: t, up: t, lessons: [l], pages: [] };
      parts.forEach((html, k) => { const p = { id: `${id}-${k}`, b: id, l: l.id, html, objs: [], ink: [], at: t, up: t }; S.pages[p.id] = p; b.pages.push(p.id); M.store.page(p, false); });
      S.books[id] = b; M.store.book(b, false); n++;
      M.emit('migrating', n);
    }
    M.store.meta(); await M.store.flush(); if (n) M.emit('changed', {});
    return n;
  };
}

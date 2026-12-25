/* =========================================================
   translate.js — الترجمة، والنطق، والقراءة، والإملاء
   الترجمة من نفس الخدمة اللي بموقع الإملاء (Google) وبعدها MyMemory لو تعذرت.
   اللي ترجمته قبل ينحفظ على الجهاز، فما ينطلب مرتين.
   ========================================================= */
'use strict';
{
  const { $, $$, h, clamp } = M, MAX = 850;
  const mem = new Map(Object.entries(M.pref.get('tr', {})));
  const keep = M.debounce(() => M.pref.set('tr', Object.fromEntries([...mem].filter(([k]) => k.length < 60).slice(-400))), 1500);
  const POS = { noun: 'اسم', verb: 'فعل', adjective: 'صفة', adverb: 'ظرف', preposition: 'حرف جر', 'اسم': 'اسم', 'فعل': 'فعل', 'صفة': 'صفة' };

  async function google(q, to) {
    const r = await fetch(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${to}&dt=t&dt=bd&q=${encodeURIComponent(q)}`, { signal: AbortSignal.timeout(9000) }); if (!r.ok) throw new Error(r.status);
    const d = await r.json(), t = (d[0] || []).map((x) => x[0] || '').join(''); if (!t.trim()) throw new Error('empty');
    return { t: t.trim(), alts: (d[1] || []).slice(0, 3).map((x) => [POS[x[0]] || x[0] || '', (x[1] || []).slice(0, 4)]) };
  }
  async function memory(q, to) {
    const r = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(q.slice(0, 480))}&langpair=${to === 'ar' ? 'en|ar' : 'ar|en'}`, { signal: AbortSignal.timeout(9000) }), d = await r.json(), t = d && d.responseData && d.responseData.translatedText;
    if (!t || /MYMEMORY WARNING|INVALID|QUERY LENGTH/i.test(t)) throw new Error('memory'); return { t, alts: [] };
  }
  const R = (M.tr = {
    open: null,
    /* عربي لو أغلب الحروف عربية */
    lang: (s) => ((String(s).match(/[\u0621-\u064a]/g) || []).length >= (String(s).match(/[a-z]/gi) || []).length ? 'ar' : 'en'),
    async one(q, to = R.lang(q) === 'ar' ? 'en' : 'ar') {
      q = q.trim(); const k = to + '|' + q.toLowerCase(); if (mem.has(k)) return mem.get(k); let out;
      try { out = await google(q, to); } catch { out = await memory(q, to); }
      mem.set(k, out); keep(); return out;
    },
    /* نص طويل: نقسمه عند نهايات الجمل */
    async text(q, to) {
      if (q.length <= MAX) return R.one(q, to); const parts = []; let a = '';
      for (const s of q.match(/[^.!?؟\n]+[.!?؟\n]*\s*/g) || [q]) { if ((a + s).length > MAX && a) { parts.push(a); a = ''; } a += s; } if (a) parts.push(a);
      const out = []; for (const p of parts) out.push((await R.one(p, to)).t); return { t: out.join(' '), alts: [] };
    },
    /* قائمة سطور: نجمعها بطلب واحد، ولو رجع العدد مختلف نترجمها وحدة وحدة */
    async lines(L, to, tick) {
      const out = []; for (let i = 0; i < L.length; ) {
        let n = 0, len = 0; while (i + n < L.length && (n === 0 || len + L[i + n].length < MAX) && n < 14) len += L[i + n++].length + 1; const pack = L.slice(i, i + n); let got = null;
        if (n > 1) try { const t = (await google(pack.join('\n'), to)).t.split('\n').map((x) => x.trim()); if (t.length === n && t.every(Boolean)) got = t; } catch { /* نجرب وحدة وحدة */ }
        if (!got) { got = []; for (const x of pack) got.push((await R.text(x, to)).t); }
        out.push(...got); i += n; if (tick) tick(i);
      }
      return out;
    },

    /* ---------- بطاقة الترجمة جنب الكلام ---------- */
    async card(q, at, saved) {
      R.close(); const s = getSelection(), own = !at; q = q.replace(/\s+/g, ' ').trim().slice(0, 3000);
      if (!at) { const L = s.rangeCount ? [...s.getRangeAt(0).getClientRects()].filter((r) => r.width > 1) : []; at = L.length ? { left: L[L.length - 1].left, right: L[0].right, top: L[0].top, bottom: L[L.length - 1].bottom } : { left: innerWidth / 2, right: innerWidth / 2, top: innerHeight / 3, bottom: innerHeight / 3 }; }
      const few = q.split(' ').length <= 5, from = R.lang(q), a = h('div.trc-a', { dir: 'auto' }), m = h('div.trc-m'), b = h('div.trc-b'), el = (R.open = h('div.trc', { role: 'dialog', 'aria-label': 'الترجمة' }, h('div.trc-q', { dir: 'auto' }, h('span', q.length > 180 ? q.slice(0, 180) + '…' : q), h('button.icb', { type: 'button', 'aria-label': 'انطقها', html: M.ic('speak', 20), onclick: () => M.say(q) })), a, m, b));
      for (const n of ['pointerdown', 'mousedown']) el.addEventListener(n, (x) => x.preventDefault()); const gr = h('i.grip', { 'aria-hidden': 'true' }); el.prepend(gr); M.pull(el, gr, () => R.close()); document.body.append(el);
      let seen = false; const place = () => {
        /* الجوال: البطاقة من تحت، ونرفع الدرس لو غطّت على الكلام */
        if (M.screen.phone()) { if (seen || M.stage.book || !M.ws.scr) return; seen = true; const d = at.bottom + 14 - (M.screen.low - Math.max(250, el.offsetHeight)); if (d > 0) M.ws.scr.scrollTop += d; return; }
        const r = el.getBoundingClientRect(), y = at.bottom + 10 + r.height < innerHeight - 8 ? at.bottom + 10 : Math.max(8, at.top - r.height - 10); el.style.left = clamp((at.left + at.right) / 2 - r.width / 2, 8, innerWidth - r.width - 8) + 'px'; el.style.top = y + 'px'; };
      const off = (e) => { if (!el.contains(e.target)) { R.shut = performance.now(); R.close(); } }, key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); R.close(); } }; addEventListener('pointerdown', off, true); addEventListener('keydown', key, true); el.off = () => { removeEventListener('pointerdown', off, true); removeEventListener('keydown', key, true); };
      const btn = (ic, t, fn) => h('button.btn', { type: 'button', onclick: fn }, h('i', { html: M.ic(ic, 18) }), t);
      const fill = (r) => {
        a.textContent = r.t; m.replaceChildren(...(few ? r.alts || [] : []).filter(([, w]) => w.length > 1 || w[0] !== r.t).map(([p, w]) => h('p', p ? h('small', p) : null, h('span', { dir: 'auto' }, w.join('، ')))));
        const live = own && M.ws.ed && M.ws.ed.contains(s.anchorNode), had = few && M.words.has(q);
        b.replaceChildren(...[few && M.cur() ? (had ? h('span.trc-s', h('i', { html: M.ic('ok', 18) }), 'بكلماتي') : btn('plus', 'أضفها لكلماتي', () => { M.words.add(q, r.t); R.close(); })) : null, live ? btn('down', 'حطها تحت السطر', () => { R.close(); under(r.t); }) : null, h('button.btn.q', { type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(r.t); M.toast('انتسخت الترجمة', 1500); } catch { M.toast('ما قدرنا ننسخ'); } } }, 'انسخ')].filter(Boolean)); place();
      };
      if (saved) { fill({ t: saved, alts: [] }); return; }
      a.append(h('i.spin')); place();
      const go = async () => { try { const r = await R.text(q); if (R.open === el) fill(r); } catch { if (R.open !== el) return; a.textContent = navigator.onLine === false ? 'الترجمة تحتاج نت' : 'تعذرت الترجمة الحين'; b.replaceChildren(btn('redo', 'جرّب مرة ثانية', () => { a.replaceChildren(h('i.spin')); go(); })); place(); } }; go();
    },
    close() { if (!R.open) return; R.open.off(); R.open.remove(); R.open = null; M.emit('tr-closed'); },
    menu(at) {
      const has = !!$('.tr', M.ws.ed);
      M.menu(at, [{ ic: 'translate', label: 'ترجم الدرس كله، سطر تحت سطر', fn: () => R.lesson() }, has ? { ic: 'x', label: 'شيل الترجمة من الدرس', fn: R.strip } : null, '-', { el: h('p.mn-n', 'أو حدّد أي كلمة أو جملة، واضغط ترجم.') }]);
    },
    /* الدرس كله: تحت كل سطر ترجمته، وتنشال كلها بضغطة */
    async lesson() {
      const ed = M.ws.ed, id = M.ws.id; if (!ed || R.busy) return; M.emit('settle');
      const L = $$('p,h1,h2,blockquote,li', ed).filter((n) => !n.classList.contains('tr') && !(n.nextElementSibling && n.nextElementSibling.matches('p.tr')) && !$(':scope > .tr', n)).map((n) => [n, words(n)]).filter(([, t]) => /[\p{L}]{2}/u.test(t));
      if (!L.length) return M.toast($('.tr', ed) ? 'الدرس مترجم كله' : 'اكتب الدرس أول، وبعدها ترجمه'); R.busy = true; const tell = (n) => M.toast(`نترجم ${M.ar(n)} من ${M.ar(L.length)}`, 60000); tell(0); let done = 0;
      try {
        const out = new Map(); for (const to of ['ar', 'en']) { const G = L.filter(([, t]) => (R.lang(t) === 'ar' ? 'en' : 'ar') === to); if (!G.length) continue; const base = done, res = await R.lines(G.map(([, t]) => t), to, (n) => tell((done = base + n))); G.forEach(([n], i) => out.set(n, res[i])); }
        if (M.ws.id !== id) return; M.editor.edit(() => { for (const [n, t] of out) if (n.isConnected) after(n, t); }, ed); M.toast(`ترجمنا ${M.n(out.size, ['سطر واحد', 'سطرين', 'سطور', 'سطر'])}`, 5000, { label: 'شيلها', fn: R.strip });
      } catch { M.toast(navigator.onLine === false ? 'الترجمة تحتاج نت' : 'خدمة الترجمة ما ردت. جرّب بعد شوي', 5000); } finally { R.busy = false; }
    },
    strip() { const ed = M.ws.ed; if (!ed || !$('.tr', ed)) return; M.editor.edit(() => { for (const n of $$('.tr', ed)) { const p = n.previousSibling; if (n.tagName === 'SPAN' && p && p.nodeName === 'BR') p.remove(); n.remove(); } }, ed); },
  });
  const words = (n) => [...n.childNodes].filter((c) => !/^(UL|OL)$/.test(c.nodeName) && !(c.classList && c.classList.contains('tr'))).map((c) => (c.nodeType === 1 ? (c.nodeName === 'BR' || $('br', c) ? ' ' + M.plain(c) + ' ' : c.textContent) : c.textContent)).join('').replace(/\s+/g, ' ').trim();
  function after(n, t) { if (n.tagName === 'LI' || /^T[DH]$/.test(n.tagName)) { const sub = [...n.children].find((c) => /^(UL|OL)$/.test(c.tagName)), x = [h('br'), h('span.tr', t)]; sub ? sub.before(...x) : n.append(...x); } else n.after(h('p.tr', { dir: 'auto' }, t)); }
  /* ترجمة الكلام المحدد تنحط تحت سطره */
  function under(t) { const ed = M.ws.ed, s = getSelection(); if (!s.rangeCount) return; const r = s.getRangeAt(0), l = M.editor.lineOf(r.endContainer, ed); if (l) M.editor.edit(() => { after(l, t); s.collapse(r.endContainer, r.endOffset); }, ed); }

  /* ---------- النطق ---------- */
  const SP = window.speechSynthesis; let voices = [];
  const load = () => { voices = SP ? SP.getVoices() : []; }; if (SP) { load(); SP.addEventListener && SP.addEventListener('voiceschanged', load); }
  const ready = async () => { for (let i = 0; i < 10 && !voices.length; i++) { await M.wait(100); load(); } };
  const pick = (l) => { const rank = (v) => (/natural|neural|online|premium|enhanced/i.test(v.name) ? 0 : /google|siri/i.test(v.name) ? 1 : /espeak|compact/i.test(v.name) ? 5 : 3); return voices.filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith(l)).sort((a, b) => rank(a) - rank(b) || (a.lang === (l === 'ar' ? 'ar-SA' : 'en-US') ? -1 : 1))[0]; };
  async function speak(text, end) {
    if (!SP) { M.toast('المتصفح هذا ما ينطق'); return false; } await ready(); const l = R.lang(text), v = pick(l);
    if (!v && voices.length) { M.toast(l === 'ar' ? 'جهازك ما فيه صوت عربي. تضيفه من إعدادات اللغة والكلام بالجهاز' : 'جهازك ما فيه صوت إنجليزي', 6000); return false; }
    const u = new SpeechSynthesisUtterance(text); u.lang = v ? v.lang : l === 'ar' ? 'ar-SA' : 'en-US'; if (v) u.voice = v; u.rate = l === 'en' ? 0.92 : 1; u.onend = () => end && end(true); u.onerror = () => end && end(false); SP.speak(u); return true;
  }
  M.say = (t) => { if (!t) return; M.reader.stop(); if (SP) SP.cancel(); speak(t); };

  /* يقرأ الدرس سطر سطر، والسطر اللي ينقرا يتلوّن */
  let run = 0, cur = null;
  M.reader = {
    get on() { return !!run; },
    toggle(q) { if (run) return M.reader.stop(); if (q) return M.say(q); M.reader.start(); },
    async start() {
      const ed = M.ws.ed; if (!ed || !SP) return M.toast('المتصفح هذا ما ينطق'); const L = $$('p,h1,h2,blockquote,li', ed).filter((n) => !n.classList.contains('tr') && words(n)); if (!L.length) return M.toast('ما فيه كلام نقراه');
      const s = getSelection(), at = s.rangeCount && ed.contains(s.focusNode) ? L.findIndex((n) => n.contains(s.focusNode)) : 0; SP.cancel(); const my = (run = Date.now()); M.emit('reading', true);
      for (let i = Math.max(0, at === L.length - 1 ? 0 : at); i < L.length && run === my; i++) {
        const n = L[i]; if (!n.isConnected) continue; if (cur) cur.classList.remove('now'); (cur = n).classList.add('now'); const r = n.getBoundingClientRect(), q = M.ws.scr.getBoundingClientRect(); if (r.bottom > q.bottom - 60 || r.top < q.top + 10) M.ws.scr.scrollTo({ top: M.ws.scr.scrollTop + r.top - q.top - q.height * 0.3, behavior: 'smooth' });
        for (const part of words(n).match(/[^.!?؟]+[.!?؟]*/g) || []) { if (run !== my || !/[\p{L}\p{N}]/u.test(part)) continue; const ok = await new Promise(async (res) => { const t = setTimeout(() => res(true), 400 * part.length + 6000); if (!(await speak(part.trim(), (x) => { clearTimeout(t); res(x); }))) { clearTimeout(t); res(null); } }); if (ok === null) return M.reader.stop(); }
      }
      if (run === my) M.reader.stop();
    },
    stop() { if (cur) cur.classList.remove('now'); cur = null; if (!run) return; run = 0; if (SP) SP.cancel(); M.emit('reading', false); },
  };
  M.on('ws-closing', () => M.reader.stop()); M.on('lesson', () => { M.reader.stop(); R.close(); });

  /* ---------- الإملاء: تتكلم ويكتب مكان المؤشر ---------- */
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition; let rec = null, chip = null;
  M.dictate = {
    get on() { return !!rec; },
    toggle(at) { if (rec) return M.dictate.stop(); if (!SR) return M.toast('الإملاء يشتغل على Chrome وEdge', 4500); M.menu(at, [['ar-SA', 'أتكلم عربي'], ['en-US', 'English']].map(([l, t]) => ({ ic: 'dictate', label: t, on: M.pref.get('dict', 'ar-SA') === l, fn: () => M.dictate.start(l) }))); },
    start(lang) {
      M.pref.set('dict', lang); const ed = M.editor.target(); if (!ed) return; const r = new SR(); r.lang = lang; r.continuous = true; r.interimResults = true; let bad = 0; rec = r;
      const tx = h('span', { dir: 'auto' }, lang === 'en-US' ? 'Listening…' : 'تكلّم، وأنا أكتب'); chip = h('div.dict', { role: 'status' }, h('i.rec-d'), tx, h('button.btn', { type: 'button', onclick: () => M.dictate.stop() }, 'خلصت')); M.ws.el.append(chip); M.emit('dictate', true);
      r.onresult = (e) => { let now = ''; for (let i = e.resultIndex; i < e.results.length; i++) { const t = e.results[i][0].transcript.trim(); if (e.results[i].isFinal) write(t); else now += t + ' '; } tx.textContent = now || '…'; bad = 0; };
      r.onerror = (e) => { if (/no-speech|aborted/.test(e.error)) return; M.toast({ 'not-allowed': 'المايك مقفول على هذا الموقع. افتحه من إعدادات المتصفح', 'service-not-allowed': 'المتصفح يمنع الإملاء', network: 'الإملاء يحتاج نت', 'audio-capture': 'ما لقينا مايك على الجهاز' }[e.error] || 'وقف الإملاء', 5000); M.dictate.stop(); };
      r.onend = () => { if (rec !== r) return; if (++bad > 6) return M.dictate.stop(); setTimeout(() => { if (rec === r) try { r.start(); } catch { M.dictate.stop(); } }, 200); };
      try { r.start(); } catch { M.dictate.stop(); }
    },
    stop() { const r = rec; rec = null; if (r) try { r.stop(); } catch { /* */ } if (chip) chip.remove(); chip = null; if (r) M.emit('dictate', false); },
  };
  function write(t) { if (!t) return; const ed = M.editor.target(); if (!ed) return; const b = M.caret.before(ed), gap = b && b.text && !/\s$/.test(b.text) ? ' ' : ''; document.execCommand('insertText', false, gap + t); }
  M.on('ws-closing', () => M.dictate.stop()); M.on('lesson', () => M.dictate.stop());
}

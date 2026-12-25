/* =========================================================
   page.js — بناء الصفحة الوحدة: الورق، النص، الرسم، الملصقات
   wet : يجهّز النص المحفوظ للعرض (يركّب الصور ومشغّل الصوت)
   dry : العكس، يرجّع اللي على الشاشة لصيغة الحفظ
   ========================================================= */
'use strict';
{
  const { h, $, $$, G } = M;
  const FONT = { hand: '"Playpen Arabic"', ruqaa: '"Aref Ruqaa"', naskh: '"Thmanyah Serif Text"', sans: '"Thmanyah Sans"' };
  const STRONG = /[A-Za-z\u00c0-\u024f\u0590-\u065f\u066e-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/;
  const holder = () => $('#probe') || document.body.appendChild(h('div', { id: 'probe', 'aria-hidden': 'true' }));

  /* مقاس الصورة داخل النص: ارتفاعها دايم عدد صحيح من السطور عشان الكلام بعدها يرجع على السطر */
  function fitPic(f) {
    const r = +f.dataset.r || 1.4, a = f.dataset.a || 'c', cap = f.dataset.cap || '';
    let w = M.clamp(+f.dataset.w || (a === 'c' ? 80 : 45), 18, 100) / 100 * G.TW - 14;
    const max = G.L * 17 - (cap ? 32 : 0) - 34;
    if (w / r > max) w = max * r;
    const rows = Math.ceil((w / r + 14 + (cap ? 30 : 0) + 24) / G.L);
    f.style.setProperty('--w', (w + 14).toFixed(1) + 'px'); f.style.setProperty('--wp', (((w + 14) / G.TW) * 100).toFixed(1) + '%'); f.style.setProperty('--rows', rows); f.style.setProperty('--ir', r);
  }
  const tilt = (id) => { let n = 0; for (const c of String(id)) n = (n * 31 + c.charCodeAt(0)) % 997; return ((n % 25) - 12) / 10; };
  M.tilt = tilt;

  /* الصورة المطبوعة: إطار أبيض وشريط لاصق. تنفع داخل النص وفوق الصفحة */
  M.print = (o, quiet) => {
    const img = h('img', { alt: o.cap || 'صورة', draggable: false, decoding: 'sync' });
    const box = h('span.print', { style: { '--tilt': (o.tape === 0 ? 0 : tilt(o.m || o.u)) + 'deg' } }, img);
    if (o.tape !== 0) box.prepend(h('i.tape', { data: { c: 'abc'[Math.abs(Math.round(tilt(o.m || o.u) * 10)) % 3] } }));
    if (!quiet) {
      if (o.u && !o.m) img.src = o.u;
      else M.media.url(o.m).then((u) => { if (u) img.src = u; else box.classList.add('lost'); });
      img.onerror = () => box.classList.add('lost');
    }
    return box;
  };

  const P = (M.page = {
    fitPic,
    /* خانات الخط: وين يجلس الحرف بالنسبة للسطر، لكل خط */
    async measure() {
      const root = document.documentElement, probe = h('div', { style: { position: 'absolute', visibility: 'hidden', 'white-space': 'nowrap' } });
      document.body.append(probe);
      const base = (font, cls) => { const p = h('div.ed-probe' + (cls ? '.' + cls : ''), { data: { font } }, h('i', { style: { display: 'inline-block', width: '1px', height: '0' } }), 'أبجد abc'); probe.replaceChildren(p); return p.firstChild.getBoundingClientRect().bottom - p.getBoundingClientRect().top; };
      for (const f in FONT) {
        const b = base(f), h1 = base(f, 'as-h1'), h2 = base(f, 'as-h2');
        root.style.setProperty(`--bl-${f}`, b.toFixed(2) + 'px');
        root.style.setProperty(`--h1-${f}`, (G.L + b - h1).toFixed(2) + 'px');
        root.style.setProperty(`--h2-${f}`, (b - h2).toFixed(2) + 'px');
      }
      probe.remove();
    },
    fonts: () => Promise.race([Promise.all(Object.values(FONT).flatMap((f) => [document.fonts.load(`20px ${f}`, 'أبج'), document.fonts.load(`20px ${f}`, 'abc '), document.fonts.load(`700 20px ${f}`, 'أبج')])).catch(() => {}), M.wait(3500)]),

    look: (b, p) => ({ font: b.font || 'hand', rule: (p && p.rule) || b.rule || 'lines', tone: b.tone || 'cream' }),

    wet(ed, quiet) {
      for (const f of $$('figure.pic', ed)) {
        fitPic(f); f.contentEditable = 'false';
        const d = f.dataset;
        f.replaceChildren(M.print({ m: d.m, u: d.u, cap: d.cap, tape: d.t === '0' ? 0 : 1 }, quiet));
        if (d.cap) f.append(h('figcaption', d.cap));
      }
      for (const v of $$('div.vo', ed)) M.voice && !quiet ? M.voice.wet(v) : (v.contentEditable = 'false');
      P.dirs(ed);
    },
    /* كل كتلة تاخذ اتجاهها من نصها: سطر إنجليزي يبدأ يسار لحاله */
    dirs(ed) {
      /* أول حرف يحدد الاتجاه. سطر فاضي أو أرقام بس: ياخذ اتجاه اللي قبله، عشان المؤشر ما ينط */
      let last = 'rtl'; for (const n of $$('p,li,h1,h2,blockquote,td,th', ed)) { const m = STRONG.exec(n.textContent), d = m ? (m[0] < '\u0590' ? 'ltr' : 'rtl') : /^(TD|TH)$/.test(n.tagName) ? 'rtl' : last; if (n.dir !== d) n.dir = d; if (!/^(TD|TH)$/.test(n.tagName) && !n.classList.contains('tr')) last = d; }
      for (const n of $$('pre', ed)) if (n.dir !== 'ltr') { n.dir = 'ltr'; n.spellcheck = false; }
    },
    dry(ed) {
      const c = ed.cloneNode(true);
      for (const f of $$('figure.pic', c)) f.replaceChildren();
      for (const v of $$('div.vo', c)) { const d = $('.vo-d', v); v.textContent = d ? d.textContent.trim() : v.textContent; }
      for (const n of $$('[data-caret]', c)) n.remove();
      return M.clean(c, { own: true });
    },

    /* صفحة مخفية بنفس المقاس، للقياس فقط */
    probe(look) {
      const p = h('div.pg', { data: { font: look.font || 'hand', rule: 'plain', tone: 'cream' } }, h('div.ed'));
      holder().append(p); return p;
    },

    /* صفحة رقم i من الدفتر (تبدأ من 0). ممكن تكون ما انكتبت للحين */
    build(b, i, opt = {}) {
      const id = b.pages[i], p = id ? M.S.pages[id] : null, look = P.look(b, p), side = i % 2 ? 'l' : 'r';
      const ed = h('div.ed', { spellcheck: false, dir: 'rtl' });
      if (!opt.still) { ed.contentEditable = 'true'; ed.setAttribute('role', 'textbox'); ed.setAttribute('aria-multiline', 'true'); ed.setAttribute('aria-label', 'صفحة ' + (i + 1)); }
      ed.innerHTML = p && p.html ? p.html : '<p><br></p>';
      P.wet(ed, opt.quiet);
      const el = h(`div.pg.pg-${side}`, { data: { ...look, i } },
        h('div.pg-date', p && !M.store.blank(p) ? M.day(p.at) : ''),
        ed,
        h('div.objs'),
        h('canvas.ink', { 'aria-hidden': 'true' }),
        h('div.pg-n', M.ar(i + 1)));
      if (id) el.dataset.pid = id;
      if (p && p.objs.length) M.obj.paint($('.objs', el), p, opt);
      if (!opt.still) {
        el.append(h('button.pg-more', { type: 'button', 'aria-label': 'خيارات الصفحة ' + (i + 1), html: M.ic('dots', 22) }));
        P.hint(el, b, p);
      }
      return el;
    },
    /* الصفحة الفاضية: قوالب بخط رصاص خفيف */
    hint(el, b, p) {
      const old = $('.pg-hint', el), empty = M.store.blank(p) && !/\S/.test($('.ed', el).textContent) && !$('figure,.vo', $('.ed', el));
      el.classList.toggle('empty', empty);
      if (!empty) { if (old) old.remove(); return; }
      if (old) return;
      el.append(h('div.pg-hint', h('span', 'اكتب، أو ابدأ بقالب:'), ...Object.entries(M.TEMPLATES).map(([k, t]) => h('button', { type: 'button', data: { tpl: k } }, t.name))));
    },

    /* ---------- أول ورقتين: بطانة الغلاف والفهرس ---------- */
    toc(b) {
      const rows = [], st = M.store;
      b.lessons.forEach((l, n) => {
        const ids = st.pagesIn(b, l.id); if (!ids.length || (!l.t && ids.every((id) => st.blank(M.S.pages[id])))) return;
        rows.push({ t: l.t || st.text(M.S.pages[ids[0]]).slice(0, 60) || 'درس ' + M.ar(n + 1), i: b.pages.indexOf(ids[0]), n: n + 1, c: st.tint(n), soft: !l.t });
        for (const id of ids) {
          const p = M.S.pages[id], d = h('div'); d.innerHTML = p.html; const i = b.pages.indexOf(id); if (p.mark && p.mark.t) rows.push({ t: p.mark.t, i, sub: true, c: p.mark.c });
          for (const x of $$('h1:not(.ttl),h2', d)) if (x.textContent.trim() && !x.dataset.j) rows.push({ t: x.textContent.trim(), i, sub: true });
        }
      });
      return rows;
    },
    index(b, opt = {}) {
      const rows = P.toc(b), look = P.look(b);
      const el = h('div.pg.pg-l.pg-toc', { data: { font: look.font, tone: look.tone, rule: 'lines' } }, h('div.toc-h', 'الفهرس'));
      const list = h('div.toc');
      for (const r of rows) list.append(h('button.toc-r' + (r.sub ? '.sub' : '') + (r.soft ? '.soft' : ''), { type: 'button', data: { go: r.i }, dir: 'rtl' }, r.c ? h('i.toc-m', { style: { background: r.c } }) : null, h('span.toc-t', { dir: 'auto' }, r.t), h('i.toc-dots'), h('b', M.ar(r.i + 1))));
      if (!rows.length) list.append(h('p.toc-e', 'اكتب دروسك أول، وتطلع هنا أسماؤها وأرقام صفحاتها.'));
      el.append(list);
      return el;
    },
  });
}

/* القوالب السريعة (نفس قوالب النسخة القديمة، وزدنا المقارنة) */
M.TEMPLATES = {
  summary: { name: 'ملخص الدرس', html: '<h1>ملخص الدرس</h1><p><b>الفكرة الأساسية:</b> </p><p><b>القوانين أو التعاريف:</b></p><ul><li><br></li></ul><p><b>مثال مهم:</b> </p>' },
  tasks: { name: 'واجبات ومهام', html: '<h1>الواجبات والمهام</h1><ul class="todo"><li>المهمة الأولى</li><li><br></li></ul><p><b>الموعد النهائي:</b> </p>' },
  questions: { name: 'أسئلة للمراجعة', html: '<h1>أسئلة للمراجعة</h1><ol><li>ما أهم نقطة في الدرس؟</li><li>ما الجزء الذي يحتاج مراجعة؟</li><li>كيف أطبق الفكرة على مثال؟</li></ol>' },
  compare: { name: 'جدول مقارنة', html: '<h1>مقارنة</h1><table><tbody><tr><th><br></th><th>الأول</th><th>الثاني</th></tr><tr><th>الميزة</th><td><br></td><td><br></td></tr><tr><th>العيب</th><td><br></td><td><br></td></tr></tbody></table><p><br></p>' },
};

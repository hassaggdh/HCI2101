/* =========================================================
   app.js — التشغيل: يربط الشاشات ببعض، والاختصارات، والإعدادات، والدخول
   ========================================================= */
'use strict';
{
  const { $, $$, h } = M, root = document.documentElement;

  /* ---------- الشكل: ليل ونهار ولون اللوح ---------- */
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const theme = () => { const t = M.pref.get('theme', 'auto'), m = M.pref.get('mat', null), d = t === 'dark' || (t === 'auto' && dark.matches); root.dataset.theme = d ? 'dark' : 'light'; root.dataset.mat = m || (d ? 'black' : 'green'); const c = getComputedStyle(root).getPropertyValue('--mat').trim(); $('meta[name=theme-color]').content = c || '#1d6b5a'; };
  dark.addEventListener('change', theme);

  /* ---------- العنوان وزر الرجوع: الكتب ← الدروس ← الدفتر ----------
     trail: المستويات اللي مرّينا عليها (0 كتب، 1 دروس، 2 دفتر) */
  let trail = [0], skip = 0;
  const tag = (lv, b, i) => `#d-${b.id}-${lv === 1 ? 'l' : 'p'}${Math.max(0, i) + 1}`, bare = () => location.pathname + location.search;
  const R = (M.route = {
    /* ندخل مستوى جديد، أو نرجع لمستوى قبله لو جينا منه */
    go(lv, b, i) {
      if (R.quiet) { R.quiet = false; return; } const now = trail.at(-1); if (now === lv) return R.set(lv, b, i); const back = trail.at(-2) === lv && now > lv, url = lv ? tag(lv, b, i) : bare();
      try { if (back) { trail.pop(); skip++; R.next = url; history.back(); } else if (lv > now) { trail.push(lv); history.pushState({ mz: trail.length }, '', url); } else { trail[trail.length - 1] = lv; history.replaceState({ mz: trail.length }, '', url); } } catch { /* */ }
    },
    set(lv, b, i) { if (trail.at(-1) !== lv) { trail[trail.length - 1] = lv; } try { history.replaceState({ mz: trail.length }, '', lv ? tag(lv, b, i) : bare()); } catch { /* */ } },
    read() { const m = /^#d-(.+)-([lp])(\d+)$/.exec(location.hash), b = m && M.S.books[m[1]]; return b && !b.trash ? { lv: m[2] === 'l' ? 1 : 2, b, i: +m[3] - 1 } : { lv: 0 }; },
  });
  addEventListener('popstate', async (e) => {
    if (skip) { skip--; if (R.next) try { history.replaceState({ mz: trail.length }, '', R.next); } catch { /* */ } R.next = null; return; }
    const n = (e.state && e.state.mz) || 1, r = R.read(); trail = trail.slice(0, n); while (trail.length < n) trail.push(r.lv); trail[trail.length - 1] = r.lv; M.menuClose(); const d = $('dialog[open]'); if (d) d.close();
    if (r.lv === 0) return A.desk({ pop: true }); if (r.lv === 1) return A.openBook(r.b, { lesson: (r.b.lessons[r.i] || {}).id, still: true }); A.openNote(r.b, r.i, null, true);
  });

  const A = (M.app = {
    undo(redo) { const e = redo ? M.hist.redo() : M.hist.undo(); if (!e) M.toast(redo ? 'ما فيه شي نعيده' : 'ما فيه شي نتراجع عنه', 1600); },
    /* الكتاب يفتح على دروسه. o: { lesson, q نص نروح له، still بدون سجل رجوع } */
    async openBook(b, o = {}) {
      M.menuClose(); const S = M.stage; let from = M.desk.rectOf(b.id);
      if (S.state === 'open') { if (S.book === b && !o.lesson && S.active >= 0) o = { ...o, lesson: (M.store.lessonAt(b, S.active) || {}).id }; await S.close({ to: 'ws' }); from = null; }
      if (S.state === 'shut') await M.ws.open(b, { ...o, from: M.ws.book || o.still ? null : from });
    },
    /* نفس الدروس، بس كدفتر تقلبه */
    async openNote(b, page, q, still) {
      M.menuClose(); const S = M.stage; if (S.state === 'open') { if (S.book === b) { if (page != null) await S.goPage(page); if (q) M.find.flash(q); return; } await S.close({ to: 'ws' }); } if (S.state !== 'shut') return;
      let from = null; if (M.ws.state === 'open') { M.emit('settle'); if (page == null) page = M.ws.pageNow(); const r = M.ws.el.querySelector('.ws-m').getBoundingClientRect(), k = Math.min((innerHeight - 150) / 754, r.width / 529); from = { x: r.left + r.width / 2 - 264 * k, y: r.top + 30, w: 529 * k, r: 0 }; M.ws.el.classList.add('fold'); await M.ws.close({ quiet: true, keep: true }); M.ws.el.classList.remove('fold'); } else from = M.desk.rectOf(b.id);
      if (still) R.quiet = true; await S.open(b, { page, from }); if (q) setTimeout(() => M.find.flash(q), 60);
    },
    async desk(o = {}) { if (M.stage.state === 'open') await M.stage.close({ quiet: true }); if (M.ws.state === 'open') await M.ws.close(); M.screen.lock(false); if (!o.pop) R.go(0); document.title = 'مذكرتي'; M.desk.draw(); },
    newBook(shelf) {
      const b = { title: '', color: M.store.freeColor(), skin: 'leather', rule: 'lines', tone: 'cream', font: 'hand' };
      look(b, 'كتاب جديد', 'أضف الكتاب', () => { const x = M.store.newBook({ ...b, title: b.title && b.title !== 'بدون اسم' ? b.title : 'كتاب جديد', shelf: shelf || null }); M.desk.draw(); setTimeout(() => A.openBook(x), 140); });
    },
    editBook(b) { look(b, 'اسم الكتاب وشكله', 'تم', () => M.desk.draw(), () => { M.store.book(b); M.emit('book-look', b); }); },

    /* الموقع ينزل على الجوال كتطبيق: شاشة كاملة بدون شريط المتصفح، ويفتح بدون نت */
    install: { ask: null, get on() { return matchMedia('(display-mode:standalone)').matches || navigator.standalone === true; }, get ios() { return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); },
      async go() {
        const I = A.install; if (I.ask) { const e = I.ask; I.ask = null; e.prompt(); const r = await e.userChoice.catch(() => null); if (r && r.outcome === 'accepted') M.desk.draw(); return; }
        const steps = I.ios ? ['اضغط زر المشاركة بالمتصفح (مربع وفوقه سهم)', 'انزل بالقائمة واختر «إضافة إلى الشاشة الرئيسية»', 'اضغط «إضافة»'] : ['افتح قائمة المتصفح (الثلاث نقاط)', 'اختر «إضافة إلى الشاشة الرئيسية» أو «تثبيت التطبيق»', 'أكّد الإضافة'];
        M.sheet(h('div', h('p', { style: { 'line-height': '1.8' } }, 'يصير عندك أيقونة، ويفتح بشاشة كاملة وبدون نت.'), h('ol.stp', steps.map((t) => h('li', t)))), { title: 'مذكرتي على جوالك' });
      } },

    settings() {
      const seg = (k, L, cur, set) => { const r = h('div.sg', { role: 'group' }, L.map(([v, ic, t]) => h('button', { type: 'button', 'aria-pressed': String(cur === v), onclick: () => { set(v); [...r.children].forEach((c, i) => c.setAttribute('aria-pressed', String(L[i][0] === v))); } }, ic ? h('i', { html: M.ic(ic, 18) }) : null, t))); return r; };
      const mats = h('div.mats', [['green', '#1d6b5a', 'أخضر'], ['blue', '#2c5a94', 'أزرق'], ['pink', '#b4557a', 'وردي'], ['grey', '#59616c', 'رمادي'], ['black', '#191c21', 'أسود']].map(([k, c, l]) => h('button', { type: 'button', 'aria-label': l, title: l, 'aria-pressed': String(root.dataset.mat === k), style: { '--c': c }, onclick: (e) => { M.pref.set('mat', k); theme(); for (const x of mats.children) x.setAttribute('aria-pressed', String(x === e.currentTarget)); } })));
      const last = M.pref.get('backup', 0), rows = h('div',
        h('div.st-r', h('span', 'الإضاءة'), seg('theme', [['light', 'sun', 'نهار'], ['dark', 'moon', 'ليل'], ['auto', null, 'حسب الجهاز']], M.pref.get('theme', 'auto'), (v) => { M.pref.set('theme', v); theme(); })),
        h('div.st-r', h('span', 'لون اللوح'), mats),
        h('div.st-r', h('span', 'نسخة احتياطية', h('p.sm', last ? 'آخر وحدة ' + M.ago(last) : 'ملف واحد فيه كل كتبك وصورك')), h('button.btn', { type: 'button', onclick: M.backup.save }, 'احفظ ملف'), h('button.btn.q', { type: 'button', onclick: () => { d.close(); M.backup.load(); } }, 'رجّع من ملف')),
        A.install.on || !M.screen.finger ? null : h('div.st-r', h('span', 'مذكرتي على جوالك', h('p.sm', 'شاشة كاملة، ويفتح بدون نت')), h('button.btn', { type: 'button', onclick: () => { d.close(); A.install.go(); } }, 'ثبّته')),
        h('div.keys-w', h('h3', { style: { margin: '18px 0 6px', 'font-size': '17px' } }, 'اختصارات الكيبورد'), h('div.keys', [['بحث', 'Ctrl K'], ['تراجع', 'Ctrl Z'], ['كل الأدوات', '/'], ['عنوان', '# ومسافة'], ['نقاط', '- ومسافة'], ['مهمة', '[] ومسافة'], ['حدّد المهم', 'Ctrl Shift H'], ['غطِّ الكلمة', 'Ctrl Shift K'], ['قلب صفحة الدفتر', 'PageDown'], ['قلم الدفتر، ممحاة', 'P ، E']].map(([a, b]) => h('div', h('span', a), h('kbd', b))))));
      const d = M.sheet(rows, { title: 'الإعدادات' });
    },

    account() {
      const C = M.cloud; if (!C.user) return login();
      const say = { ok: ['cloud', 'كل شي محفوظ بحسابك'], busy: ['cloudup', 'نحفظ آخر تعديلاتك'], load: ['cloudup', 'نجيب كتبك'], part: ['warn', `النص كله محفوظ. ${M.n(C.lost, ['ملف واحد', 'ملفين', 'ملفات', 'ملف'])} من الصور أو التسجيلات باقي على هذا الجهاز بس، لأن مساحة المستند امتلت. الحل بملف firestore.rules`], offline: ['cloudoff', 'ما فيه اتصال. تعديلاتك محفوظة على الجهاز وتطلع أول ما يرجع النت'], full: ['warn', 'وصلت حد المزامنة. كتبك محفوظة على الجهاز، فاحفظ نسخة احتياطية من الإعدادات'], err: ['warn', 'حسابك ما يسمح بالحفظ. راجع قواعد Firestore'] }[C.state] || ['cloud', ''];
      const d = M.sheet(h('div', C.user.name && h('p', { style: { 'font-size': '20px', 'font-weight': '700' } }, C.user.name), h('p', { dir: 'ltr', style: { 'text-align': 'right' } }, C.user.email || ''), h('div.ac-s' + (/warn|off/.test(say[0]) ? '.bad' : ''), h('i', { html: M.ic(say[0], 22) }), h('span', say[1])), h('div.acts', h('button.btn', { type: 'button', onclick: () => { C.now(); d.close(); } }, 'زامن الحين'), h('button.btn.q', { type: 'button', onclick: async () => { d.close(); await C.out(); } }, 'تسجيل خروج'))), { title: 'حسابك' });
    },
  });

  function look(b, title, ok, done, live) {
    const cv = M.cover({ ...b, title: b.title || 'اسم المادة' }), upd = () => { M.coverSync(cv, { ...b, title: b.title || 'اسم المادة' }); live && live(); };
    const form = h('form.mk', { onsubmit: (e) => { e.preventDefault(); d.ok = true; d.close(); } }, h('div.mk-p', h('div', cv)), h('div', M.lookFields(b, upd), h('div.acts', h('button.btn.p', { type: 'submit' }, ok))));
    const d = M.sheet(form, { title, wide: true, onclose: () => { if (d.ok || live) done(); } }); const f = $('input[type=text]', form); f.focus(); if (b.title) f.select();
  }

  /* ---------- الدخول ---------- */
  const ERR = { 'auth/invalid-email': 'صيغة البريد مو صحيحة', 'auth/missing-password': 'اكتب كلمة المرور', 'auth/weak-password': 'كلمة المرور قصيرة، أقل شي ٦ أحرف', 'auth/email-already-in-use': 'هذا البريد مسجل من قبل. ادخل فيه بدل ما تسوي حساب', 'auth/invalid-credential': 'البريد أو كلمة المرور غلط', 'auth/user-not-found': 'ما فيه حساب بهذا البريد', 'auth/wrong-password': 'كلمة المرور غلط', 'auth/too-many-requests': 'محاولات كثيرة. انتظر شوي وجرّب', 'auth/network-request-failed': 'ما قدرنا نوصل لخدمة الحسابات. تأكد من النت' };
  /* فاصلين فوق الورقة: دخول، وحساب جديد. الاسم ينكتب على غلاف الدفتر وأنت تكتبه (o.name)، ولون الغلاف يتغير مع الشاشة (o.mode) */
  function form(done, o = {}) {
    let mode = 'in';
    const field = (id, label, type, ac, more) => { const i = h('input.in', { type, id, autocomplete: ac, 'aria-describedby': 'au-er', ...more }); return Object.assign(h('div.fd', h('label', { for: id }, label), h('div.fd-i', i)), { inp: i }); };
    const nm = field('au-name', 'اسمك', 'text', 'name', { maxLength: 24, dir: 'auto', enterKeyHint: 'next', oninput: () => o.name && o.name(nm.inp.value.trim()) }), em = field('au-email', 'البريد الإلكتروني', 'email', 'username', { dir: 'ltr', inputMode: 'email', enterKeyHint: 'next', spellcheck: false, autocapitalize: 'none' }), pw = field('au-pass', 'كلمة المرور', 'password', 'current-password', { dir: 'ltr', enterKeyHint: 'go', autocapitalize: 'none' });
    /* Enter ينقلك للخانة اللي بعدها لو فاضية */
    for (const [x, z] of [[nm, em], [em, pw]]) x.inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !z.hidden && !z.inp.value) { e.preventDefault(); z.inp.focus(); } });
    const see = h('button.see', { type: 'button', onclick: () => { const on = pw.inp.type === 'password'; pw.inp.type = on ? 'text' : 'password'; see.textContent = on ? 'اخف' : 'أظهر'; see.setAttribute('aria-label', on ? 'اخف كلمة المرور' : 'أظهر كلمة المرور'); pw.inp.focus(); } }, 'أظهر'); see.setAttribute('aria-label', 'أظهر كلمة المرور'); pw.lastChild.append(see);
    const len = h('p.len'), need = () => { const n = pw.inp.value.length; len.classList.toggle('ok', n >= 6); len.replaceChildren(h('i', { html: M.ic(n >= 6 ? 'ok' : 'dash', 16) }), '6 أحرف أو أكثر'.replace('6', M.ar(6))); }; pw.inp.addEventListener('input', need); need();
    const er = h('p.er', { role: 'alert', id: 'au-er' }), go = h('button.btn.p', { type: 'submit' }), fg = h('button.fg', { type: 'button', onclick: () => set('reset', true) }, 'نسيت كلمة المرور'), bk = h('button.fg', { type: 'button', onclick: () => set('in', true) }, 'رجوع للدخول');
    const T = { in: h('button', { type: 'button', onclick: () => set('in', true) }, 'دخول'), up: h('button', { type: 'button', onclick: () => set('up', true) }, 'حساب جديد') }, tabs = h('div.tabs2', T.in, T.up), hd = h('h2'), sub = h('p.sb');
    const all = [nm, em, pw], bad = (f, t) => { all.forEach((x) => { x.classList.toggle('no', x === f); x.inp.setAttribute('aria-invalid', x === f); }); er.classList.remove('ok'); er.textContent = t || ''; if (f) f.inp.focus(); };
    const WORD = { in: ['حيّاك من جديد', 'كتبك تنتظرك مثل ما تركتها.', 'ادخل'], up: ['دفترك باسمك', 'سجّل مرة وحدة، وتلقى كتبك على كل أجهزتك.', 'اعمل حساب'], reset: ['كلمة مرور جديدة', 'اكتب بريدك ونرسل لك رابط تغيّرها منه.', 'أرسل الرابط'] };
    function set(m, move) {
      mode = m; bad(); [hd.textContent, sub.textContent, go.textContent] = WORD[m]; f.dataset.m = m;
      nm.hidden = m !== 'up'; pw.hidden = m === 'reset'; len.hidden = m !== 'up'; fg.hidden = m !== 'in'; bk.hidden = m !== 'reset'; pw.inp.autocomplete = m === 'up' ? 'new-password' : 'current-password';
      for (const k in T) { T[k].classList.toggle('on', k === m || (m === 'reset' && k === 'in')); T[k].setAttribute('aria-pressed', k === m); }
      if (o.mode) o.mode(m, nm.inp.value.trim()); if (move && matchMedia('(hover:hover)').matches) (m === 'up' ? nm : em).inp.focus();
    }
    const f = h('form.au', { noValidate: true, onsubmit: async (e) => {
      e.preventDefault(); const a = em.inp.value.trim(), n = nm.inp.value.trim(), p = pw.inp.value;
      if (mode === 'up' && !n) return bad(nm, 'اكتب اسمك عشان نحطه على الدفتر'); if (!a) return bad(em, 'اكتب بريدك'); if (mode !== 'reset' && !p) return bad(pw, 'اكتب كلمة المرور'); if (mode === 'up' && p.length < 6) return bad(pw, ERR['auth/weak-password']);
      bad(); go.disabled = true; const was = go.textContent; go.textContent = { in: 'ندخلك…', up: 'نجهز دفترك…', reset: 'نرسل…' }[mode];
      try { await M.cloud.sign(mode, a, p, n); if (mode === 'reset') { er.classList.add('ok'); er.textContent = 'لو البريد مسجل عندنا، يوصلك الرابط خلال دقايق. شيّك على الرسائل المزعجة'; } else done(); }
      catch (x) { if (mode === 'reset' && x.code === 'auth/user-not-found') { er.classList.add('ok'); er.textContent = 'لو البريد مسجل عندنا، يوصلك الرابط خلال دقايق. شيّك على الرسائل المزعجة'; } else bad(/email|user-not/.test(x.code) ? em : /password|credential/.test(x.code) ? pw : null, ERR[x.code] || 'صار خطأ غير متوقع، جرّب مرة ثانية'); }
      finally { go.disabled = false; go.textContent = was; }
    } }, tabs, hd, sub, nm, em, pw, len, er, go, h('div.rowb', fg, bk));
    /* الجوال ولوحة المفاتيح مفتوحة: الخانة اللي تكتب فيها تبقى باينة، ومعها زر الدخول. وللاسم نطلع لأول الورقة عشان تشوفه على الغلاف */
    const keep = () => { const a = document.activeElement, w = f.closest('#welcome,.sheet'), fd = f.contains(a) && a.closest('.fd'); if (!M.screen.kb || !fd || !w) return; if (fd === nm) { w.scrollTop = 0; return; } const q = w.getBoundingClientRect(), t = fd.getBoundingClientRect(), z = go.getBoundingClientRect(); w.scrollTop += Math.min(t.top - q.top - 10, Math.max(t.bottom - q.bottom + 12, z.bottom - q.bottom + 12)); };
    const off = M.on('screen', ({ size }) => { if (!f.isConnected) return off(); if (size) { keep(); setTimeout(keep, 80); } }); f.addEventListener('focusin', () => setTimeout(keep, 30));
    set('in'); return f;
  }
  function login() { const d = M.sheet(h('div', form(() => d.close())), { title: 'حسابك' }); d.classList.add('login'); }

  /* ---------- أول زيارة ----------
     الشاشة الكبيرة: الدفتر كامل على اللوح، وجنبه ورقة الدخول. الجوال: الشاشة نفسها هي الغلاف، واسمك على ملصقه.
     كله مسطّح وخفيف، وما فيه شي ينزل من ورا. */
  let fitW = null;
  function welcome() {
    const w = $('#welcome'); if (!w.hidden) return; w.hidden = false; w.classList.remove('bye'); M.screen.lock(true);
    const b = { title: 'مذكرتي', color: '#23262b', skin: 'leather', font: 'hand' }, cv = M.cover(b), tag = h('b', { dir: 'auto' }, b.title);
    const skin = (m, name) => { const up = m === 'up'; b.title = up && name ? `دفتر ${name}` : 'مذكرتي'; b.color = up ? '#1f3a7a' : '#23262b'; M.coverSync(cv, b); tag.textContent = b.title; w.style.setProperty('--cover', b.color); };
    const pen = h('img.wl-p', { src: 'art/t-penfull.webp', alt: '' }), view = h('div.wl-v', { 'aria-hidden': 'true' }, h('div.wl-o', pen, h('div.wl-b', cv)));
    const guest = async () => { M.pref.set('guest', true); if (!Object.keys(M.S.books).length && !Object.keys(M.S.gone).length) try { await M.sample(); } catch (e) { console.warn(e); } bye(); M.desk.draw(); };
    const f = form(() => {}, { mode: skin, name: (n) => skin('up', n) }), slip = h('div.slip', f, h('button.btn.q.big', { type: 'button', id: 'b-guest', onclick: guest }, 'جرّبه بدون حساب'));
    w.replaceChildren(h('div.wl-c', h('i.wl-bn', { 'aria-hidden': 'true' }), view, h('div.wl-t', { 'aria-hidden': 'true' }, tag), slip)); w.scrollTop = 0;
    /* الدفتر ياخذ المكان الباقي كامل، بدون ما ينقص منه شي أو يغطّي عليه شي */
    fitW = () => { const r = view.getBoundingClientRect(); if (r.width) w.style.setProperty('--wk', Math.min(1, r.width / 716, r.height / 862).toFixed(3)); }; fitW(); addEventListener('resize', fitW);
    w.onpointermove = (e) => { if (e.pointerType !== 'mouse' || M.still()) return; const x = e.clientX / innerWidth - 0.5, y = e.clientY / innerHeight - 0.5; view.style.setProperty('--mx', x.toFixed(3)); view.style.setProperty('--my2', y.toFixed(3)); };
  }
  function bye() {
    const w = $('#welcome'); if (w.hidden || w.classList.contains('bye')) return; w.onpointermove = null; if (fitW) { removeEventListener('resize', fitW); fitW = null; } M.screen.hide(); M.screen.lock(false);
    const done = () => { w.hidden = true; w.classList.remove('bye'); w.replaceChildren(); }; if (M.still()) return done(); w.classList.add('bye');
    $('.slip', w).animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(34px)' }], { duration: 240, fill: 'forwards', easing: 'ease-in' }); $('.wl-v', w).animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-26px) scale(.9)' }], { duration: 340, fill: 'forwards', easing: 'ease-in' });
    $('#desk').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420 }); setTimeout(done, 380);
  }

  /* ---------- بعد نقل المذكرات القديمة: وش تغيّر ---------- */
  function news(n) {
    const L = [['books', 'كل مادة صارت كتاب، وكلامها درس. لو كانت فيها أكثر من محاضرة، تقدر تقسمها لدروس من النقاط اللي جنب اسم الدرس'], ['hl', 'حدّد المهم بأقلام كل لون له معنى، وتتجمع لك جنب الدرس'], ['translate', 'ترجم كلمة أو الدرس كله، والكلمات اللي تضيفها تراجعها ببطاقات'], ['bookf', 'اضغط «اعرض الدفتر»، وتنقلب دروسك دفتر تقلب صفحاته وترسم عليه']];
    const d = M.sheet(h('div', h('h2', `نقلنا ${M.n(n, ['مادة وحدة', 'مادتين', 'مواد', 'مادة'])} لكتب`), h('p', 'مذكراتك القديمة باقية مثل ما هي بحسابك، ما انحذف منها شي.'), h('ul', L.map(([ic, t]) => h('li', h('i', { html: M.ic(ic, 24) }), h('span', t)))), h('button.btn.p.big', { type: 'button', onclick: () => d.close() }, 'يلا نبدأ')), { cls: 'news', label: 'وش الجديد' });
  }

  /* ---------- ربط الأزرار ---------- */
  function wire() {
    const S = M.stage, on = (id, f) => $(id).addEventListener('click', f);
    on('#b-find', () => M.find.open()); on('#b-find2', () => M.find.open()); on('#b-set', A.settings); on('#b-user', A.account);
    on('#b-back', () => A.openBook(S.book)); on('#b-edit', () => A.openBook(S.book)); on('#b-prev', () => S.step(-1)); on('#b-next', () => S.step(1)); on('#pg', () => S.goPage(-1));
    on('#b-undo', () => A.undo()); on('#b-redo', () => A.undo(true)); on('#b-rev', () => (M.review.on ? M.review.stop() : M.review.start()));
    for (const id of ['#b-time', '#w-time']) on(id, (e) => { const b = e.currentTarget; M.menu(b, [{ el: M.timer.dial() }], { cls: 'tmm' }); });
    on('#w-find', () => M.find.open()); on('#w-undo', () => A.undo()); on('#w-redo', () => A.undo(true));
    $('#w-tpl').append(...Object.entries(M.TEMPLATES).map(([k, t]) => h('button', { type: 'button', data: { tpl: k } }, t.name)));
    on('#b-zoom', () => S.setZoom(S.zoom > 1 ? 1 : 1.6));
    on('#b-more', (e) => pageMenu(e.currentTarget, S.active));
    S.bk.addEventListener('click', (e) => { const m = e.target.closest('.pg-more'); if (m) pageMenu(m, +m.closest('.pg').dataset.i); });
    M.on('book-open', (b) => { $('#st-name').textContent = b.title; document.title = b.title + ' | مذكرتي'; }); M.on('book-look', (b) => { $('#st-name').textContent = b.title; }); 
    const hist = () => { const c = M.hist.can(); for (const x of ['b', 'w']) { $(`#${x}-undo`).disabled = !c.undo; $(`#${x}-redo`).disabled = !c.redo; } }; M.on('hist', hist); hist();
    M.on('zoom', (z) => { $('#b-zoom').innerHTML = M.ic(z > 1 ? 'zoomout' : 'zoomin', 20); $('#b-zoom').classList.toggle('on', z > 1); });
    M.on('tick', () => { for (const t of [$('#b-time'), $('#w-time')]) { const n = $('.lb2', t), X = M.timer, off = X.state.ph === 'off'; n.textContent = off ? '' : M.clock(X.left()); t.classList.toggle('sq', off); t.classList.toggle('on', X.on); } });
    const cloud = () => { const C = M.cloud, b = $('#b-user'), k = !C.user ? 'user' : { ok: 'cloud', busy: 'cloudup', load: 'cloudup', part: 'warn', offline: 'cloudoff', full: 'warn', err: 'warn' }[C.state] || 'cloud'; b.innerHTML = M.ic(k, 21); b.append(h('span.lb', C.user ? { ok: 'محفوظ', busy: 'يحفظ', load: 'يحمّل', part: 'ناقص صور', offline: 'بدون نت', full: 'ممتلي', err: 'ما ينحفظ' }[C.state] || 'حسابي' : 'ادخل حسابك')); };
    M.on('cloud', cloud); M.on('user', (u) => { cloud(); if (u) { bye(); M.desk.draw(); } else if (!M.pref.get('guest', null)) { M.desk.draw(); welcome(); } }); cloud();
    M.on('remote', (ids) => { if (M.ws.book) { const b = M.S.books[M.ws.book.id]; if (!b || b.trash) return void A.desk(); const mine = M.store.pagesIn(b, M.ws.id); if (b !== M.ws.book || ids.some((x) => mine.includes(x)) || !b.lessons.some((l) => l.id === M.ws.id)) { const on = document.activeElement === M.ws.ed && M.caret.offset(M.ws.ed); M.ws.refresh(); if (on != null && on !== false) M.caret.goto(M.ws.ed, on); } else M.ws.draw(); return; } if (S.book) { const b = M.S.books[S.book.id]; if (!b || b.trash) return void A.desk(); if (S.book !== b) S.book = b; const pg = S.shown().filter((e) => ids.includes(e.dataset.pid)), ed = M.editor.ed(); if (ed && pg.some((p) => p.contains(ed))) { M.caret.put(ed); ed.blur(); } S.refresh(ids); $('#st-name').textContent = b.title; } });
    M.on('migrating', (n) => M.toast(`ننقل مذكراتك للكتب… ${M.ar(n)}`, 20000)); M.on('migrated', ({ n, again }) => { M.toast('خلص النقل', 1500); M.desk.draw(); if (!again) setTimeout(() => news(n), 500); else M.toast(`نزلنا ${M.n(n, ['مادة وحدة', 'مادتين', 'مواد', 'مادة'])} تعدلت بالنسخة القديمة`, 6000); });
    /* كتاب تجريبي عدّلت عليه يصير كتابك، فما ينشال مع الأمثلة وينتقل لحسابك */
    M.on('edited', () => { const b = S.book || M.ws.book; if (b && b.demo) { delete b.demo; M.store.book(b); } });
    M.on('save-failed', () => M.toast('مساحة المتصفح امتلت، وآخر تعديل ما انحفظ. احفظ نسخة احتياطية من الإعدادات', 9000)); M.on('db-lost', () => M.toast('المتصفح يمنع الحفظ على الجهاز. ادخل حسابك عشان ما يضيع شغلك', 9000));
    M.on('book-closed', () => M.desk.side());

    addEventListener('keydown', (e) => {
      const mod = e.ctrlKey || e.metaKey, typing = e.target.closest && e.target.closest('input,textarea,[contenteditable=true]'), dlg = $('dialog[open]');
      if (mod && !e.shiftKey && e.code === 'KeyK') { e.preventDefault(); if (!dlg) M.find.open(); return; } if (dlg || $('.view')) return;
      if (mod && e.code === 'KeyS') { e.preventDefault(); M.emit('settle'); M.store.flush().then(() => M.toast(M.cloud.user ? 'محفوظ' : 'محفوظ على هذا الجهاز', 1500)); if (M.cloud.user) M.cloud.now(); return; }
      if (mod && (e.code === 'KeyZ' || e.code === 'KeyY') && (S.book || M.ws.book) && !(e.target.closest && e.target.closest('input,.nt'))) { e.preventDefault(); A.undo(e.code === 'KeyY' || e.shiftKey); return; }
      if (mod && e.code === 'KeyP' && (S.book || M.ws.book)) { e.preventDefault(); S.book ? M.print$.open(S.book, Math.max(0, S.active)) : M.print$.open(M.ws.book, null, M.ws.id); return; }
      if (M.ws.book && !S.book) { if (e.key === 'Escape') { if (typing) return e.target.blur(); if (M.ws.el.classList.contains('focus')) return $('#w-focus').click(); if (M.ws.el.classList.contains('paneled')) return M.panel.close(); } return; }
      if (S.state !== 'open') return; if (M.review.key(e)) return;
      if (e.key === 'PageDown') { e.preventDefault(); return void S.step(1); } if (e.key === 'PageUp') { e.preventDefault(); return void S.step(-1); }
      if (e.key === 'Escape') { if (M.obj.sel) return M.obj.pick(null); if (typing) return e.target.blur(); if (M.tools.now !== 'type') return M.tools.set('type'); return void A.openBook(S.book); }
      if (typing || mod || e.altKey) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); return void S.step(1); } if (e.key === 'ArrowRight') { e.preventDefault(); return void S.step(-1); }
      if ((e.key === 'Delete' || e.key === 'Backspace') && M.obj.sel) { e.preventDefault(); return M.obj.remove(); }
      const t = { KeyV: 'type', KeyP: 'pen', KeyH: 'marker', KeyE: 'eraser', KeyT: 'tape', KeyN: 'note', KeyI: 'photo', KeyR: 'voice' }[e.code]; if (t) { e.preventDefault(); M.tools.set(t); }
    });
    addEventListener('paste', (e) => { if (!S.book || S.state !== 'open' || (e.target.closest && e.target.closest('input,textarea,[contenteditable=true]')) || $('dialog[open]')) return; const ed = M.editor.target(); if (ed) { e.preventDefault(); M.editor.paste(e.clipboardData); } });
    for (const n of ['dragover', 'drop']) addEventListener(n, (e) => { if ([...(e.dataTransfer.types || [])].includes('Files')) e.preventDefault(); });
  }

  function pageMenu(at, i) {
    const S = M.stage, b = S.book; if (i < 0) return M.menu(at, [{ ic: 'palette', label: 'اسم الكتاب وشكله', fn: () => S.goPage(-2) }, M.screen.phone() ? { ic: 'timer', label: 'مؤقت المذاكرة', fn: () => M.menu(at, [{ el: M.timer.dial() }], { cls: 'tmm' }) } : null, { ic: 'print', label: 'اطبع الدفتر أو احفظه PDF', fn: () => M.print$.open(b) }]);
    const p = () => M.store.ensurePage(b, i), cur = M.S.pages[b.pages[i]] || {}, setRule = (r) => { const x = p(); M.hist.run(b, [x.id], () => { x.rule = r; M.store.page(x); }); S.refresh(); };
    const name = h('input.in', { type: 'text', value: (cur.mark && cur.mark.t) || '', placeholder: 'اسم الفاصل', maxLength: 18, 'aria-label': 'اسم الفاصل', id: 'mk-name' }), mark = (c) => { const x = p(); M.hist.run(b, [x.id], () => { x.mark = c ? { c, t: name.value.trim() } : null; M.store.page(x); }); S.refresh([x.id]); };
    name.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { mark((cur.mark && cur.mark.c) || M.LOOK.marks[0]); M.menuClose(); } });
    /* بالجوال الشريط العلوي ضيق، فالتكبير والمؤقت هنا */
    const more = M.screen.phone() ? [{ ic: S.zoom > 1 ? 'zoomout' : 'zoomin', label: S.zoom > 1 ? 'رجّع الصفحة لمقاسها' : 'كبّر الصفحة', fn: () => S.setZoom(S.zoom > 1 ? 1 : 1.6) }, { ic: 'timer', label: 'مؤقت المذاكرة', fn: () => M.menu(at, [{ el: M.timer.dial() }], { cls: 'tmm' }) }, '-'] : [];
    M.menu(at, [
      ...more,
      { ic: 'pencil', label: 'عدّل هذا الدرس', fn: () => A.openBook(b, { lesson: (M.store.lessonAt(b, i) || {}).id }) }, { ic: 'split', label: 'ابدأ درس جديد من هنا', fn: () => cutHere(b, p()) }, '-',
      { el: h('div.mk-b', h('span.sm', 'فاصل ملوّن على طرف الصفحة'), name, h('div.mn-c', { style: { padding: '10px 0 4px' } }, M.LOOK.marks.map((c) => h('button', { type: 'button', style: { '--c': c }, 'aria-label': 'لون الفاصل', onclick: () => { mark(c); M.menuClose(); } })), cur.mark ? h('button.icb', { type: 'button', 'aria-label': 'شيل الفاصل', html: M.ic('x', 18), style: { width: '32px', height: '32px' }, onclick: () => { mark(null); M.menuClose(); } }) : null)) }, '-',
      { ic: 'lines', label: 'تسطير هذي الصفحة', fn: () => M.menu(at, Object.entries(M.LOOK.rules).map(([r, t]) => ({ label: t, on: (cur.rule || b.rule) === r, fn: () => setRule(r) }))) },
      { ic: 'pagep', label: 'أضف صفحة بعدها', fn: () => { p(); let n; M.hist.run(b, [], () => { n = M.store.newPage(b, i + 1); }); S.refresh(); S.goPage(b.pages.indexOf(n.id)); } },
      { ic: 'print', label: 'اطبعها أو احفظها PDF', fn: () => M.print$.open(b, i) },
      { ic: 'palette', label: 'شكل الدفتر', fn: () => S.goPage(-2) }, '-',
      cur.id ? { ic: 'trash', danger: true, label: 'احذف الصفحة', fn: () => { M.hist.run(b, [cur.id], () => M.store.dropPage(b, cur.id)); S.refresh(); M.toast('انحذفت الصفحة', 6000, { label: 'تراجع', fn: () => A.undo() }); } } : null,
    ]);
  }

  /* صفحة وما بعدها من نفس الدرس يصيرون درس لحالهم */
  function cutHere(b, p) {
    const l = M.store.lesson(b, p.l), ids = M.store.pagesIn(b, l.id), k = ids.indexOf(p.id); if (k <= 0 && !M.store.blank(p)) return M.toast('هذي أول صفحة بالدرس');
    M.hist.run(b, ids.slice(Math.max(0, k)), () => { const n = M.store.newLesson(b, { t: '' }, l.id), first = M.store.pagesIn(b, n.id)[0]; for (const id of ids.slice(k)) { M.S.pages[id].l = n.id; M.store.page(M.S.pages[id]); } if (ids.slice(k).length) M.store.dropPage(b, first); M.store.group(b); M.store.retitle(b, n.id); M.store.book(b); }); M.stage.refresh(); M.toast('صار درس لحاله. اكتب عنوانه بأول الصفحة', 4000);
  }

  /* أرقام مسطرة اللوح */
  function rulers() { if (M.screen.locked) return; const m = $('#mat'), w = innerWidth, n = [], [l, r] = [$('.logo').getBoundingClientRect().left - 60, $('#b-find').getBoundingClientRect().right + 30]; if (w >= 900) for (let i = 1; i * 120 < w / 2; i++) for (const s of [-1, 1]) if (w / 2 + s * i * 120 > r && w / 2 + s * i * 120 < l) n.push(h('i', { style: { left: `calc(50% + ${s * i * 120 + 5}px)`, top: '46px' } }, M.ar(i * 5))); $$('i', m).forEach((x) => x.remove()); m.append(...n); }

  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); A.install.ask = e; });

  /* ---------- التشغيل ---------- */
  async function boot() {
    for (const i of $$('[data-ic]')) { const t = document.createElement('template'); t.innerHTML = M.ic(i.dataset.ic, 20); i.replaceWith(t.content); } $('#b-set').innerHTML = M.ic('gear', 21);
    theme(); rulers(); addEventListener('resize', M.debounce(rulers, 200)); M.on('unlock', rulers);
    M.stage.init(); M.editor.setup(); M.flip.setup(); M.gest.setup(); M.obj.setup(); M.ink.setup(); M.ws.setup(); M.bar.setup(); M.panel.setup(); M.voice.setup(); M.words.setup(); M.review.setup(); M.tools.setup(); M.desk.setup();
    const uid = M.pref.get('uid', null); await M.store.load(uid || 'guest'); M.store.sweep();
    M.page.fonts().then(() => { M.page.measure(); if (M.stage.book) M.stage.refresh(); }); await Promise.race([M.page.fonts(), M.wait(900)]); await M.page.measure();
    M.cloud.waiting = !!uid; wire(); M.desk.draw(); M.timer.init(); M.on('tick', () => { if (!M.timer.on && M.desk.wasOn) M.desk.side(); M.desk.wasOn = M.timer.on; });
    /* جاي من النسخة القديمة وهو مسجل دخول: ننتظر الحساب بدل ما نطلع له شاشة الدخول */
    let was = false; try { was = Object.keys(localStorage).some((k) => /^pro_arabic_notes_v1_(?!guest)./.test(k)); } catch { /* */ }
    if (!uid && !M.pref.get('guest', null)) { if (was) { M.cloud.waiting = true; M.desk.draw(); setTimeout(() => { if (!M.cloud.user && !M.pref.get('guest', null)) { M.cloud.waiting = false; M.desk.draw(); welcome(); } }, 6000); } else welcome(); }
    root.classList.add('ready');
    M.voice.rescue().catch(() => {});
    const r = R.read(); if (r.lv) { trail = [r.lv]; r.lv === 1 ? M.ws.open(r.b, { lesson: (r.b.lessons[r.i] || {}).id, still: true }) : (R.quiet = true, M.stage.open(r.b, { page: r.i })); }
    M.cloud.init();
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !/claude/.test(location.hostname)) {
      navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then((r) => setTimeout(() => r.active && r.active.postMessage({ keep: [location.pathname, ...performance.getEntriesByType('resource').map((x) => x.name)] }), 2500)).catch(() => {});
    }
  }
  boot().catch((e) => { console.error(e); M.toast('صار خطأ بتشغيل الموقع. حدّث الصفحة', 10000); });
}

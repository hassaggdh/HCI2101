/* =========================================================
   timer.js — جلسة المذاكرة
   قرص أحمر ينقص مع الوقت. الافتراضي 40 دقيقة تركيز وآخر 5 للأسئلة.
   الجلسة تكمل حتى لو حدّثت الصفحة، ودقايقك تتجمع لكل يوم.
   ========================================================= */
'use strict';
{
  const { $, $$, h, clamp } = M;
  const PLANS = [[25, 0, '٢٥'], [40, 5, '٤٠ + ٥ أسئلة'], [50, 0, '٥٠']];
  let T = M.pref.get('timer', null) || { ph: 'off', f: 40, q: 5 }, iv = 0, ac = null;
  const keep = () => M.pref.set('timer', T);
  const NS = 'http://www.w3.org/2000/svg', svg = (t, a) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); return e; };

  const left = () => (T.ph === 'off' ? T.f * 60 : T.ph === 'paused' ? T.left : Math.max(0, (T.end - Date.now()) / 1000));
  const pt = (min, r) => { const a = -Math.PI / 2 - (min / 60) * 2 * Math.PI; return [120 + r * Math.cos(a), 120 + r * Math.sin(a)]; };
  /* القطاع يمتد من الصفر عكس عقارب الساعة، وينقص معها */
  const pie = (min, r = 74) => { min = clamp(min, 0, 60); if (min <= 0.01) return ''; if (min >= 59.99) return `M120 ${120 - r}a${r} ${r} 0 1 0 .01 0z`; const [x, y] = pt(min, r); return `M120 120L120 ${120 - r}A${r} ${r} 0 ${min > 30 ? 1 : 0} 0 ${x.toFixed(2)} ${y.toFixed(2)}Z`; };

  function bell(n = 3) {
    try { ac ||= new AudioContext(); ac.resume(); for (let i = 0; i < n; i++) for (const [f, g] of [[880, 0.22], [1318.5, 0.12], [1760, 0.05]]) { const o = ac.createOscillator(), a = ac.createGain(), t = ac.currentTime + i * 0.75; o.frequency.value = f; a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + 0.01); a.gain.exponentialRampToValueAtTime(0.0001, t + 1.3); o.connect(a).connect(ac.destination); o.start(t); o.stop(t + 1.4); } } catch { /* بدون صوت */ }
  }
  const tell = (t) => { M.toast(t, 8000); try { if (document.hidden && window.Notification && Notification.permission === 'granted') new Notification('مذكرتي', { body: t, icon: 'art/icon-192.png', lang: 'ar', dir: 'rtl' }); } catch { /* */ } };
  /* الدقايق تنحسب لليوم اللي بدأت فيه */
  const log = (min) => { if (min < 1) return; const L = M.pref.get('log', {}), d = M.ymd(T.start); L[d] = Math.round((L[d] || 0) + min); M.pref.set('log', L); };

  const X = (M.timer = {
    get on() { return T.ph === 'focus' || T.ph === 'ask'; }, get state() { return T; }, left,
    start(f = T.f, q = T.q) {
      if (X.on) X.stop(true); const n = Date.now(); T = { ph: 'focus', f, q, start: n, end: n + f * 60000, done: 0 }; keep(); go();
      try { ac ||= new AudioContext(); ac.resume(); } catch { /* */ }
      if (window.Notification && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
    },
    pause() { if (!X.on) return; T.left = left(); T.was = T.ph; T.ph = 'paused'; keep(); tick(); },
    resume() { if (T.ph !== 'paused') return; T.ph = T.was || 'focus'; T.end = Date.now() + T.left * 1000; keep(); go(); },
    stop(quiet) { if (T.ph !== 'off') { const w = T.ph === 'paused' ? T.was : T.ph, l = left(); if (w === 'focus') log(T.f - l / 60); if (!quiet) M.toast('وقفت الجلسة'); } T = { ph: 'off', f: T.f, q: T.q }; keep(); tick(); },
    set(f, q = 0) { if (T.ph !== 'off') return; T.f = f; T.q = q; keep(); tick(); },
    /* «جلسة ٤:١٠ – ٤:٥٠» */
    span() { const a = T.start || Date.now(), b = T.ph === 'paused' ? Date.now() + T.left * 1000 : T.end || a + T.f * 60000; return `${M.time(a)} – ${M.time(b + (T.ph === 'focus' ? T.q * 60000 : 0))}`; },
    write() { M.editor.block(`<p><span class="c-red z1">جلسة ${X.span()}</span></p><p><br></p>`); },
    week() { const L = M.pref.get('log', {}), o = []; for (let i = 6; i >= 0; i--) { const d = Date.now() - i * 864e5; o.push([d, L[M.ymd(d)] || 0]); } return o; },

    /* القرص نفسه: يظهر على المكتب وفي قائمة المؤقت داخل الدفتر */
    dial(full) {
      const s = svg('svg', { viewBox: '0 0 240 240', class: 'dial', role: 'slider', tabindex: 0, 'aria-label': 'مدة الجلسة بالدقايق', 'aria-valuemin': 1, 'aria-valuemax': 60 });
      s.append(svg('rect', { x: 4, y: 4, width: 232, height: 232, rx: 48, class: 'd-case' }), svg('circle', { cx: 120, cy: 120, r: 103, class: 'd-face' }));
      for (let i = 0; i < 60; i++) { const big = i % 5 === 0, [a, b] = pt(i, big ? 77 : 78), [c, d] = pt(i, big ? 86 : 83); s.append(svg('path', { d: `M${a} ${b}L${c} ${d}`, class: big ? 'd-t b' : 'd-t' })); }
      for (let i = 0; i < 60; i += 5) { const [x, y] = pt(i, 95), t = svg('text', { x, y: y + 5, class: 'd-n' }); t.textContent = M.ar(i); s.append(t); }
      const p = svg('path', { class: 'd-pie' }), k = svg('g', { class: 'd-k' }); k.append(svg('circle', { cx: 120, cy: 120, r: 19 }), svg('path', { d: 'M120 104v-34', class: 'd-h' })); s.append(p, k);
      const tm = h('b.tm-n'), ph = h('span.tm-p'), box = h('div.tm' + (full ? '.full' : ''), s, h('div.tm-i', tm, ph));
      const acts = h('div.tm-a'), plans = h('div.tm-c', PLANS.map(([f, q, l]) => h('button', { type: 'button', data: { f, q }, onclick: () => (T.ph === 'off' ? X.set(f, q) : null) }, l)));
      box.append(plans, acts);
      const draw = () => {
        if (!box.isConnected && box.was) { off(); return; } if (box.isConnected) box.was = true;
        const l = left(); p.setAttribute('d', pie(l / 60)); box.dataset.ph = T.ph === 'paused' ? T.was : T.ph; k.setAttribute('transform', `rotate(${-(l / 60) * 6} 120 120)`);
        s.setAttribute('aria-valuenow', Math.ceil(l / 60)); s.setAttribute('aria-valuetext', Math.ceil(l / 60) + ' دقيقة'); tm.textContent = T.ph === 'off' ? M.n(T.f, ['دقيقة', 'دقيقتين', 'دقايق', 'دقيقة']) : M.clock(l);
        ph.textContent = T.ph === 'off' ? (T.q ? `وبعدها ${M.ar(T.q)} دقايق أسئلة` : 'لف القرص للمدة اللي تبيها') : T.ph === 'paused' ? 'موقوفة' : T.ph === 'ask' ? 'وقت الأسئلة' : X.span();
        for (const b of plans.children) b.setAttribute('aria-pressed', String(+b.dataset.f === T.f && +b.dataset.q === T.q)); plans.hidden = T.ph !== 'off';
        const key = T.ph + !!(M.stage && M.stage.book); if (acts.dataset.k !== key) { acts.dataset.k = key; acts.replaceChildren(...(T.ph === 'off' ? [h('button.btn.p', { type: 'button', onclick: () => X.start() }, 'ابدأ الجلسة')] : [T.ph === 'paused' ? h('button.btn.p', { type: 'button', onclick: X.resume }, 'كمّل') : h('button.btn', { type: 'button', onclick: X.pause }, 'وقفة'), h('button.btn.q', { type: 'button', onclick: () => X.stop() }, 'إنهاء'), M.stage.book && T.ph !== 'ask' ? h('button.btn.q', { type: 'button', onclick: () => { M.menuClose(); X.write(); } }, 'اكتب وقتها بالصفحة') : null].filter(Boolean))); }
      };
      const off = M.on('tick', draw); draw();
      const drag = (e) => { const r = s.getBoundingClientRect(), a = Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2); let m = ((-(a + Math.PI / 2) / (2 * Math.PI)) * 60 + 120) % 60; const n5 = Math.round(m / 5) * 5; m = Math.abs(m - n5) < 1 ? n5 : Math.round(m); X.set(clamp(m || 60, 1, 60), 0); };
      s.addEventListener('pointerdown', (e) => { if (T.ph !== 'off') return; e.preventDefault(); s.setPointerCapture(e.pointerId); drag(e); s.onpointermove = drag; }); s.addEventListener('pointerup', () => (s.onpointermove = null)); s.addEventListener('pointercancel', () => (s.onpointermove = null));
      s.addEventListener('keydown', (e) => { const d = { ArrowUp: 5, ArrowLeft: 5, ArrowDown: -5, ArrowRight: -5 }[e.key]; if (d && T.ph === 'off') { e.preventDefault(); e.stopPropagation(); X.set(clamp(Math.round((T.f + d) / 5) * 5, 5, 60), 0); } });
      return box;
    },
    init() { if (T.ph === 'focus' || T.ph === 'ask') go(); else tick(); document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); }); },
  });
  function tick() {
    const l = left();
    if (T.ph === 'focus' && l <= 0) { log(T.f); if (T.q) { const late = Date.now() - T.end; if (late > T.q * 60000) { T = { ph: 'off', f: T.f, q: T.q }; keep(); tell('خلصت الجلسة'); } else { bell(2); T.ph = 'ask'; T.end += T.q * 60000; keep(); tell(`خلص وقت التركيز. الحين ${M.ar(T.q)} دقايق للأسئلة`); } } else { bell(3); tell(`خلصت الجلسة، ${M.minutes(T.f)} تركيز`); T = { ph: 'off', f: T.f, q: T.q }; keep(); } }
    else if (T.ph === 'ask' && l <= 0) { bell(3); tell('خلصت الجلسة كاملة'); T = { ph: 'off', f: T.f, q: T.q }; keep(); }
    if (!X.on) clearInterval(iv);
    const st = $('#strip'); if (st) { const tot = (T.ph === 'ask' || (T.ph === 'paused' && T.was === 'ask') ? T.q : T.f) * 60; st.hidden = T.ph === 'off'; st.dataset.ph = T.ph; st.style.setProperty('--k', T.ph === 'off' ? 0 : left() / tot); }
    M.emit('tick');
  }
  function go() { clearInterval(iv); iv = setInterval(tick, 500); tick(); }
}

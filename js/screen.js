/* =========================================================
   screen.js — الشاشة: الجزء اللي تشوفه منها، ولوحة مفاتيح الجوال
   اللوحة تاخذ نص الشاشة. بالأندرويد الصفحة نفسها تقصر معها، وبالآيفون تبقى بطولها
   والمتصفح يزيحها فوق. هنا نحسب الجزء الظاهر مرة وحدة، وكل شي ياخذ مكانه منه:
   --vt اللي فوقه · --vb اللي تحته · --vh طوله · --vf طول الشاشة بدون اللوحة
   وكلاس kb طول ما اللوحة مفتوحة. فالشاشة تثبت، واللي يتحرك هو الكلام بس.
   ========================================================= */
'use strict';
{
  const root = document.documentElement, vv = window.visualViewport;
  const PICK = /^(button|checkbox|radio|file|range|color|submit|reset|image|hidden)$/;
  const field = (e) => !!e && e !== document.body && (e.isContentEditable || e.tagName === 'TEXTAREA' || (e.tagName === 'INPUT' && !PICK.test(e.type)));
  const css = (k, v) => (v == null ? root.style.removeProperty(k) : root.style.setProperty(k, v));
  let full = innerHeight, wide = innerWidth, last = '', seen = innerHeight, later = 0, y0 = 0;

  const V = (M.screen = {
    kb: false, locked: false, top: 0, low: innerHeight,
    /* آخر لمسة: إصبع ولا ماوس؟ بعض الجوالات تقول إن عندها ماوس، فنصدّق اللمسة نفسها */
    finger: matchMedia('(hover:none)').matches,
    phone: () => innerWidth < 760,
    typing: () => field(document.activeElement),
    hide() { const a = document.activeElement; if (field(a)) a.blur(); },
    /* وأنت داخل الكتاب ينشال المكتب من ورا، فما فيه شي ينزل مع الكتابة. ويرجع على نفس مكانه */
    lock(on) {
      if (on === V.locked) return; V.locked = on;
      if (on) { y0 = scrollY; css('--my', -y0 + 'px'); root.classList.add('locked'); }
      else { root.classList.remove('locked'); css('--my'); scrollTo(0, y0); M.emit('unlock'); }
      read();
    },
  });

  function read() {
    if (vv && vv.scale > 1.02) return;                       // مكبّر بإصبعينه: ما نلمس شي
    const on = field(document.activeElement), lay = innerHeight, vis = vv ? Math.min(lay, Math.round(vv.height)) : lay, off = vv ? Math.max(0, Math.round(vv.offsetTop)) : 0;
    if (innerWidth !== wide) { wide = innerWidth; full = on ? Math.max(lay, Math.round((screen.height || 0) * 0.62)) : lay; }
    /* الطول الأصلي: ما نصغّره واللوحة للحين تنزل */
    clearTimeout(later); if (lay >= full || (!on && full - lay < 120)) full = lay; else if (!on) later = setTimeout(() => { if (!V.typing()) { full = innerHeight; read(); } }, 700);
    const kb = on && (navigator.maxTouchPoints > 0 || V.finger) && full - vis > 120, t = kb || V.locked ? off : 0, b = kb ? Math.max(0, lay - off - vis) : -t, key = [kb, t, b, vis, lay].join();
    if (key === last) return; last = key; const turn = kb !== V.kb;
    V.kb = kb; V.top = t; V.low = kb ? off + vis : lay + t;
    css('--vt', t + 'px'); css('--vb', b + 'px'); css('--vh', kb ? vis + 'px' : null); css('--vf', kb ? full + 'px' : null);
    root.classList.toggle('kb', kb); root.classList.toggle('low', kb && vis < 250);
    /* turn: انفتحت أو انقفلت. size: تغيّر المكان الباقي، مو بس انزاحت الشاشة */
    const size = turn || Math.abs(vis - seen) > 30; if (size) seen = vis; M.emit('screen', { turn, size });
    /* الآيفون أحياناً يترك الصفحة مزاحة بعد ما تنزل اللوحة */
    if (turn && !kb && V.locked) { scrollTo(0, 0); setTimeout(() => { if (!V.kb && V.locked && vv && vv.offsetTop > 0) { scrollTo(0, 1); scrollTo(0, 0); read(); } }, 320); }
  }
  try { history.scrollRestoration = 'manual'; } catch { /* */ }   // مكان المكتب نحفظه بنفسنا
  addEventListener('resize', read); if (vv) { vv.addEventListener('resize', read); vv.addEventListener('scroll', read); }
  addEventListener('focusin', read); addEventListener('focusout', () => setTimeout(read, 120));
  const hand = (on) => { V.finger = on; root.classList.toggle('finger', on); M.emit('hand', on); }; hand(V.finger);
  addEventListener('pointerdown', (e) => { const on = e.pointerType === 'touch'; if (e.pointerType && on !== V.finger) hand(on); }, true);

  /* زر الرجوع بالأندرويد يقفل اللي فوق أول (قائمة، لوحة، درس)، بدل ما يطلعك من الكتاب */
  M.onBack = (fn) => { if (!window.CloseWatcher || !V.finger) return () => {}; let w; try { w = new CloseWatcher(); } catch { return () => {}; } w.onclose = () => fn(); return () => { w.onclose = null; w.destroy(); }; };
}

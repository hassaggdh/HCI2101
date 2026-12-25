/* =========================================================
   util.js — أدوات صغيرة يستخدمها كل الموقع. كل شي تحت M
   ========================================================= */
'use strict';
const M = (window.M = {});

M.$ = (s, r = document) => r.querySelector(s);
M.$$ = (s, r = document) => [...r.querySelectorAll(s)];
M.clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
M.lerp = (a, b, t) => a + (b - a) * t;
M.uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
M.wait = (ms) => new Promise((r) => setTimeout(r, ms));
M.debounce = (fn, ms) => { let t; const f = (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; f.cancel = () => clearTimeout(t); f.now = (...a) => { clearTimeout(t); fn(...a); }; return f; };

/* يبني عنصر: M.h('button.ghost', { onclick }, 'نص', عنصر…) */
M.h = (sel, props, ...kids) => {
  const [tag, ...cls] = sel.split('.');
  const e = document.createElement(tag || 'div');
  if (cls.length) e.className = cls.join(' ');
  if (props && (typeof props !== 'object' || props instanceof Node || Array.isArray(props))) { kids.unshift(props); props = null; }
  for (const k in props || {}) {
    const v = props[k];
    if (v == null || v === false) continue;
    if (k === 'style' && typeof v === 'object') for (const p in v) e.style.setProperty(p, v[p]);
    else if (k === 'data') Object.assign(e.dataset, v);
    else if (k === 'html') e.innerHTML = v;                 // للأيقونات فقط، ما يدخلها نص من المستخدم
    else if (k in e && k !== 'list' && k !== 'form') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(3)) if (c != null && c !== false) e.append(c);
  return e;
};

/* ---------- أرقام وتواريخ ---------- */
M.ar = (n) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);
/* العدد مع معدوده: M.n(3, ['صفحة وحدة','صفحتين','صفحات','صفحة']) */
M.n = (n, [one, two, few, many]) => (n === 1 ? one : n === 2 ? two : M.ar(n) + ' ' + (n % 100 >= 3 && n % 100 <= 10 ? few : many));
M.lessons = (n) => (n ? M.n(n, ['درس واحد', 'درسين', 'دروس', 'درس']) : 'ما فيه دروس');
M.pages = (n) => (n ? M.n(n, ['صفحة وحدة', 'صفحتين', 'صفحات', 'صفحة']) : 'فاضي');
const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
M.day = (t) => { const d = new Date(t); return `${DAYS[d.getDay()]} ${M.ar(d.getDate())} ${MONTHS[d.getMonth()]}`; };
M.time = (t) => { const d = new Date(t), h = d.getHours() % 12 || 12; return M.ar(h + ':' + String(d.getMinutes()).padStart(2, '0')); };
M.clock = (s) => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = String(s % 60).padStart(2, '0'); return M.ar(h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`); };
M.ymd = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
M.ago = (t) => {
  const s = (Date.now() - t) / 1000;
  if (s < 60) return 'الحين';
  if (s < 3600) return 'قبل ' + M.n(Math.floor(s / 60), ['دقيقة', 'دقيقتين', 'دقايق', 'دقيقة']);
  if (s < 86400 && new Date(t).getDate() === new Date().getDate()) return 'قبل ' + M.n(Math.floor(s / 3600), ['ساعة', 'ساعتين', 'ساعات', 'ساعة']);
  const days = Math.round((new Date(M.ymd()) - new Date(M.ymd(t))) / 864e5);
  if (days <= 1) return 'أمس';
  if (days < 7) return 'قبل ' + M.n(days, ['يوم', 'يومين', 'أيام', 'يوم']);
  const d = new Date(t);
  return `${M.ar(d.getDate())} ${MONTHS[d.getMonth()]}`;
};
M.minutes = (m) => { const h = Math.floor(m / 60), r = Math.round(m % 60); return h ? `${M.ar(h)} س${r ? ' ' + M.ar(r) + ' د' : ''}` : `${M.ar(r)} د`; };

/* توحيد النص للبحث: الهمزات والتاء المربوطة والتشكيل ما تفرق */
M.norm = (s) => String(s).toLowerCase().replace(/[\u064b-\u065f\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));

/* ---------- حركة ---------- */
M.ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
M.easeOut = (t) => 1 - Math.pow(1 - t, 3);
M.back = (t) => 1 + 2.4 * Math.pow(t - 1, 3) + 1.4 * Math.pow(t - 1, 2);
M.still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/* يشغّل fn(k) من 0 إلى 1 خلال ms، ويرجع Promise */
M.tween = (ms, fn, ease = (t) => t) => new Promise((done) => {
  if (M.still() || ms <= 0) { fn(1); return done(); }
  const t0 = performance.now();
  const step = () => { const k = M.clamp((performance.now() - t0) / ms); fn(ease(k)); k < 1 ? requestAnimationFrame(step) : done(); };
  step();
});

/* ---------- أحداث داخلية ---------- */
{
  const subs = {};
  M.on = (n, f) => { (subs[n] ||= new Set()).add(f); return () => subs[n].delete(f); };
  M.emit = (n, x) => { for (const f of subs[n] || []) try { f(x); } catch (e) { console.error(e); } };
}

/* ---------- إعدادات هذا الجهاز ---------- */
M.pref = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem('mz.' + k)); return v == null ? d : v; } catch { return d; } },
  set(k, v) { try { v == null ? localStorage.removeItem('mz.' + k) : localStorage.setItem('mz.' + k, JSON.stringify(v)); } catch { /* تصفح خفي */ } },
};

/* ---------- ألوان ---------- */
M.rgb = (hex) => { const h = hex.replace('#', ''); const f = h.length === 3 ? [...h].map((c) => c + c).join('') : h; return [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16)); };
M.lum = (hex) => { const [r, g, b] = M.rgb(hex).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
M.anyRgb = (s) => { if (!s) return null; let m = /rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)(?:[,/\s]+([\d.]+))?/.exec(s); if (m) return m[4] === '0' ? null : [+m[1], +m[2], +m[3]]; m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s.trim()); if (m) return M.rgb(s.trim()); const c = document.createElement('canvas').getContext('2d'); c.fillStyle = '#010203'; c.fillStyle = s; return c.fillStyle === '#010203' ? null : M.rgb(c.fillStyle); };

/* نص العنصر كسطر واحد: كل سطر جديد داخله يصير مسافة */
M.plain = (n) => { const c = n.cloneNode(true); for (const b of c.querySelectorAll('br')) b.replaceWith(' '); return c.textContent.replace(/\s+/g, ' ').trim(); };
M.esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
M.copy = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));

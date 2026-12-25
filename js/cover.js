/* =========================================================
   cover.js — غلاف الدفتر، وبطاقة تغيير شكله
   ========================================================= */
'use strict';
{
  const { h, LOOK } = M;
  const LF = { hand: 'var(--f-hand)', ruqaa: '"Aref Ruqaa"', naskh: '"Thmanyah Serif Text"', sans: 'var(--f-ui)' };

  /* مقاس الاسم على الملصق: الطويل يصغر عشان يدخل */
  const size = (t, font) => { const n = [...t].length, k = font === 'ruqaa' ? 1.16 : 1; return Math.round(k * (n <= 9 ? 60 : n <= 15 ? 50 : n <= 24 ? 42 : n <= 40 ? 35 : 29)); };

  M.cover = (b, opt = {}) => {
    const cv = h('div.cv' + (opt.flat ? '' : '.thick'), { data: { skin: b.skin || 'leather' }, style: { '--cover': b.color } });
    cv.append(h('i.cv-rib'), h('div.cv-skin'), h('div.cv-label', { style: { '--ls': size(b.title || '', b.font) + 'px', '--lf': LF[b.font] || LF.hand } }, h('b', { dir: 'auto' }, b.title || 'بدون اسم')), h('i.cv-band'));
    return cv;
  };
  /* تحديث الغلاف بدون إعادة بنائه (وأنت تغيّر اللون) */
  M.coverSync = (cv, b) => {
    cv.dataset.skin = b.skin || 'leather'; cv.style.setProperty('--cover', b.color);
    const l = cv.querySelector('.cv-label'); l.style.setProperty('--ls', size(b.title || '', b.font) + 'px'); l.style.setProperty('--lf', LF[b.font] || LF.hand); l.firstChild.textContent = b.title || 'بدون اسم';
  };

  /* حقول الشكل: تُستخدم في بطانة الدفتر وفي نافذة «دفتر جديد» */
  M.lookFields = (b, change) => {
    const box = h('div.look');
    const set = (k, v) => { b[k] = v; change(k); sync(); };
    const group = (k, items, make) => h('div.' + (k === 'color' ? 'sw' : 'op'), { role: 'group' }, items.map(make));
    const btn = (k, v, label, extra = {}) => h('button', { type: 'button', data: { k, v }, 'aria-label': label, onclick: () => set(k, v), ...extra });
    const name = h('input', { type: 'text', value: b.title, maxLength: 60, 'aria-label': 'اسم الدفتر', placeholder: 'اسم المادة', id: 'bk-name' });
    name.oninput = () => { b.title = name.value.trim() || 'بدون اسم'; change('title'); };
    const custom = h('label', { title: 'لون ثاني' }, h('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(b.color) ? b.color : '#1f3a6e', 'aria-label': 'لون ثاني', oninput: (e) => set('color', e.target.value) }));
    const colors = group('color', LOOK.colors, (c) => btn('color', c, 'لون ' + c, { style: { '--c': c } })); colors.append(custom);
    const opts = (k, map) => group(k, Object.entries(map), ([v, t]) => { const e = btn(k, v, t); e.append(t); if (k === 'font') e.style.fontFamily = LF[v]; return e; });
    const row = (t, c) => h('div.fl', h('span', t), c);
    box.append(row('المادة', name), row('الغلاف', colors), row('الخامة', opts('skin', LOOK.skins)), row('التسطير', opts('rule', LOOK.rules)), row('الورق', opts('tone', LOOK.tones)), row('الخط', opts('font', LOOK.fonts)));
    function sync() {
      for (const e of box.querySelectorAll('[data-k]')) e.setAttribute('aria-pressed', String(b[e.dataset.k] === e.dataset.v));
      custom.classList.toggle('on', !LOOK.colors.includes(b.color));
    }
    sync();
    return box;
  };

  M.endpaper = (b, change, opt = {}) => {
    const el = h('div.pg.pg-r.endp', { style: { '--cover': b.color }, data: { tone: 'cream', font: b.font } });
    const n = M.store.written(b);
    const card = h('div.card', h('h3', 'هذا الدفتر'), opt.still ? h('p') : M.lookFields(b, (k) => { el.style.setProperty('--cover', b.color); change(k); }), h('p.ft', `${n ? 'مكتوب فيه ' + M.pages(n) : 'باقي فاضي'}. بدأته ${M.day(b.at)}.`));
    el.append(card);
    return el;
  };
}

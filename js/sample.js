/* =========================================================
   sample.js — كتب الأمثلة لأول زيارة بدون حساب (demo: true)
   ما تدخل حسابك أبداً، وتنشال بضغطة من المكتب
   ========================================================= */
'use strict';
M.sample = async () => {
  const T = M.store, day = 864e5, now = Date.now();
  const book = (o) => T.newBook({ demo: true, at: now - 9 * day, ...o });
  const lesson = (b, o, ago) => { const l = T.newLesson(b, o); l.at = l.up = now - ago * day; for (const id of T.pagesIn(b, l.id)) M.S.pages[id].at = l.at; return l; };
  /* رسمة قانون فيتس كصورة، بدون ما نحمّل ملف */
  const c = document.createElement('canvas'); c.width = 900; c.height = 560; const g = c.getContext('2d');
  g.fillStyle = '#eef3fb'; g.fillRect(0, 0, 900, 560); g.lineCap = 'round'; g.direction = 'rtl'; g.textAlign = 'center';
  g.strokeStyle = '#9fb2d8'; g.lineWidth = 4; g.setLineDash([4, 18]); g.beginPath(); g.moveTo(150, 392); g.quadraticCurveTo(380, 250, 604, 212); g.stroke(); g.beginPath(); g.moveTo(150, 392); g.quadraticCurveTo(360, 420, 560, 430); g.stroke(); g.setLineDash([]);
  g.fillStyle = '#2447cf'; g.beginPath(); g.roundRect(606, 118, 214, 150, 26); g.fill(); g.fillStyle = '#c9463c'; g.beginPath(); g.roundRect(566, 410, 74, 44, 12); g.fill();
  g.fillStyle = '#fff'; g.font = '700 38px "Thmanyah Sans",sans-serif'; g.fillText('هدف كبير', 713, 206); g.fillStyle = '#1b2340'; g.font = '500 32px "Thmanyah Sans",sans-serif'; g.fillText('أسرع', 713, 318); g.fillText('أبطأ', 604, 506);
  g.fillStyle = '#1b2340'; g.beginPath(); g.moveTo(120, 352); g.lineTo(120, 452); g.lineTo(146, 428); g.lineTo(164, 466); g.lineTo(182, 458); g.lineTo(165, 421); g.lineTo(200, 419); g.closePath(); g.fill();
  const pic = await new Promise((r) => c.toBlob(r, 'image/webp', 0.9)).then((b) => M.media.add(b, { w: 900, h: 560 }));
  const line = (pts, c = 'red', w = 2.6) => ({ t: 'p', c, w, d: pts.flatMap(([x, y], i) => [Math.round(x * 10), Math.round(y * 10), i ? 5 : 3]) });
  const ring = (cx, cy, rx, ry, c) => line(Array.from({ length: 34 }, (_, i) => { const a = -1.9 + (i / 33) * 6.75; return [cx + rx * Math.cos(a) * (1 + i * 0.0016), cy + ry * Math.sin(a) + i * 0.09]; }), c);

  const w = (a, b, x = '') => ({ id: M.uid(), a, b, x, k: 0, d: 0, at: now }), on = (b, l, k, o) => { const p = M.S.pages[T.pagesIn(b, l.id)[k]]; Object.assign(p, o); T.page(p, false); };
  await M.page.fonts();

  const a = book({ title: 'قوانين التصميم', color: '#1f3a6e' }); lesson(a, { t: 'قانون فيتس', st: 2, w: [w('target', 'هدف', 'The time to reach a target depends on its size and distance.')], html: '<p>كل ما كان الهدف <mark class="h-y">أكبر وأقرب</mark>، صار الوصول له أسرع.</p><blockquote data-k="law">الوقت يزيد مع المسافة، وينقص مع حجم الهدف.</blockquote><p>The time to reach a target depends on its size and distance.</p><p class="tr" dir="auto">الوقت اللازم للوصول إلى الهدف يعتمد على حجمه ومسافته.</p><p>يعني الزر المهم يكون <span class="hid">كبير</span> وقريب من <span class="hid">الإبهام</span>.</p>' + `<figure class="pic" data-m="${pic.id}" data-r="1.607" data-w="70"></figure>` + '<h2>أطبقه وين؟</h2><ul><li>زر الشراء بأسفل شاشة الجوال</li><li>أطراف الشاشة أسهل، لأن المؤشر يوقف عندها</li></ul><p><mark class="h-p">يجي عليه سؤال: ليش زر الإغلاق الصغير مزعج؟</mark></p>' }, 6);
  const a2 = lesson(a, { t: 'هيك وميلر', st: 1, html: '<h2>قانون هيك</h2><p>كل ما زادت <span class="hid">الخيارات</span>، طال وقت <span class="hid">القرار</span>.</p><blockquote data-k="ex">قائمة فيها ٣٠ قسم أبطأ من ٥ أقسام وداخلها فروع.</blockquote><h2>قانون ميلر</h2><p>الذاكرة القصيرة تشيل تقريباً <mark class="h-g">سبع عناصر</mark>، زايد أو ناقص اثنين.</p><p dir="auto">Chunking: group digits so they are easier to recall.</p><h2>مهام</h2><ul class="todo"><li class="done">ألخص الفصل الأول</li><li>أصوّر مثالين من تطبيقات أستخدمها</li><li>أراجع قبل الاختبار بالشريط</li></ul>', w: [w('Chunking', 'التجميع', 'Chunking: group digits so they are easier to recall.'), w('recall', 'يتذكر', 'Chunking: group digits so they are easier to recall.')] }, 5);
  on(a, a2, 0, { objs: [{ id: M.uid(), k: 'note', x: 34, y: 588, w: 170, hh: 100, c: '#ffc9dc', x$: 'جات بالاختبار اللي فات!', rot: -3 }], ink: [ring(345, 175, 46, 17, 'red')] });
  const a3 = lesson(a, { t: 'التشابه والقرب', html: '<p>العناصر القريبة من بعضها نشوفها <span class="hid">مجموعة وحدة</span>.</p><p>واللي تتشابه بالشكل أو اللون نحسها تسوي <span class="hid">نفس الوظيفة</span>.</p><table><tbody><tr><th>القانون</th><th>يعتمد على</th></tr><tr><td>القرب</td><td>المسافة</td></tr><tr><td>التشابه</td><td>اللون والشكل</td></tr></tbody></table><p><mark class="h-o">وش الفرق بينه وبين قانون المنطقة المشتركة؟</mark></p>' }, 4);
  on(a, a3, 0, { ink: [...[0, 1, 2].flatMap((r) => [0, 1, 2].map((q) => ring(330 + q * 26, 550 + r * 26, 8, 8, 'blu'))), ...[0, 1, 2].flatMap((r) => [0, 1, 2].map((q) => ring(150 + q * 26, 550 + r * 26, 8, 8, 'blu')))] });

  const d = book({ title: 'Data Visualization', color: '#e8893a', skin: 'linen', rule: 'grid', font: 'sans' }), d1 = lesson(d, { t: 'Choosing a chart', st: 1, html: '<p>Start from the <mark class="h-y">question</mark>, not from the chart type.</p><ul><li><b>Compare:</b> bars, sorted</li><li><b>Over time:</b> line</li><li><b>Relationship:</b> scatter</li><li><b>Part of a whole:</b> stacked bar</li></ul><blockquote data-k="warn">المحور في الأعمدة لازم يبدأ من <span class="hid">الصفر</span>، والخط مو شرط.</blockquote>', w: [w('scatter', 'نقاط متناثرة', 'Relationship: scatter'), w('stacked', 'مكدّس', 'Part of a whole: stacked bar')] }, 3);
  on(d, d1, 0, { ink: [line([[90, 640], [90, 480]], 'ink'), line([[90, 640], [300, 640]], 'ink'), ...[[110, 592], [146, 560], [182, 530], [218, 500]].map(([x, y]) => line([[x, 640], [x, y], [x + 22, y], [x + 22, 640]], 'blu', 3))] });
  lesson(d, { t: 'مشروع المدارس', html: '<p>أجمع عدد المعلمين لكل منطقة:</p><pre>teachers = df.groupby("region")["count"].sum()<br>teachers.sort_values().plot.barh()</pre><h2>المهام</h2><ul class="todo"><li>أنظف بيانات المدارس</li><li class="done">أختار الألوان</li></ul>' }, 2);

  const e = book({ title: 'كلمات إنجليزي', color: '#72d391', rule: 'dots', tone: 'white' });
  lesson(e, { t: 'الأسبوع الأول', html: '<p>The door has a clear affordance: a flat plate means push.</p><p>We need a consistent threshold before we alert the user.</p><p>He was reluctant to share his notes.</p>', w: [w('affordance', 'دلالة على طريقة الاستخدام', 'The door has a clear affordance: a flat plate means push.'), w('threshold', 'حد أدنى، عتبة', 'We need a consistent threshold before we alert the user.'), w('consistent', 'ثابت على نمط واحد', 'We need a consistent threshold before we alert the user.'), w('reluctant', 'متردد', 'He was reluctant to share his notes.')] }, 1);
  for (const [b, h] of [[a, 3], [d, 26], [e, 70]]) { b.up = now - h * 36e5; T.book(b, false); }
  M.store.newShelf('المستوى السادس'); const s = M.store.shelves()[0]; const bs = M.store.books(); bs[0].shelf = bs[1].shelf = s.id; bs.forEach((b) => T.book(b, false));
  await M.store.flush();
};

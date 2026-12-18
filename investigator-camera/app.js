{
'use strict';
const $ = (i) => document.getElementById(i);
const E = window.CamEngine, FEATS = E.FEATS;
const vid = $('vid'), ov = $('ov'), octx = ov.getContext('2d'), tl = $('tl');
const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const fmt = (s) => { s = Math.max(0, s || 0); return Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0'); };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cap = (id, cls, title) => { const el = $(id); el.className = cls; if (title) el.title = title; };

let holistic = null, ready = false, busy = false, lastT = -1, sendT = 0, sendBs = null, isCam = false, stream = null;
let S = null, fpsN = 0, fpsT = performance.now(), qi = {};
// الصوت: للملف = PCM كامل + إطارات محسوبة مسبقاً، للكاميرا = التقاط مباشر
let fileAudio = null, aPtr = 0, liveAudio = null, livePCM = [], liveFrames = [];

/* ---------- النماذج ---------- */
async function loadModels() {
  if (holistic) return;
  if (typeof Holistic === 'undefined') { $('status').textContent = 'تعذّر تحميل مكتبة MediaPipe'; return; }
  $('status').textContent = 'جارٍ تحميل نماذج الحركة والوجه…';
  holistic = new Holistic({ locateFile: (f) => 'mp/' + f + (/\.(js|wasm)$/.test(f) ? '' : '.txt') });
  holistic.setOptions({ modelComplexity: 1, smoothLandmarks: true, refineFaceLandmarks: false, minDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
  holistic.onResults(onResults);
  CamLearned.init((st, m) => { if (st === 'ok') { $('capLearned').hidden = false; cap('capLearned', 'on', 'نموذج مدرّب: ' + (m.name || '')); } });
  try {
    await holistic.initialize(); cap('capPose', 'on');
    // بعد Holistic وليس معه: تحميلهما معاً يتعارض في وحدة wasm
    // تعابير الوجه تُحمّل في الخلفية؛ التحليل يبدأ بدونها وتُضاف عند جاهزيتها
    cap('capFace', '', 'جارٍ تحميل نموذج تعابير الوجه…');
    CamFace.init((st, info) => cap('capFace', st === 'ok' ? 'on' : 'off', st === 'ok' ? 'Face Landmarker: 52 تعبيراً' : 'تعابير الوجه غير متاحة: ' + info))
      .catch((e) => cap('capFace', 'off', 'تعابير الوجه غير متاحة: ' + e.message));
    ready = true; $('status').textContent = 'النماذج جاهزة';
    $('bStart').disabled = false; $('bPlay').disabled = isCam;
  } catch (e) { $('status').textContent = 'فشل تحميل النموذج: ' + e.message; holistic = null; }
}

/* ---------- المصدر ---------- */
$('bFile').onclick = () => $('file').click();
$('file').onchange = async (e) => {
  const f = e.target.files[0]; if (!f) return;
  stopCam(); isCam = false;
  vid.srcObject = null; vid.src = URL.createObjectURL(f); vid.muted = true;
  vid.playbackRate = +$('speed').value;
  document.documentElement.style.setProperty('--mirror', 'none');
  $('bMute').hidden = false;
  showStage(); loadModels();
  fileAudio = null; cap('capAudio', '', 'جارٍ تحليل الصوت…');
  try {
    fileAudio = await CamAudio.decodeFile(f);
    cap('capAudio', fileAudio ? 'on' : 'off', fileAudio ? 'الصوت: ' + Math.round(fileAudio.duration) + ' ث' : 'الفيديو بدون صوت');
  } catch (err) { cap('capAudio', 'off', err.message); }
};
$('bCam').onclick = async () => {
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 }, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  } catch (e) {
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 } }); }
    catch (e2) { $('status').textContent = 'الكاميرا غير متاحة هنا. استخدم رفع فيديو، أو افتح الموقع من رابط https أو localhost.'; return; }
  }
  isCam = true; vid.src = ''; vid.srcObject = stream; vid.muted = true;
  document.documentElement.style.setProperty('--mirror', 'scaleX(-1)');
  showStage(); await vid.play(); loadModels();
  if (stream.getAudioTracks().length) {
    liveAudio = CamAudio.live(stream, (db, f0, chunk) => {
      const t = vid.currentTime - 0.06;
      liveFrames.push({ t, db, f0 });
      livePCM.push({ t, pcm: Float32Array.from(chunk) });
      if (livePCM.length > 60000) { livePCM.splice(0, 10000); liveFrames.splice(0, Math.max(0, liveFrames.length - 50000)); } // آخر 20 دقيقة تقريباً
      $('vuBar').style.height = Math.max(0, Math.min(100, (db + 70) * 1.6)) + '%';
      if (S && S.phase !== 'idle') S.addAudio(t, db, f0);
    });
    $('vu').hidden = false; cap('capAudio', 'on', 'الميكروفون يعمل');
  } else cap('capAudio', 'off', 'لا يوجد ميكروفون');
};
function stopCam() { if (liveAudio) liveAudio.stop(); liveAudio = null; if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null; $('vu').hidden = true; }
function showStage() { $('empty').hidden = true; $('hud').hidden = false; requestAnimationFrame(loop); }
vid.onloadedmetadata = () => { ov.width = vid.videoWidth; ov.height = vid.videoHeight; $('stage').style.aspectRatio = vid.videoWidth + '/' + vid.videoHeight; };
$('speed').onchange = () => { vid.playbackRate = +$('speed').value; };
$('bPlay').onclick = () => { vid.paused ? vid.play() : vid.pause(); };
$('bMute').onclick = () => { vid.muted = !vid.muted; $('bMute').textContent = vid.muted ? 'سماع الصوت' : 'كتم الصوت'; };
vid.onplay = vid.onpause = () => { $('bPlay').textContent = vid.paused ? 'تشغيل' : 'إيقاف مؤقت'; };
vid.onended = () => { if (S && S.phase !== 'idle') endSession(); };
vid.onseeking = () => { if (S && S.phase !== 'idle' && !isCam && Math.abs(vid.currentTime - lastT) > 1) { vid.currentTime = lastT; $('status').textContent = 'التنقل في الفيديو متاح بعد إنهاء الجلسة'; } };

function getPCM(t0, t1) {
  if (fileAudio && !isCam) { const a = Math.max(0, Math.floor(t0 * 16000)), b = Math.min(fileAudio.pcm.length, Math.ceil(t1 * 16000)); return fileAudio.pcm.slice(a, b); }
  const parts = livePCM.filter((c) => c.t >= t0 && c.t < t1); if (!parts.length) return null;
  const out = new Float32Array(parts.reduce((s, c) => s + c.pcm.length, 0)); let o = 0;
  parts.forEach((c) => { out.set(c.pcm, o); o += c.pcm.length; }); return out;
}

/* ---------- حلقة المعالجة ---------- */
async function loop() {
  if (ready && !busy && !CamFace.loading && vid.readyState >= 2 && !vid.paused && vid.currentTime !== lastT) {
    busy = true; lastT = sendT = vid.currentTime;
    try { sendBs = CamFace.detect(vid, sendT); } catch (e) { sendBs = null; }
    try { await holistic.send({ image: vid }); } catch (e) { console.error(e); }
    busy = false;
  }
  $('hTime').textContent = fmt(vid.currentTime);
  requestAnimationFrame(loop);
}

function onResults(res) {
  fpsN++; const now = performance.now();
  if (now - fpsT > 1000) { $('hFps').textContent = Math.round(fpsN * 1000 / (now - fpsT)) + ' إطار/ث'; fpsN = 0; fpsT = now; }
  draw(res);
  if (S && S.phase !== 'idle') {
    if (fileAudio && !isCam) { const fr = fileAudio.frames; while (aPtr < fr.length && fr[aPtr].t <= sendT) { S.addAudio(fr[aPtr].t, fr[aPtr].db, fr[aPtr].f0); aPtr++; } }
    S.addFrame(res, sendBs, sendT);
  }
}

/* ---------- رسم الهيكل فوق الفيديو ---------- */
const PC = window.POSE_CONNECTIONS || [[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24]];
const HC = window.HAND_CONNECTIONS || [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];
function lines(pts, con, col, w) {
  const W = ov.width, H = ov.height; octx.strokeStyle = col; octx.lineWidth = w; octx.beginPath();
  con.forEach(([a, b]) => { const p = pts[a], q = pts[b]; if (!p || !q || (p.visibility !== undefined && (p.visibility < 0.5 || q.visibility < 0.5))) return; octx.moveTo(p.x * W, p.y * H); octx.lineTo(q.x * W, q.y * H); });
  octx.stroke();
}
function draw(res) {
  const W = ov.width, H = ov.height; if (!W) return;
  octx.clearRect(0, 0, W, H);
  const s = Math.max(1.5, W / 640);
  if (res.poseLandmarks) lines(res.poseLandmarks, PC.filter(([a, b]) => a > 10 && b > 10 && a < 25 && b < 25), '#6aa8ff', 3 * s);
  if (res.faceLandmarks) { octx.fillStyle = 'rgba(63,198,180,.8)'; res.faceLandmarks.forEach((p, i) => { if (i % 2) return; octx.fillRect(p.x * W - s / 2, p.y * H - s / 2, s, s); }); }
  [res.leftHandLandmarks, res.rightHandLandmarks].forEach((h) => { if (h) lines(h, HC, '#f2c14e', 2 * s); });
}

/* ---------- الجلسة ---------- */
const LISTS = { neutral: 'qBase', provocative: 'qProv', investigation: 'qInv' };
const STEP = { neutral: 0, provocative: 1, investigation: 2 };
const list = (id) => $(id).value.split('\n').map((s) => s.trim()).filter(Boolean);
function setStep(n) { [...$('steps').children].forEach((d, i) => { d.className = i < n ? 'done' : i === n ? 'on' : ''; }); }
function ask(text, phase) {
  const prev = S.startQuestion(text, phase, vid.currentTime);
  $('qLbl').textContent = E.QTYPES[phase] + ' · سؤال ' + S.questions.filter((q) => q.phase === phase).length;
  $('qNow').textContent = text;
  $('hPhase').textContent = '● ' + E.QTYPES[phase]; $('hPhase').className = 'rec';
  setStep(STEP[phase]);
  if (prev) afterQuestion(prev);
}
function afterQuestion(q) { CamAssist.onQuestionEnd(S, q).then(() => { renderReport(); drawTL(); }); renderReport(); drawTL(); }
function nextFrom(phase) {
  const L = list(LISTS[phase]);
  const t = L[qi[phase] || 0] || (phase === 'neutral' ? 'حديث محايد' : 'سؤال إضافي ' + ((qi[phase] || 0) + 1));
  qi[phase] = (qi[phase] || 0) + 1; ask(t, phase);
}
$('bStart').onclick = () => {
  S = E.createSession({ threshold: +$('thr').value });
  S.onAlert = onAlert; S.onWindow = onWindow; qi = {}; aPtr = 0;
  if (isCam) liveFrames.filter((f) => f.t >= vid.currentTime - 1).forEach((f) => S.addAudio(f.t, f.db, f.f0));
  CamAssist.reset();
  $('feed').innerHTML = '';
  nextFrom('neutral');
  if (!isCam) vid.play();
  $('bStart').disabled = true; ['bNext', 'bProv', 'bInv', 'bEnd', 'bCustom'].forEach((b) => { $(b).disabled = false; });
  renderAll();
};
$('bNext').onclick = () => nextFrom(S.phase);
function guardBaseline(btn) {
  const bs = S.windows.filter((w) => w.phase === 'neutral').length;
  if (S.baseline || bs >= 20 || btn.dataset.ok) return true;
  btn.dataset.ok = 1; btn.textContent = 'الأساس ' + bs + ' ث فقط · اضغط للمتابعة'; return false;
}
$('bProv').onclick = () => { if (!guardBaseline($('bProv'))) return; $('bProv').disabled = true; $('bProv').textContent = 'الأسئلة الاستفزازية'; nextFrom('provocative'); };
$('bInv').onclick = () => {
  if (!guardBaseline($('bInv'))) return;
  $('bInv').disabled = true; $('bProv').disabled = true; $('bInv').textContent = 'ابدأ التحقيق'; $('bProv').textContent = 'الأسئلة الاستفزازية';
  nextFrom('investigation');
};
$('fCustom').onsubmit = (e) => {
  e.preventDefault(); const t = $('qCustom').value.trim(); if (!t || !S || S.phase === 'idle') return;
  ask(t, S.phase); $('qCustom').value = '';
};
$('bEnd').onclick = endSession;
function endSession() {
  if (!S || S.phase === 'idle') return;
  if (!isCam) vid.pause();
  const q = S.stop(vid.currentTime);
  setStep(3); $('qNow').textContent = 'انتهت الجلسة'; $('qLbl').textContent = 'الحالة';
  $('hPhase').textContent = 'معاينة'; $('hPhase').className = '';
  ['bNext', 'bProv', 'bInv', 'bEnd', 'bCustom'].forEach((b) => { $(b).disabled = true; delete $(b).dataset.ok; });
  $('bStart').disabled = false; $('bStart').textContent = 'جلسة جديدة';
  if (q) afterQuestion(q);
  renderAll(); $('assist').scrollIntoView({ behavior: 'smooth' });
}
$('thr').oninput = () => { $('thrV').textContent = $('thr').value; $('thrTxt').textContent = $('thr').value; if (S) S.opts.threshold = +$('thr').value; drawTL(); };

/* ---------- العرض الحي ---------- */
function onWindow(w) {
  if (w.c != null) {
    $('gVal').textContent = w.c.toFixed(1);
    $('gVal').style.color = w.c >= S.opts.threshold ? css('--alert') : w.c >= 1.5 ? css('--warn') : css('--base');
    $('gTxt').textContent = w.c >= S.opts.threshold ? 'تغير كبير عن الوضع الطبيعي' : w.c >= 1.5 ? 'تغير ملحوظ' : 'قريب من الوضع الطبيعي';
    if (CamLearned.ready) CamLearned.score(w).then((v) => { if (v == null) return; w.learned = v; $('learnedTxt').textContent = ' · النموذج المدرّب: ' + Math.round(v * 100) + '%'; }).catch(() => {});
  } else if (w.phase === 'neutral') {
    $('gVal').textContent = '—'; $('gTxt').textContent = 'جارٍ بناء خط الأساس… ' + S.windows.length + ' ث';
  }
  renderBars(w); drawTL(); if (w.phase !== 'neutral') renderReport();
}
function renderBars(w) {
  $('bars').innerHTML = Object.keys(E.GROUPS).map((g) => {
    const v = w.g ? w.g[g] : null, has = v != null;
    const col = !has ? 'var(--line)' : v >= 2 ? 'var(--alert)' : v >= 1.2 ? 'var(--warn)' : 'var(--base)';
    return `<div class="bar"><span>${E.GROUPS[g]}</span><div class="tr"><i style="width:${has ? Math.min(100, v / 4 * 100) : 0}%;background:${col}"></i></div><em>${has ? v.toFixed(1) : '—'}</em></div>`;
  }).join('');
  const top = w.z ? S.topFeats(w.z, 4, 1.5) : [];
  $('tops').innerHTML = top.map((x) => `<div>${x.z > 0 ? '▲' : '▼'} ${esc(x.text)} <span class="tag" dir="ltr">${x.z > 0 ? '+' : ''}${x.z.toFixed(1)}</span></div>`).join('');
}
function onAlert(a) {
  const q = S.questions.find((x) => x.id === a.q);
  const d = document.createElement('div');
  d.innerHTML = `<small>${fmt(a.t)} · ${esc(q ? q.text : '')}</small><br>${esc(a.top.map((x) => x.text).join('، ') || 'تغير مركّب')}`;
  $('feed').prepend(d);
  $('flash').classList.add('on'); setTimeout(() => $('flash').classList.remove('on'), 900);
}

/* ---------- الخط الزمني ---------- */
const LBLW = 110;
function drawTL() {
  const dpr = devicePixelRatio || 1, W = tl.clientWidth, H = tl.clientHeight;
  tl.width = W * dpr; tl.height = H * dpr;
  const c = tl.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
  c.font = '12px "IBM Plex Sans Arabic",sans-serif'; c.textBaseline = 'middle';
  const ink = css('--ink'), mute = css('--mute'), line = css('--line');
  const groups = Object.keys(E.GROUPS);
  const plotL = 8, plotR = W - LBLW, top = 22, ch = 130, hmTop = top + ch + 12, rowH = Math.max(12, (H - hmTop - 6) / groups.length);
  c.fillStyle = mute; c.textAlign = 'right';
  c.fillText('مؤشر التغير', W - 6, top + ch / 2);
  groups.forEach((g, i) => c.fillText(E.GROUPS[g], W - 6, hmTop + i * rowH + rowH / 2));
  if (!S || !S.windows.length) { c.textAlign = 'center'; c.fillText('ابدأ الجلسة ليظهر الخط الزمني', (plotL + plotR) / 2, top + ch / 2); return; }
  const t0 = S.questions[0].start, t1 = Math.max(S.windows[S.windows.length - 1].t1, t0 + 30);
  const X = (t) => plotR - (t - t0) / (t1 - t0) * (plotR - plotL);
  const Y = (v) => top + ch - Math.min(6, v) / 6 * ch;
  const fill = { neutral: 'rgba(63,198,180,.10)', provocative: 'rgba(242,193,78,.10)', investigation: 'rgba(106,168,255,.10)' };
  const lbl = { neutral: 'م', provocative: 'ا', investigation: 'س' };
  S.questions.forEach((q, i) => {
    const a = X(q.start), b = X(q.end ?? t1);
    c.fillStyle = fill[q.phase]; c.fillRect(b, top, a - b, ch);
    c.strokeStyle = line; c.beginPath(); c.moveTo(a, top); c.lineTo(a, top + ch); c.stroke();
    c.fillStyle = mute; c.textAlign = 'center';
    if (a - b > 18) c.fillText(lbl[q.phase] + (S.questions.filter((x) => x.phase === q.phase).indexOf(q) + 1), (a + b) / 2, top - 10);
  });
  c.strokeStyle = line; c.lineWidth = 1; c.strokeRect(plotL, top, plotR - plotL, ch);
  const thr = S.opts.threshold;
  c.setLineDash([5, 4]); c.strokeStyle = css('--alert'); c.beginPath(); c.moveTo(plotL, Y(thr)); c.lineTo(plotR, Y(thr)); c.stroke(); c.setLineDash([]);
  c.strokeStyle = ink; c.lineWidth = 2; c.beginPath(); let st = false;
  S.windows.forEach((w) => { if (w.c == null) { st = false; return; } const x = X((w.t0 + w.t1) / 2), y = Y(w.c); st ? c.lineTo(x, y) : c.moveTo(x, y); st = true; });
  c.stroke();
  c.fillStyle = css('--alert');
  S.alerts.forEach((a) => { c.beginPath(); c.arc(X(a.t), Y(a.c), 5, 0, 7); c.fill(); });
  c.fillStyle = css('--warn');
  S.questions.forEach((q) => (q.triggers || []).forEach((tr) => { const x = X(tr.at_s); c.beginPath(); c.moveTo(x, top + ch - 2); c.lineTo(x - 6, top + ch + 9); c.lineTo(x + 6, top + ch + 9); c.fill(); }));
  S.windows.forEach((w) => {
    const a = X(w.t0), b = X(w.t1);
    groups.forEach((g, i) => {
      const v = w.g && w.g[g]; if (v == null) return;
      c.fillStyle = `rgba(255,91,79,${Math.min(1, v / 4)})`;
      c.fillRect(b, hmTop + i * rowH, Math.max(1, a - b), rowH - 2);
    });
  });
  tl._map = { t0, t1, plotL, plotR };
}
tl.onclick = (e) => {
  const m = tl._map; if (!m || isCam || (S && S.phase !== 'idle')) return;
  const r = tl.getBoundingClientRect(), x = e.clientX - r.left;
  if (x < m.plotL || x > m.plotR) return;
  vid.currentTime = m.t0 + (m.plotR - x) / (m.plotR - m.plotL) * (m.t1 - m.t0);
};
new ResizeObserver(() => drawTL()).observe(tl);

/* ---------- التقرير ---------- */
const lvCls = (l) => (l === 'تغير كبير' ? 'h' : l === 'تغير ملحوظ' ? 'm' : 'n');
function renderReport() {
  if (!S) return;
  const R = S.questionReport(), st = CamAssist.stats();
  const bs = S.baselineSeconds || S.windows.filter((w) => w.phase === 'neutral').length;
  const trig = R.reduce((s, r) => s + r.triggers.length, 0);
  $('sum').innerHTML = [[fmt(bs), 'مدة خط الأساس'], [R.length, 'أسئلة بعد الأساس'], [S.alerts.length, 'تنبيهات'], [trig, 'مواضع تلعثم'],
    [st.total ? st.accepted + '/' + st.decided : '—', 'اقتراحات مقبولة'], [st.total ? Math.round(st.linked / st.total * 100) + '%' : '—', 'اقتراحات مرتبطة بجملة فعلية']]
    .map(([v, l]) => `<div><b>${esc(v)}</b><span>${l}</span></div>`).join('');
  $('rows').innerHTML = R.length ? R.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.text)}<br><span class="tag" dir="ltr">${fmt(r.start)} – ${fmt(r.end ?? vid.currentTime)}</span></td><td>${E.QTYPES[r.phase]}</td><td><span class="lv ${lvCls(r.level)}">${r.level}</span>${r.learned != null ? `<br><span class="tag">المدرّب: ${Math.round(r.learned * 100)}%</span>` : ''}</td><td>${r.mean == null ? '—' : r.mean.toFixed(1)}</td><td>${r.peak == null ? '—' : r.peak.toFixed(1)}</td><td>${r.latency == null ? '—' : r.latency.toFixed(1) + ' ث'}</td><td>${esc(r.top.map((x) => x.text).join('، ') || '—')}</td><td>${esc(r.triggers.map((x) => x.why).join('، ') || '—')}</td></tr>`).join('')
    : '<tr><td colspan="9" class="tag">لا توجد أسئلة بعد الأساس</td></tr>';
}
function reportText() {
  const R = S.questionReport();
  return ['تقرير جلسة — كاميرا دعم التحقيق', 'تنبيه: المؤشرات تقيس التغير عن خط الأساس الشخصي، وليست حكماً بالصدق أو الكذب. القرار للمحقق.',
    'مدة خط الأساس: ' + fmt(S.baselineSeconds || 0) + ' · التنبيهات: ' + S.alerts.length, '',
    ...R.map((r, i) => `${i + 1}. [${E.QTYPES[r.phase]}] ${r.text} [${fmt(r.start)}–${fmt(r.end)}]\n   المستوى: ${r.level} · المتوسط ${r.mean?.toFixed(1) ?? '—'} · الذروة ${r.peak?.toFixed(1) ?? '—'} · زمن الرد ${r.latency?.toFixed(1) ?? '—'} ث\n   أبرز التغيرات: ${r.top.map((x) => x.text).join('، ') || '—'}\n   مواضع التلعثم: ${r.triggers.map((x) => x.why).join('، ') || '—'}`),
    '', 'الأسئلة المقترحة وقرارات المحقق:',
    ...CamAssist.log.map((l) => `- ${l.question}: ` + l.questions.map((x) => `«${x.edited_text || x.text}» (${{ accepted: 'قُبل', edited: 'عُدّل', ignored: 'تُجوهل' }[x.decision] || 'بلا قرار'})`).join(' ؛ '))].join('\n');
}
async function copy(txt) {
  try { await navigator.clipboard.writeText(txt); $('copyMsg').textContent = 'تم النسخ'; } catch (e) { $('copyMsg').textContent = 'تعذّر النسخ'; }
  setTimeout(() => { $('copyMsg').textContent = ''; }, 2000);
}
function sessionJSON() { const j = S.toJSON(); j.suggestions = CamAssist.log; return j; }
$('bCopyR').onclick = () => S && copy(reportText());
$('bCopyJ').onclick = () => S && copy(JSON.stringify(sessionJSON()));
if (window.self === window.top) {
  $('bDl').hidden = false;
  $('bDl').onclick = () => { if (!S) return; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(sessionJSON())], { type: 'application/json' })); a.download = 'session-' + Date.now() + '.json'; a.click(); };
}
function renderAll() { renderReport(); drawTL(); }

CamAssist.init({ getPCM, seek: (t) => { if (!isCam && (!S || S.phase === 'idle')) { vid.currentTime = t; vid.pause(); } }, onLog: () => renderReport() });
const keyOk = () => cap('capAi', $('apiKey').value.trim() ? 'on' : '', $('apiKey').value.trim() ? 'مفتاح Claude محفوظ' : 'أدخل مفتاح Claude من الإعدادات');
$('apiKey').addEventListener('change', keyOk); keyOk();
const asrOk = () => cap('capAsr', $('asrModel').value === 'off' ? 'off' : '', $('asrModel').value === 'off' ? 'التفريغ متوقف' : 'Whisper يُحمّل عند أول سؤال');
$('asrModel').addEventListener('change', asrOk); asrOk();
renderBars({ g: {}, z: null });
}

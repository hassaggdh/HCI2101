/* محرك التحليل v2
   يحوّل نقاط MediaPipe وتعابير الوجه (blendshapes) وإطارات الصوت إلى ميزات زمنية بنوافذ ثانية واحدة،
   ويطبّعها على خط الأساس الشخصي من الأسئلة المحايدة فقط (median/MAD)، ويُخرج مؤشر تغيّر لكل ميزة
   ومؤشراً مركّباً، ويكشف مواضع التلعثم (وقفات، تأخر بالرد) لكل سؤال.
   لا يحسب أي درجة صدق أو كذب. */
(function (G) {
  'use strict';

  // g = المجموعة (للمؤشر المركّب)، min = أقل انحراف معياري مسموح
  const FEATS = [
    { k: 'blink', g: 'face', n: 'معدل الرمش', up: 'رمش أكثر من المعتاد', down: 'رمش أقل من المعتاد', min: 3 },
    { k: 'brow', g: 'face', n: 'ارتفاع الحاجب', up: 'رفع الحاجبين', down: 'خفض الحاجبين', min: 0.004 },
    { k: 'lips', g: 'face', n: 'انفراج الشفتين', up: 'فتح الفم أكثر', down: 'ضغط الشفتين', min: 0.006 },
    { k: 'bs_browUp', g: 'face', bs: 1, n: 'رفع الحاجب الداخلي', up: 'رفع الحاجبين (قلق/استغراب)', down: 'حاجبان أهدأ', min: 0.03 },
    { k: 'bs_browDown', g: 'face', bs: 1, n: 'تقطيب', up: 'تقطيب الحاجبين', down: 'تقطيب أقل', min: 0.03 },
    { k: 'bs_eyeWide', g: 'face', bs: 1, n: 'اتساع العين', up: 'اتساع العينين', down: 'عينان أقل اتساعاً', min: 0.03 },
    { k: 'bs_eyeSquint', g: 'face', bs: 1, n: 'تضييق العين', up: 'تضييق العينين', down: 'تضييق أقل', min: 0.03 },
    { k: 'bs_mouthPress', g: 'face', bs: 1, n: 'ضغط الشفاه', up: 'ضغط الشفتين', down: 'شفتان مرتخيتان', min: 0.03 },
    { k: 'bs_lipRoll', g: 'face', bs: 1, n: 'شد الشفاه للداخل', up: 'سحب الشفتين للداخل', down: 'شد أقل', min: 0.03 },
    { k: 'bs_frown', g: 'face', bs: 1, n: 'زمّ زوايا الفم', up: 'زوايا الفم للأسفل', down: 'زوايا فم أهدأ', min: 0.03 },
    { k: 'bs_smile', g: 'face', bs: 1, n: 'الابتسام', up: 'ابتسام أكثر', down: 'ابتسام أقل', min: 0.03 },
    { k: 'bs_jaw', g: 'face', bs: 1, n: 'فتح الفك', up: 'فتح الفك أكثر', down: 'فك أثبت', min: 0.03 },
    { k: 'head', g: 'head', n: 'حركة الرأس', up: 'حركة رأس أكثر', down: 'رأس أثبت من المعتاد', min: 0.02 },
    { k: 'yaw', g: 'head', n: 'التفات الرأس', up: 'التفات جانبي أكثر', down: 'نظر مباشر أكثر', min: 0.02 },
    { k: 'pitch', g: 'head', n: 'انخفاض الرأس', up: 'خفض الرأس', down: 'رفع الرأس', min: 0.02 },
    { k: 'hands', g: 'body', n: 'حركة اليدين', up: 'حركة يدين أكثر', down: 'يدان أثبت من المعتاد', min: 0.04 },
    { k: 'touch', g: 'body', n: 'لمس الوجه', up: 'لمس الوجه أو الرقبة أكثر', down: 'لمس وجه أقل', min: 0.08 },
    { k: 'torso', g: 'body', n: 'حركة الجذع', up: 'تململ في الجلسة', down: 'جذع أثبت من المعتاد', min: 0.015 },
    { k: 'lean', g: 'body', n: 'المسافة من الكاميرا', up: 'ميل للأمام', down: 'ميل للخلف', min: 0.01 },
    { k: 'f0', g: 'voice', n: 'طبقة الصوت', up: 'طبقة صوت أعلى', down: 'طبقة صوت أخفض', min: 6 },
    { k: 'loud', g: 'voice', n: 'شدة الصوت', up: 'صوت أعلى', down: 'صوت أخفت', min: 1.5 },
    { k: 'talk', g: 'voice', n: 'نسبة الكلام', up: 'كلام متواصل أكثر', down: 'صمت أكثر أثناء الإجابة', min: 0.12 },
    { k: 'rate', g: 'voice', n: 'سرعة الكلام', up: 'كلام أسرع', down: 'كلام أبطأ', min: 0.4 },
  ];
  const GROUPS = { face: 'الوجه', head: 'الرأس', body: 'الجسم واليدان', voice: 'الصوت' };
  const QTYPES = { neutral: 'محايد', provocative: 'استفزازي', investigation: 'تحقيق' };

  const d2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const vis = (p) => p && (p.visibility === undefined || p.visibility > 0.5);
  const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const quant = (a, q) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * (s.length - 1) + 0.5))]; };
  const mad = (a, m) => median(a.map((x) => Math.abs(x - m)));

  /* ---------- الصوت: كشف الكلام والمقاطع ---------- */
  // frames: [{t, db, f0}] كل 20ms تقريباً
  function speechMask(frames, floor) {
    const thr = Math.max(floor + 10, -55);
    const raw = frames.map((f) => f.db > thr);
    // تمديد 150ms بعد آخر إطار كلام لتجنّب تقطيع الكلمات
    const out = raw.slice(); let hold = 0;
    for (let i = 0; i < raw.length; i++) { if (raw[i]) hold = 8; else if (hold > 0) { out[i] = true; hold--; } }
    return out;
  }
  function segments(frames, floor, minGap) {
    const m = speechMask(frames, floor), segs = [];
    let cur = null;
    for (let i = 0; i < frames.length; i++) {
      if (m[i]) { if (!cur) cur = { t0: frames[i].t, t1: frames[i].t }; cur.t1 = frames[i].t + 0.02; }
      else if (cur) { segs.push(cur); cur = null; }
    }
    if (cur) segs.push(cur);
    const merged = [];
    segs.forEach((s) => { const p = merged[merged.length - 1]; if (p && s.t0 - p.t1 < (minGap || 0.25)) p.t1 = s.t1; else merged.push({ ...s }); });
    return merged.filter((s) => s.t1 - s.t0 >= 0.15);
  }
  function syllables(frames) { // قمم الطاقة كتقريب للمقاطع الصوتية
    let n = 0, last = -1;
    for (let i = 4; i < frames.length - 4; i++) {
      const f = frames[i];
      if (f.db > frames[i - 1].db && f.db >= frames[i + 1].db) {
        let lo = Infinity; for (let j = i - 4; j <= i + 4; j++) if (j !== i) lo = Math.min(lo, frames[j].db);
        if (f.db - lo > 3 && f.t - last > 0.1) { n++; last = f.t; }
      }
    }
    return n;
  }

  function createSession(opts) {
    opts = Object.assign({ windowSec: 1, threshold: 2.5, minAlertWindows: 2, minPause: 1.0, minLatency: 1.5 }, opts || {});
    const S = {
      opts, FEATS, GROUPS, QTYPES,
      windows: [], questions: [], alerts: [], audio: [],
      baseline: null, audioBase: null, hasFace: false, hasAudio: false,
      phase: 'idle', q: null,
      _acc: null, _prev: null, _ear: [], _blinks: [], _blinkOn: false, _hot: 0, _alertOpen: false, _ema: null, _ai: 0,
    };

    S.startQuestion = function (text, phase, t) {
      const prevQ = S.q;
      if (prevQ) prevQ.end = t;
      if (phase !== 'neutral' && !S.baseline) S.computeBaseline();
      S.phase = phase;
      S.q = { id: S.questions.length + 1, text, phase, start: t, end: null };
      S.questions.push(S.q);
      if (prevQ) S.analyzeQuestion(prevQ);
      return prevQ;
    };
    S.stop = function (t) {
      const q = S.q; if (q) q.end = t; flush(t, true);
      if (!S.baseline) S.computeBaseline();
      if (q) S.analyzeQuestion(q);
      S.q = null; S.phase = 'idle'; return q;
    };

    // إطار فيديو: res = نتيجة Holistic، bs = blendshapes {اسم: قيمة} أو null
    S.addFrame = function (res, bs, t) {
      const f = frameFeatures(res, t);
      if (bs) { S.hasFace = true; Object.assign(f, bsFeatures(bs)); }
      if (!S._acc) S._acc = newAcc(t);
      const A = S._acc; A.frames++;
      for (const k in f) if (f[k] != null && isFinite(f[k])) { A.sums[k] = (A.sums[k] || 0) + f[k]; A.cnt[k] = (A.cnt[k] || 0) + 1; }
      if (t - A.t0 >= opts.windowSec) flush(t);
      return f;
    };
    // إطار صوت كل ~20ms: db = الشدة بالديسيبل، f0 = طبقة الصوت (Hz) أو 0
    S.addAudio = function (t, db, f0) { S.hasAudio = true; S.audio.push({ t, db, f0 }); };
    S.noiseFloor = function (t) {
      const a = S.audio, from = t == null ? 0 : t - 60; const v = [];
      for (let i = a.length - 1; i >= 0 && a[i].t >= from; i--) v.push(a[i].db);
      return v.length ? quant(v, 0.1) : -70;
    };
    function audioIn(t0, t1) {
      const a = S.audio; let lo = 0, hi = a.length;
      while (lo < hi) { const m = (lo + hi) >> 1; if (a[m].t < t0) lo = m + 1; else hi = m; }
      const out = []; for (let i = lo; i < a.length && a[i].t < t1; i++) out.push(a[i]); return out;
    }
    S.audioIn = audioIn;

    function newAcc(t) { return { t0: t, sums: {}, cnt: {}, frames: 0 }; }

    function bsFeatures(b) {
      const g = (n) => b[n] || 0, avg = (a, c) => (g(a) + g(c)) / 2;
      return {
        bs_browUp: g('browInnerUp') * 0.6 + avg('browOuterUpLeft', 'browOuterUpRight') * 0.4,
        bs_browDown: avg('browDownLeft', 'browDownRight'),
        bs_eyeWide: avg('eyeWideLeft', 'eyeWideRight'),
        bs_eyeSquint: avg('eyeSquintLeft', 'eyeSquintRight'),
        bs_mouthPress: avg('mouthPressLeft', 'mouthPressRight'),
        bs_lipRoll: (g('mouthRollLower') + g('mouthRollUpper')) / 2,
        bs_frown: avg('mouthFrownLeft', 'mouthFrownRight'),
        bs_smile: avg('mouthSmileLeft', 'mouthSmileRight'),
        bs_jaw: g('jawOpen'),
      };
    }

    function frameFeatures(res, t) {
      const P = res.poseLandmarks, F = res.faceLandmarks;
      const out = {};
      const prev = S._prev; const dt = prev ? Math.max(1e-3, t - prev.t) : null;
      let sw = null, sm = null;
      if (P && vis(P[11]) && vis(P[12])) { sw = d2(P[11], P[12]); sm = { x: (P[11].x + P[12].x) / 2, y: (P[11].y + P[12].y) / 2 }; out.lean = sw; }
      const scale = sw || (F ? d2(F[234], F[454]) * 2 : null);
      if (F) {
        const fw = d2(F[234], F[454]), fh = d2(F[10], F[152]);
        const ear = (d2(F[159], F[145]) / d2(F[33], F[133]) + d2(F[386], F[374]) / d2(F[362], F[263])) / 2;
        S._ear.push({ t, v: ear }); while (S._ear.length && t - S._ear[0].t > 3) S._ear.shift();
        const ref = median(S._ear.map((e) => e.v));
        const closed = ear < ref * 0.62;
        if (closed && !S._blinkOn) S._blinks.push(t);
        S._blinkOn = closed;
        const midX = (F[234].x + F[454].x) / 2;
        out.yaw = Math.abs(F[1].x - midX) / fw;
        const eyeY = (F[33].y + F[263].y) / 2;
        out.pitch = (F[1].y - eyeY) / Math.max(1e-6, F[152].y - eyeY);
        out.brow = ((F[159].y - F[105].y) + (F[386].y - F[334].y)) / 2 / fh;
        out.lips = d2(F[0], F[17]) / fh;
        if (prev && prev.nose && scale) out.head = d2(F[1], prev.nose) / scale / dt;
      }
      while (S._blinks.length && t - S._blinks[0] > 10) S._blinks.shift();
      if (F) out.blink = S._blinks.length * 6;
      if (P && scale) {
        const wr = [15, 16].map((i) => (vis(P[i]) ? P[i] : null));
        if (prev && prev.wr) {
          let s = 0, n = 0;
          wr.forEach((w, i) => { if (w && prev.wr[i]) { s += d2(w, prev.wr[i]); n++; } });
          if (n) out.hands = s / n / scale / dt;
        }
        const nose = F ? F[1] : P[0];
        const handPts = [];
        [res.leftHandLandmarks, res.rightHandLandmarks].forEach((h) => { if (h) handPts.push(h[8], h[4], h[0]); });
        wr.forEach((w) => { if (w) handPts.push(w); });
        out.touch = handPts.some((h) => d2(h, nose) < scale * 0.45) ? 1 : 0;
        if (prev && prev.sm && sm) out.torso = d2(sm, prev.sm) / scale / dt;
        S._prev = { t, nose: F ? F[1] : null, wr, sm };
      } else S._prev = { t, nose: F ? F[1] : null, wr: null, sm: null };
      return out;
    }

    function audioFeatures(t0, t1) {
      const fr = audioIn(t0, t1); if (fr.length < 5) return {};
      const floor = S.noiseFloor(t1), m = speechMask(fr, floor);
      const sp = fr.filter((_, i) => m[i]);
      const out = { talk: sp.length / fr.length };
      if (sp.length >= 5) {
        out.loud = sp.reduce((s, f) => s + f.db, 0) / sp.length;
        const v = sp.map((f) => f.f0).filter((x) => x > 0);
        if (v.length >= 3) out.f0 = median(v);
        out.rate = syllables(sp) / Math.max(0.2, sp.length * 0.02);
      }
      return out;
    }

    function flush(t, final) {
      const A = S._acc; if (!A || !A.frames) { S._acc = null; return; }
      const w = { t0: A.t0, t1: t, phase: S.phase, q: S.q ? S.q.id : null, f: {}, z: {}, c: null, g: {}, frames: A.frames };
      for (const k in A.sums) w.f[k] = A.sums[k] / A.cnt[k];
      Object.assign(w.f, audioFeatures(A.t0, t));
      S._acc = final ? null : newAcc(t);
      if (S.phase === 'idle') return;
      if (S.baseline && S.phase !== 'neutral') score(w);
      S.windows.push(w);
      if (S.onWindow) S.onWindow(w);
    }

    S.computeBaseline = function () {
      const B = {};
      const bw = S.windows.filter((w) => w.phase === 'neutral');
      FEATS.forEach((F) => {
        const v = bw.map((w) => w.f[F.k]).filter((x) => x != null && isFinite(x));
        if (v.length < 5) return;
        const m = median(v);
        B[F.k] = { med: m, sd: Math.max(mad(v, m) * 1.4826, Math.abs(m) * 0.1, F.min), n: v.length };
      });
      S.baseline = B;
      S.baselineSeconds = bw.reduce((s, w) => s + (w.t1 - w.t0), 0);
      // خط الأساس الصوتي: الوقفات وزمن الرد من الأسئلة المحايدة
      const nq = S.questions.filter((q) => q.phase === 'neutral' && q.end != null);
      nq.forEach((q) => { if (!q.audio) q.audio = audioStats(q); });
      const pauses = [].concat(...nq.map((q) => (q.audio ? q.audio.pauses.map((p) => p.dur) : [])));
      const lats = nq.map((q) => q.audio && q.audio.latency).filter((x) => x != null);
      const lm = median(lats);
      S.audioBase = {
        pauseP90: pauses.length >= 3 ? quant(pauses, 0.9) : null, pauseMed: median(pauses), nPauses: pauses.length,
        latMed: lm, latSd: lats.length >= 2 ? Math.max(mad(lats, lm) * 1.4826, 0.3) : null, nLat: lats.length,
      };
      return B;
    };

    function score(w) {
      const gs = {};
      FEATS.forEach((F) => {
        const b = S.baseline[F.k], x = w.f[F.k];
        if (!b || x == null) return;
        // عند توفر blendshapes نتجاهل مقابلاتها التقريبية من النقاط
        if ((F.k === 'brow' || F.k === 'lips') && w.f.bs_browUp != null) return;
        const z = Math.max(-6, Math.min(6, (x - b.med) / b.sd));
        w.z[F.k] = z; (gs[F.g] = gs[F.g] || []).push(z);
      });
      const gv = Object.keys(gs).map((g) => { const r = Math.sqrt(gs[g].reduce((s, z) => s + z * z, 0) / gs[g].length); w.g[g] = r; return r; });
      if (!gv.length) return;
      const raw = Math.sqrt(gv.reduce((s, x) => s + x * x, 0) / gv.length);
      S._ema = S._ema == null ? raw : S._ema * 0.5 + raw * 0.5;
      w.c = S._ema;
      if (w.c >= opts.threshold) {
        S._hot++;
        if (S._hot >= opts.minAlertWindows && !S._alertOpen) {
          S._alertOpen = true;
          const a = { id: ++S._ai, t: w.t0, q: w.q, c: w.c, top: topFeats(w.z, 3) };
          S.alerts.push(a); if (S.onAlert) S.onAlert(a);
        }
      } else if (w.c < opts.threshold * 0.8) { S._hot = 0; S._alertOpen = false; }
    }

    function topFeats(z, n, min) {
      return FEATS.filter((F) => z[F.k] != null && Math.abs(z[F.k]) >= (min || 1))
        .sort((a, b) => Math.abs(z[b.k]) - Math.abs(z[a.k])).slice(0, n)
        .map((F) => ({ k: F.k, g: F.g, z: z[F.k], text: z[F.k] > 0 ? F.up : F.down }));
    }
    S.topFeats = topFeats;

    /* ---------- تحليل الصوت لكل سؤال ---------- */
    function audioStats(q) {
      const fr = audioIn(q.start, q.end); if (fr.length < 10) return null;
      const segs = segments(fr, S.noiseFloor(q.end), 0.25);
      if (!segs.length) return { latency: null, pauses: [], speech: 0, segs: [] };
      const pauses = [];
      for (let i = 1; i < segs.length; i++) pauses.push({ at: segs[i - 1].t1, dur: segs[i].t0 - segs[i - 1].t1 });
      return { latency: segs[0].t0 - q.start, pauses, speech: segs.reduce((s, x) => s + x.t1 - x.t0, 0), segs };
    }
    S.audioStats = audioStats;

    // قوة الإشارة: هل تزامن تغيّر الحركة/الوجه مع الموضع الصوتي؟
    function crossCheck(t0, t1) {
      const ws = S.windows.filter((w) => w.t1 > t0 - 2 && w.t0 < t1 + 2 && w.c != null);
      const hits = new Set();
      ws.forEach((w) => FEATS.forEach((F) => { if (F.g !== 'voice' && w.z[F.k] != null && Math.abs(w.z[F.k]) >= 2) hits.add(F.k); }));
      const peak = ws.length ? Math.max(...ws.map((w) => w.c)) : 0;
      const crossed = hits.size > 0 || peak >= 1.5;
      return { crossed, peak, feats: FEATS.filter((F) => hits.has(F.k)).map((F) => F.n) };
    }
    S.crossCheck = crossCheck;

    S.analyzeQuestion = function (q) {
      q.audio = audioStats(q);
      q.triggers = [];
      if (q.phase === 'neutral' || !q.audio) return q;
      const AB = S.audioBase || {};
      const pThr = Math.max(opts.minPause, AB.pauseP90 ? AB.pauseP90 * 1.5 : 0);
      q.audio.pauses.forEach((p) => {
        if (p.dur >= pThr) q.triggers.push({ type: 'pause', at_s: p.at, duration_s: p.dur, why: `وقفة ${p.dur.toFixed(1)} ث` + (AB.pauseP90 ? ` (عادته ${AB.pauseP90.toFixed(1)} ث)` : '') });
      });
      const L = q.audio.latency;
      if (L != null) {
        const lThr = Math.max(opts.minLatency, AB.latMed != null && AB.latSd ? AB.latMed + 2 * AB.latSd : 0);
        if (L >= lThr) q.triggers.push({ type: 'latency', at_s: q.start, duration_s: L, why: `تأخر قبل الرد ${L.toFixed(1)} ث` + (AB.latMed != null ? ` (عادته ${AB.latMed.toFixed(1)} ث)` : '') });
      }
      q.triggers.forEach((tr) => Object.assign(tr, { cross: crossCheck(tr.at_s, tr.at_s + tr.duration_s) }));
      return q;
    };

    // مواضع من التفريغ: حشو وتكرار ووقفات بين الكلمات
    const FILLERS = ['اه', 'آه', 'ااه', 'ام', 'امم', 'اممم', 'مم', 'ممم', 'إمم', 'يعني', 'هاه', 'ها', 'ايه', 'إيه', 'اا', 'ااا', 'أأ', 'ء'];
    const norm = (w) => w.replace(/[\u064B-\u0652\u0640.,،؟?!…"'«»]/g, '').replace(/[أإآ]/g, 'ا').trim();
    S.transcriptTriggers = function (q, words) {
      const AB = S.audioBase || {}, out = [];
      const gThr = Math.max(opts.minPause, AB.pauseP90 ? AB.pauseP90 * 1.5 : 0);
      let fill = [];
      words.forEach((w, i) => {
        const n = norm(w.w);
        if (FILLERS.map(norm).includes(n)) fill.push(w);
        const p = words[i - 1];
        if (p && n.length > 1 && norm(p.w) === n) out.push({ type: 'repeat', at_s: p.t0, duration_s: w.t1 - p.t0, why: `تكرار كلمة «${w.w.trim()}»` });
        if (p && w.t0 - p.t1 >= gThr) out.push({ type: 'gap', at_s: p.t1, duration_s: w.t0 - p.t1, why: `فراغ ${(w.t0 - p.t1).toFixed(1)} ث بين الكلمات` });
      });
      if (fill.length >= 2) out.push({ type: 'filler', at_s: fill[0].t0, duration_s: fill[fill.length - 1].t1 - fill[0].t0, why: `حشو ×${fill.length} (${[...new Set(fill.map((f) => f.w.trim()))].join('، ')})` });
      // لا نكرر وقفة كشفناها من الصوت مسبقاً
      const have = (q.triggers || []).filter((x) => x.type === 'pause');
      const fresh = out.filter((x) => x.type !== 'gap' || !have.some((h) => Math.abs(h.at_s - x.at_s) < 1));
      fresh.forEach((tr) => Object.assign(tr, { cross: crossCheck(tr.at_s, tr.at_s + tr.duration_s) }));
      q.triggers = (q.triggers || []).concat(fresh).sort((a, b) => a.at_s - b.at_s);
      return fresh;
    };

    S.questionReport = function () {
      return S.questions.filter((q) => q.phase !== 'neutral').map((q) => {
        const ws = S.windows.filter((w) => w.q === q.id && w.c != null);
        const mz = {};
        FEATS.forEach((F) => { const v = ws.map((w) => w.z[F.k]).filter((x) => x != null); if (v.length) mz[F.k] = v.reduce((a, b) => a + b, 0) / v.length; });
        const cs = ws.map((w) => w.c);
        const mean = cs.length ? cs.reduce((a, b) => a + b, 0) / cs.length : null;
        const peak = cs.length ? Math.max(...cs) : null;
        const level = mean == null ? 'لا بيانات' : peak >= opts.threshold ? 'تغير كبير' : mean >= 1.5 ? 'تغير ملحوظ' : 'ضمن الطبيعي';
        const lv = ws.map((w) => w.learned).filter((x) => x != null);
        return { id: q.id, text: q.text, phase: q.phase, start: q.start, end: q.end, n: ws.length, mean, peak, level,
          top: topFeats(mz, 3, 0.8), alerts: S.alerts.filter((a) => a.q === q.id).length,
          latency: q.audio ? q.audio.latency : null, triggers: q.triggers || [],
          learned: lv.length ? lv.reduce((a, b) => a + b, 0) / lv.length : null };
      });
    };

    S.toJSON = function () {
      return { version: 2, createdAt: new Date().toISOString(), note: 'مؤشرات تغير عن خط الأساس الشخصي؛ ليست حكماً بالصدق أو الكذب',
        settings: opts, features: FEATS.map((F) => F.k), baselineSeconds: S.baselineSeconds || 0, baseline: S.baseline, audioBase: S.audioBase,
        questions: S.questions.map((q) => ({ ...q, audio: q.audio ? { ...q.audio, segs: undefined } : null })),
        alerts: S.alerts, windows: S.windows, suggestions: S.suggestions || [] };
    };
    return S;
  }

  G.CamEngine = { createSession, FEATS, GROUPS, QTYPES, segments, speechMask };
})(typeof window !== 'undefined' ? window : globalThis);

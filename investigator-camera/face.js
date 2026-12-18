/* تعابير الوجه: MediaPipe Face Landmarker بخيار outputFaceBlendshapes (52 قيمة) في وضع VIDEO */
(function (G) {
  'use strict';
  const MODEL_URLS = ['models/face_landmarker.task',
    'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'];
  let lm = null, lastTs = -1;

  async function init(onStatus) {
    const buf = await fetchModel();
    // Holistic يترك self.Module معرّفاً، وMediaPipe Tasks يعيد استخدامه إن وُجد فيتعطل؛ نخفيه أثناء التحميل فقط،
    // ونوقف إرسال الإطارات لـ Holistic في هذه الثواني (CamFace.loading)
    const saved = self.Module; self.Module = undefined; G.CamFace.loading = true;
    try { return await load(onStatus, buf); } finally { if (saved !== undefined) self.Module = saved; G.CamFace.loading = false; }
  }
  // نحمّل ملف النموذج بأنفسنا مع مهلة وإعادة محاولة وتخزين في Cache، لأن تحميل MediaPipe المباشر قد يعلق عند خطأ شبكة
  async function fetchModel() {
    let cache = null; try { cache = await caches.open('icam-models'); } catch (e) {}
    for (const url of MODEL_URLS) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          if (cache) { const hit = await cache.match(url); if (hit) return new Uint8Array(await hit.arrayBuffer()); }
          const ac = new AbortController(), timer = setTimeout(() => ac.abort(), 90000);
          const r = await fetch(url, { signal: ac.signal }); clearTimeout(timer);
          if (!r.ok) break;
          if (cache) { try { await cache.put(url, r.clone()); } catch (e) {} }
          return new Uint8Array(await r.arrayBuffer());
        } catch (e) { /* إعادة المحاولة */ }
      }
    }
    throw new Error('تعذّر تحميل نموذج الوجه');
  }
  async function load(onStatus, buf) {
    const { FilesetResolver, FaceLandmarker } = await import(new URL('tasks/vision_bundle.mjs', location.href).href);
    const fs = await FilesetResolver.forVisionTasks(new URL('tasks/wasm', location.href).href);
    try {
      lm = await FaceLandmarker.createFromOptions(fs, {
        baseOptions: { modelAssetBuffer: buf, delegate: 'CPU' },
        runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true,
      });
      if (onStatus) onStatus('ok');
      return true;
    } catch (e) { if (onStatus) onStatus('fail', e.message); return false; }
  }

  // يرجع {اسم: قيمة} أو null
  function detect(video, tSec) {
    if (!lm) return null;
    let ts = Math.round(tSec * 1000);
    if (ts <= lastTs) ts = lastTs + 1; lastTs = ts;
    const r = lm.detectForVideo(video, ts);
    const c = r.faceBlendshapes && r.faceBlendshapes[0];
    if (!c) return null;
    const o = {}; c.categories.forEach((k) => { o[k.categoryName] = k.score; }); return o;
  }
  function reset() { lastTs = -1; }

  G.CamFace = { init, detect, reset, ready: () => !!lm, loading: false };
})(window);

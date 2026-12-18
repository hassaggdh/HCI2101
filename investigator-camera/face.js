/* تعابير الوجه: MediaPipe Face Landmarker بخيار outputFaceBlendshapes (52 قيمة) في وضع VIDEO */
(function (G) {
  'use strict';
  const MODEL_URLS = ['models/face_landmarker.task',
    'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'];
  let lm = null, lastTs = -1;

  async function init(onStatus) {
    // Holistic يترك self.Module معرّفاً، وMediaPipe Tasks يعيد استخدامه إن وُجد فيتعطل؛ نخفيه أثناء التحميل
    const saved = self.Module; self.Module = undefined;
    try { return await load(onStatus); } finally { if (saved !== undefined) self.Module = saved; }
  }
  async function load(onStatus) {
    const { FilesetResolver, FaceLandmarker } = await import(new URL('tasks/vision_bundle.mjs', location.href).href);
    const fs = await FilesetResolver.forVisionTasks(new URL('tasks/wasm', location.href).href);
    let lastErr;
    for (const url of MODEL_URLS) {
      try {
        lm = await FaceLandmarker.createFromOptions(fs, {
          baseOptions: { modelAssetPath: url, delegate: 'CPU' },
          runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true,
        });
        if (onStatus) onStatus('ok', url);
        return true;
      } catch (e) { lastErr = e; }
    }
    if (onStatus) onStatus('fail', lastErr && lastErr.message);
    return false;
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

  G.CamFace = { init, detect, reset, ready: () => !!lm };
})(window);

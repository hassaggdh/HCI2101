/* نموذج مدرَّب اختياري (ONNX): إن وُجد model.onnx و model_meta.json بجانب الصفحة
   يُحسب لكل نافذة "مؤشر التوتر المتعلَّم" من قيم z. ليس حكماً بالصدق أو الكذب. */
(function (G) {
  'use strict';
  const L = { ready: false, meta: null, sess: null, ort: null };
  L.init = async function (onStatus) {
    try {
      const r = await fetch('model_meta.json', { cache: 'no-store' });
      if (!r.ok) return false;
      L.meta = await r.json();
      if (!window.ort) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/ort.min.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
      ort.env.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/';
      L.sess = await ort.InferenceSession.create(L.meta.onnx || 'model.onnx');
      L.ready = true; onStatus && onStatus('ok', L.meta);
      return true;
    } catch (e) { onStatus && onStatus('fail', e.message); return false; }
  };
  // w = نافذة من المحرك (فيها z و phase)
  L.vector = function (w) {
    const m = L.meta, v = m.features.map((k) => { const z = w.z[k]; return z == null || !isFinite(z) ? 0 : z; });
    if (m.qtype) m.qtypes.forEach((t) => v.push(w.phase === t ? 1 : 0));
    return v;
  };
  L.score = async function (w) {
    if (!L.ready || !w.z || !Object.keys(w.z).length) return null;
    const v = L.vector(w);
    const feeds = {}; feeds[L.sess.inputNames[0]] = new ort.Tensor('float32', Float32Array.from(v), [1, v.length]);
    const out = await L.sess.run(feeds);
    const name = L.meta.output || L.sess.outputNames[L.sess.outputNames.length - 1];
    const d = out[name].data;
    return d.length > 1 ? d[1] : d[0];
  };
  G.CamLearned = L;
})(window);
